import { Soundfont } from 'smplr';
import type { DrillBar, DrillNote } from '../music/drills';
import { INSTRUMENTS, type InstrumentId } from '../music/transposition';
import { buildRootlessRhodesVoicing, buildWalkingBassBar } from './voiceLeading';

export interface ChannelMix {
  volume: number; // 0..1
  muted: boolean;
}

export interface MixerState {
  sax: ChannelMix;
  bass: ChannelMix;
  keys: ChannelMix;
  drums: ChannelMix;
}

export const DEFAULT_MIXER: MixerState = {
  sax: { volume: 0.88, muted: false },
  bass: { volume: 0.80, muted: false },
  keys: { volume: 0.65, muted: false },
  drums: { volume: 0.72, muted: false },
};

export interface PlaybackConfig {
  bpm: number;
  swingRatio: number; // 0.50 (straight) .. 0.66 (jazz triplet swing)
  instrumentId: InstrumentId;
  loopAll: boolean;
  loopKey: boolean;
  countIn: boolean;
  reverbOn: boolean;
  callAndResponse: boolean;
  useSynthOnly: boolean;
  /** Optional cents detune for a concert note (e.g. Just Intonation + A4 offset) */
  getNoteDetuneCents?: (bar: DrillBar, note: DrillNote) => number;
  /** Optional global A4 tuning offset in cents for the backing rhythm section */
  getGlobalDetuneCents?: () => number;
}

export interface PlaybackVisualEvent {
  type: 'countin' | 'note' | 'stop' | 'passComplete';
  barIndex: number;
  noteIndexInBar: number;
  globalNoteIndex: number | null;
  beatNumber: number; // 0..3
  phase: 'countin' | 'call' | 'response' | 'play';
}

export interface AudioStatusEvent {
  message: string;
  loading: boolean;
  isError: boolean;
  usingFallbackSynth?: boolean;
}

type SmplrSoundfont = ReturnType<typeof Soundfont>;

function midiToFreq(midi: number, detuneCents = 0): number {
  return 440 * Math.pow(2, (midi - 69 + detuneCents / 100) / 12);
}

/**
 * Studio-grade browser Jazz Playback Engine built on `smplr` Soundfonts
 * with warm Web Audio fallback synthesis, smooth voice-leading, hi-hat chick,
 * stereo room reverb, per-channel mixer, Call & Response, and instant cancellation.
 */
export class JazzAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;

  private saxGain: GainNode | null = null;
  private saxInput: GainNode | null = null;
  private bassGain: GainNode | null = null;
  private keysGain: GainNode | null = null;
  private drumsGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private smplrInstruments: Record<string, SmplrSoundfont> = {};
  private loadingPromises: Record<string, Promise<SmplrSoundfont>> = {};
  private activeNodes: Set<AudioScheduledSourceNode> = new Set();

  private mixer: MixerState = structuredClone(DEFAULT_MIXER);
  private config: PlaybackConfig;
  private bars: DrillBar[] = [];

  private isPlaying = false;
  private schedulerTimer: number | null = null;
  private uiTimeouts: number[] = [];

  // Lookahead scheduler state
  private nextBarTime = 0;
  private currentBarIndex = 0;
  private currentPhase: 'call' | 'response' = 'call';
  private countInRemaining = 0;
  private selectedBarIndex = 0;
  private prevBassLastMidi: number | undefined = undefined;
  private prevRhodesVoicing: number[] | undefined = undefined;

  private onVisual: (ev: PlaybackVisualEvent) => void;
  private onStatus: (ev: AudioStatusEvent) => void;

  private readonly LOOKAHEAD_MS = 25;
  private readonly SCHEDULE_AHEAD_SEC = 0.14;

  constructor(
    initialConfig: PlaybackConfig,
    onVisual: (ev: PlaybackVisualEvent) => void,
    onStatus: (ev: AudioStatusEvent) => void,
  ) {
    this.config = { ...initialConfig };
    this.onVisual = onVisual;
    this.onStatus = onStatus;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public setBars(bars: DrillBar[]): void {
    this.bars = bars;
    this.prevBassLastMidi = undefined;
    this.prevRhodesVoicing = undefined;
  }

  public updateConfig(partial: Partial<PlaybackConfig>): void {
    const prevInstrument = this.config.instrumentId;
    this.config = { ...this.config, ...partial };

    if (this.reverbWetGain && this.ctx && partial.reverbOn !== undefined) {
      this.reverbWetGain.gain.setTargetAtTime(
        this.config.reverbOn ? 0.26 : 0.0,
        this.ctx.currentTime,
        0.03,
      );
    }

    if (partial.instrumentId && partial.instrumentId !== prevInstrument && this.ctx && !this.config.useSynthOnly) {
      void this.ensureInstruments();
    }
  }

  public setSelectedBar(barIndex: number): void {
    this.selectedBarIndex = barIndex;
  }

  public setMixer(mixer: MixerState): void {
    this.mixer = structuredClone(mixer);
    this.applyMixerGains();
  }

  private applyMixerGains(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const setGain = (node: GainNode | null, ch: ChannelMix, scale: number) => {
      if (!node) return;
      const target = ch.muted ? 0 : ch.volume * scale;
      node.gain.setTargetAtTime(target, t, 0.02);
    };
    setGain(this.saxGain, this.mixer.sax, 1.15);
    setGain(this.bassGain, this.mixer.bass, 0.95);
    setGain(this.keysGain, this.mixer.keys, 0.72);
    setGain(this.drumsGain, this.mixer.drums, 0.95);
  }

  private async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.92;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 3;
      comp.attack.value = 0.008;
      comp.release.value = 0.16;

      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      // Stereo convolution room reverb
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createRoomImpulse(this.ctx, 1.45, 2.5);
      this.reverbWetGain = this.ctx.createGain();
      this.reverbWetGain.gain.value = this.config.reverbOn ? 0.26 : 0.0;
      this.reverbNode.connect(this.reverbWetGain);
      this.reverbWetGain.connect(this.masterGain);

      // Lead Saxophone warm channel strip: warmth peaking + gentle lowpass + dry/reverb
      this.saxInput = this.ctx.createGain();
      const saxWarmth = this.ctx.createBiquadFilter();
      saxWarmth.type = 'peaking';
      saxWarmth.frequency.value = 410;
      saxWarmth.Q.value = 1.1;
      saxWarmth.gain.value = 2.8;

      const saxRolloff = this.ctx.createBiquadFilter();
      saxRolloff.type = 'lowpass';
      saxRolloff.frequency.value = 4600;
      saxRolloff.Q.value = 0.7;

      this.saxGain = this.ctx.createGain();
      this.saxInput.connect(saxWarmth);
      saxWarmth.connect(saxRolloff);
      saxRolloff.connect(this.saxGain);
      this.saxGain.connect(this.masterGain);

      const saxVerbSend = this.ctx.createGain();
      saxVerbSend.gain.value = 0.42;
      this.saxGain.connect(saxVerbSend);
      saxVerbSend.connect(this.reverbNode);

      // Bass bus (slight left pan, minimal reverb so low end stays tight)
      this.bassGain = this.ctx.createGain();
      const bassPan = this.ctx.createStereoPanner();
      bassPan.pan.value = -0.14;
      this.bassGain.connect(bassPan);
      bassPan.connect(this.masterGain);

      // Keys bus (slight right pan + warm room send)
      this.keysGain = this.ctx.createGain();
      const keysPan = this.ctx.createStereoPanner();
      keysPan.pan.value = 0.22;
      this.keysGain.connect(keysPan);
      keysPan.connect(this.masterGain);

      const keysVerbSend = this.ctx.createGain();
      keysVerbSend.gain.value = 0.28;
      this.keysGain.connect(keysVerbSend);
      keysVerbSend.connect(this.reverbNode);

      // Drums bus
      this.drumsGain = this.ctx.createGain();
      const drumsPan = this.ctx.createStereoPanner();
      drumsPan.pan.value = 0.10;
      this.drumsGain.connect(drumsPan);
      drumsPan.connect(this.masterGain);

      const drumsVerbSend = this.ctx.createGain();
      drumsVerbSend.gain.value = 0.14;
      this.drumsGain.connect(drumsVerbSend);
      drumsVerbSend.connect(this.reverbNode);

      // White noise buffer for brushed ride, hi-hat chick, and rim clicks
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.applyMixerGains();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  private createRoomImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.74 + white * 0.26;
        channel[i] = lp * env;
      }
    }
    return impulse;
  }

  private loadSmplrInstrument(
    cacheKey: string,
    instrumentName: string,
    destination: AudioNode,
  ): Promise<SmplrSoundfont> {
    if (this.smplrInstruments[cacheKey]) {
      return Promise.resolve(this.smplrInstruments[cacheKey]);
    }
    if (cacheKey in this.loadingPromises) {
      return this.loadingPromises[cacheKey];
    }

    const ctx = this.ctx!;
    const inst = new Soundfont(ctx, {
      instrument: instrumentName,
      kit: 'MusyngKite',
      loadLoopData: true,
      destination,
    });

    const p = inst.load
      .then(() => {
        this.smplrInstruments[cacheKey] = inst;
        delete this.loadingPromises[cacheKey];
        return inst;
      })
      .catch((err) => {
        delete this.loadingPromises[cacheKey];
        throw err;
      });

    this.loadingPromises[cacheKey] = p;
    return p;
  }

  private async ensureInstruments(): Promise<void> {
    await this.ensureContext();
    if (this.config.useSynthOnly) {
      this.onStatus({ message: '', loading: false, isError: false, usingFallbackSynth: true });
      return;
    }

    const profile = INSTRUMENTS[this.config.instrumentId];
    const tasks: Promise<unknown>[] = [];
    if (!this.smplrInstruments[profile.smplrName]) {
      tasks.push(this.loadSmplrInstrument(profile.smplrName, profile.smplrName, this.saxInput!));
    }
    if (!this.smplrInstruments.acoustic_bass) {
      tasks.push(this.loadSmplrInstrument('acoustic_bass', 'acoustic_bass', this.bassGain!));
    }
    if (!this.smplrInstruments.electric_piano_1) {
      tasks.push(this.loadSmplrInstrument('electric_piano_1', 'electric_piano_1', this.keysGain!));
    }

    if (tasks.length === 0) return;

    this.onStatus({
      message: `Loading studio ${profile.label} & jazz rhythm samples…`,
      loading: true,
      isError: false,
    });

    try {
      await Promise.all(tasks);
      this.onStatus({ message: '', loading: false, isError: false, usingFallbackSynth: false });
    } catch {
      this.onStatus({
        message: 'Studio sample CDN unavailable — playing with built-in warm Web Audio synth.',
        loading: false,
        isError: false,
        usingFallbackSynth: true,
      });
    }
  }

  private trackNode(node: AudioScheduledSourceNode): void {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
    };
  }

  /** Warm reed-filtered Web Audio fallback sax with subtle vibrato */
  private playSynthSax(midi: number, time: number, duration: number, velocity: number, detuneCents: number): void {
    const ctx = this.ctx!;
    const freq = midiToFreq(midi, detuneCents);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq, time);

    // Subtle delayed jazz vibrato
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(5.2, time);
    lfoGain.gain.setValueAtTime(0, time);
    lfoGain.gain.linearRampToValueAtTime(6, time + Math.min(0.25, duration * 0.6));
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.detune);
    lfoGain.connect(osc2.detune);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2800, freq * 5.2), time);
    filter.Q.value = 1.8;

    const env = ctx.createGain();
    const peak = (velocity / 127) * 0.28;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.025);
    env.gain.setValueAtTime(peak * 0.88, time + Math.max(0.04, duration - 0.06));
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.04);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    env.connect(this.saxInput!);

    this.trackNode(osc1);
    this.trackNode(osc2);
    this.trackNode(lfo);

    osc1.start(time);
    osc2.start(time);
    lfo.start(time);
    osc1.stop(time + duration + 0.06);
    osc2.stop(time + duration + 0.06);
    lfo.stop(time + duration + 0.06);
  }

  private playSynthBass(midi: number, time: number, duration: number, velocity: number, detuneCents: number): void {
    const ctx = this.ctx!;
    const freq = midiToFreq(midi, detuneCents);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, time);
    lp.frequency.exponentialRampToValueAtTime(160, time + duration);

    const env = ctx.createGain();
    const peak = (velocity / 127) * 0.36;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.012);
    env.gain.exponentialRampToValueAtTime(peak * 0.35, time + duration * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.04);

    osc.connect(lp);
    sub.connect(lp);
    lp.connect(env);
    env.connect(this.bassGain!);

    this.trackNode(osc);
    this.trackNode(sub);
    osc.start(time);
    sub.start(time);
    osc.stop(time + duration + 0.05);
    sub.stop(time + duration + 0.05);
  }

  private playSynthRhodes(midi: number, time: number, duration: number, velocity: number, detuneCents: number): void {
    const ctx = this.ctx!;
    const freq = midiToFreq(midi, detuneCents);

    const fund = ctx.createOscillator();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, time);

    const tine = ctx.createOscillator();
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 2, time);

    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(0.18, time);
    tineGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    const env = ctx.createGain();
    const peak = (velocity / 127) * 0.14;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.008);
    env.gain.exponentialRampToValueAtTime(peak * 0.4, time + duration * 0.8);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.08);

    fund.connect(env);
    tine.connect(tineGain);
    tineGain.connect(env);
    env.connect(this.keysGain!);

    this.trackNode(fund);
    this.trackNode(tine);
    fund.start(time);
    tine.start(time);
    fund.stop(time + duration + 0.1);
    tine.stop(time + duration + 0.1);
  }

  private playSaxNote(midi: number, time: number, duration: number, velocity: number, detuneCents: number): void {
    if (this.mixer.sax.muted) return;
    const profile = INSTRUMENTS[this.config.instrumentId];
    const inst = !this.config.useSynthOnly ? this.smplrInstruments[profile.smplrName] : undefined;
    if (inst) {
      inst.start({
        note: midi,
        time,
        duration,
        velocity,
        detune: detuneCents,
      });
    } else {
      this.playSynthSax(midi, time, duration, velocity, detuneCents);
    }
  }

  private playBassNote(midi: number, time: number, duration: number, velocity: number, detuneCents: number): void {
    if (this.mixer.bass.muted) return;
    const inst = !this.config.useSynthOnly ? this.smplrInstruments.acoustic_bass : undefined;
    if (inst) {
      inst.start({
        note: midi,
        time,
        duration,
        velocity,
        detune: detuneCents,
      });
    } else {
      this.playSynthBass(midi, time, duration, velocity, detuneCents);
    }
  }

  private playRhodesChord(voicing: number[], time: number, duration: number, velocity: number, detuneCents: number): void {
    if (this.mixer.keys.muted) return;
    const inst = !this.config.useSynthOnly ? this.smplrInstruments.electric_piano_1 : undefined;
    voicing.forEach((midi, idx) => {
      const strumTime = time + idx * 0.009;
      if (inst) {
        inst.start({
          note: midi,
          time: strumTime,
          duration,
          velocity,
          detune: detuneCents,
        });
      } else {
        this.playSynthRhodes(midi, strumTime, duration, velocity, detuneCents);
      }
    });
  }

  private playRide(time: number, accent: boolean): void {
    if (this.mixer.drums.muted || !this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5400;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = accent ? 8400 : 7800;
    bp.Q.value = 1.3;

    const env = this.ctx.createGain();
    const vol = accent ? 0.075 : 0.042;
    const len = accent ? 0.18 : 0.095;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(env);
    env.connect(this.drumsGain!);

    this.trackNode(src);
    src.start(time);
    src.stop(time + len + 0.02);
  }

  /** Crisp jazz foot hi-hat "chick" on beats 2 and 4 */
  private playHiHatChick(time: number): void {
    if (this.mixer.drums.muted || !this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 9600;
    bp.Q.value = 2.4;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.11, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(env);
    env.connect(this.drumsGain!);

    this.trackNode(src);
    src.start(time);
    src.stop(time + 0.07);
  }

  private playCountInClick(time: number, isAccent: boolean): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isAccent ? 2800 : 2050;
    bp.Q.value = 3.6;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(isAccent ? 0.22 : 0.14, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.masterGain!);

    this.trackNode(src);
    src.start(time);
    src.stop(time + 0.07);
  }

  private scheduleUI(callback: () => void, audioTime: number): void {
    if (!this.ctx) return;
    const delayMs = Math.max(0, (audioTime - this.ctx.currentTime) * 1000);
    const id = window.setTimeout(() => {
      if (this.isPlaying) callback();
    }, delayMs);
    this.uiTimeouts.push(id);
  }

  /**
   * Schedule one complete bar (or one count-in beat) ahead of audioCtx.currentTime.
   * Bar-level scheduling lets swing, eighth-note runs, walking bass, hi-hat chicks,
   * and Call & Response all lock to exact musical bar boundaries.
   */
  private scheduleNextUnit(): void {
    const secPerBeat = 60 / this.config.bpm;

    if (this.countInRemaining > 0) {
      const countBeat = 4 - this.countInRemaining;
      const t = this.nextBarTime;
      this.playCountInClick(t, countBeat === 0 || countBeat === 2);
      const barIdx = this.currentBarIndex;
      this.scheduleUI(
        () =>
          this.onVisual({
            type: 'countin',
            barIndex: barIdx,
            noteIndexInBar: 0,
            globalNoteIndex: null,
            beatNumber: countBeat,
            phase: 'countin',
          }),
        t,
      );
      this.countInRemaining -= 1;
      this.nextBarTime += secPerBeat;
      return;
    }

    const bar = this.bars[this.currentBarIndex];
    if (!bar) {
      this.stop(true);
      return;
    }

    const barStart = this.nextBarTime;
    const barDuration = secPerBeat * 4;
    const phase = this.config.callAndResponse ? this.currentPhase : 'play';
    const playLeadSax = phase !== 'response';
    const globalDetune = this.config.getGlobalDetuneCents?.() ?? 0;

    // 1. Lead Saxophone notes (with swing on offbeat eighths + subtle musical phrasing)
    for (const note of bar.notes) {
      const beatFloor = Math.floor(note.beatOffset);
      const beatFrac = note.beatOffset - beatFloor;
      const swungBeatPos =
        note.isOffbeatEighth && Math.abs(beatFrac - 0.5) < 0.01
          ? beatFloor + this.config.swingRatio
          : note.beatOffset;

      const noteTime = barStart + swungBeatPos * secPerBeat;
      const noteDur =
        note.durationBeats === 0.5
          ? secPerBeat * (note.isOffbeatEighth ? 1 - this.config.swingRatio : this.config.swingRatio) * 0.9
          : secPerBeat * note.durationBeats * 0.88;

      // Subtle dynamic contour: gentle emphasis on beat 1 & chord peaks
      const vel = note.noteIndexInBar === 0 ? 104 : note.isOffbeatEighth ? 86 : 95;
      const detune = this.config.getNoteDetuneCents
        ? this.config.getNoteDetuneCents(bar, note)
        : globalDetune;

      if (playLeadSax) {
        this.playSaxNote(note.concertMidi, noteTime, noteDur, vel, detune);
      }

      const barIdx = bar.barIndex;
      const noteIdx = note.noteIndexInBar;
      const globalIdx = note.globalIndex;
      const beatNum = Math.min(3, Math.floor(note.beatOffset));

      this.scheduleUI(
        () =>
          this.onVisual({
            type: 'note',
            barIndex: barIdx,
            noteIndexInBar: noteIdx,
            globalNoteIndex: globalIdx,
            beatNumber: beatNum,
            phase,
          }),
        noteTime,
      );
    }

    // 2. Smooth Walking Upright Bass
    const stayOnBar =
      this.config.loopKey || (this.config.callAndResponse && this.currentPhase === 'call');
    const nextBarIdx = stayOnBar ? bar.barIndex : (bar.barIndex + 1) % this.bars.length;
    const nextBar = this.bars[nextBarIdx] ?? bar;
    const bassLine = buildWalkingBassBar(
      bar.rootConcertMidi,
      nextBar.rootConcertMidi,
      bar.chordQuality,
      this.prevBassLastMidi,
    );
    this.prevBassLastMidi = bassLine[3];

    for (let b = 0; b < 4; b++) {
      const beatTime = barStart + b * secPerBeat;
      const vel = b === 0 ? 102 : b === 2 ? 96 : 88;
      this.playBassNote(bassLine[b], beatTime, secPerBeat * 0.92, vel, globalDetune);
    }

    // 3. Voice-Led Rootless Rhodes Comping (beat 1 + swung "and" of 2 or 3)
    const voicing = buildRootlessRhodesVoicing(
      bar.rootConcertMidi,
      bar.chordQuality,
      this.prevRhodesVoicing,
    );
    this.prevRhodesVoicing = voicing;

    this.playRhodesChord(voicing, barStart, secPerBeat * 1.55, 68, globalDetune);
    this.playRhodesChord(
      voicing,
      barStart + (2 + this.config.swingRatio) * secPerBeat,
      secPerBeat * 1.1,
      58,
      globalDetune,
    );

    // 4. Jazz Ride Cymbal + Hi-Hat Chick on Beats 2 & 4
    for (let b = 0; b < 4; b++) {
      const beatTime = barStart + b * secPerBeat;
      this.playRide(beatTime, b === 0 || b === 2);
      if (b === 1 || b === 3) {
        this.playHiHatChick(beatTime);
        this.playRide(beatTime + secPerBeat * this.config.swingRatio, false);
      }
    }

    // 5. Advance Bar / Call & Response / Loop / Pass Complete
    this.nextBarTime += barDuration;

    if (this.config.callAndResponse && this.currentPhase === 'call') {
      this.currentPhase = 'response';
      return;
    }

    this.currentPhase = 'call';
    if (this.config.loopKey) {
      this.currentBarIndex = this.selectedBarIndex;
      return;
    }

    this.currentBarIndex += 1;
    if (this.currentBarIndex >= this.bars.length) {
      if (this.config.loopAll) {
        this.currentBarIndex = 0;
        const passTime = this.nextBarTime;
        this.scheduleUI(
          () =>
            this.onVisual({
              type: 'passComplete',
              barIndex: 0,
              noteIndexInBar: 0,
              globalNoteIndex: null,
              beatNumber: 0,
              phase: 'play',
            }),
          passTime,
        );
      } else {
        const stopAt = this.nextBarTime;
        this.scheduleUI(() => this.stop(true), stopAt);
        if (this.schedulerTimer !== null) {
          window.clearInterval(this.schedulerTimer);
          this.schedulerTimer = null;
        }
      }
    }
  }

  private tickScheduler = (): void => {
    if (!this.ctx || !this.isPlaying) return;
    while (this.nextBarTime < this.ctx.currentTime + this.SCHEDULE_AHEAD_SEC) {
      this.scheduleNextUnit();
      if (this.schedulerTimer === null) break;
    }
  };

  /** Preview a single target pitch cleanly (useful for ear reference / tuner check) */
  public async previewNote(concertMidi: number, detuneCents = 0): Promise<void> {
    await this.ensureInstruments();
    if (!this.ctx) return;
    this.playSaxNote(concertMidi, this.ctx.currentTime + 0.02, 0.75, 96, detuneCents);
  }

  public async start(startBarIndex: number, withCountIn: boolean): Promise<void> {
    this.stop(false);
    await this.ensureInstruments();
    if (!this.ctx || this.bars.length === 0) return;

    this.isPlaying = true;
    this.currentBarIndex = Math.max(0, Math.min(this.bars.length - 1, startBarIndex));
    this.currentPhase = 'call';
    this.countInRemaining = withCountIn ? 4 : 0;
    this.prevBassLastMidi = undefined;
    this.prevRhodesVoicing = undefined;
    this.nextBarTime = this.ctx.currentTime + 0.07;

    this.tickScheduler();
    this.schedulerTimer = window.setInterval(this.tickScheduler, this.LOOKAHEAD_MS);
  }

  /** Immediately stop scheduler, clear UI timeouts, AND cancel all active/scheduled voices. */
  public stop(emitStopVisual = true): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    for (const id of this.uiTimeouts) {
      window.clearTimeout(id);
    }
    this.uiTimeouts = [];

    // Cancel all smplr scheduled/active notes immediately (fixes ringing/bleed bug)
    for (const inst of Object.values(this.smplrInstruments)) {
      try {
        inst.stop();
      } catch {
        // ignore if already idle
      }
    }

    // Cancel all fallback synth & drum Web Audio nodes immediately
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // ignore already stopped
      }
    }
    this.activeNodes.clear();

    if (emitStopVisual) {
      this.onVisual({
        type: 'stop',
        barIndex: this.selectedBarIndex,
        noteIndexInBar: 0,
        globalNoteIndex: null,
        beatNumber: 0,
        phase: 'play',
      });
    }
  }

  public dispose(): void {
    this.stop(false);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
