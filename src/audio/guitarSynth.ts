import { Soundfont } from 'smplr';
import type { ChordVoicing } from '../scores/types';

export const OPEN_STRING_MIDI: Record<1 | 2 | 3 | 4 | 5 | 6, number> = {
  1: 64, // E4
  2: 59, // B3
  3: 55, // G3
  4: 50, // D3
  5: 45, // A2
  6: 40, // E2
};

export const PITCH_NAMES = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
] as const;

export type GuitarVoiceId = 'nylon' | 'steel' | 'jazz' | 'clean';
export type GuitarEngineMode = 'samples' | 'synth';

export interface GuitarVoiceProfile {
  id: GuitarVoiceId;
  label: string;
  smplrName: string;
  bodyFreqHz: number;
  bodyGainDb: number;
  brightnessBias: number; // multiplier on tone cutoff
  sustainScale: number;
  pickNoiseGain: number;
  pickNoiseFreqHz: number;
  oscType: OscillatorType;
  harmonic2Gain: number;
  harmonic3Gain: number;
}

export const GUITAR_VOICES: Record<GuitarVoiceId, GuitarVoiceProfile> = {
  nylon: {
    id: 'nylon',
    label: 'Nylon',
    smplrName: 'acoustic_guitar_nylon',
    bodyFreqHz: 210,
    bodyGainDb: 3.5,
    brightnessBias: 0.9,
    sustainScale: 1.0,
    pickNoiseGain: 0.045,
    pickNoiseFreqHz: 1900,
    oscType: 'triangle',
    harmonic2Gain: 0.24,
    harmonic3Gain: 0.08,
  },
  steel: {
    id: 'steel',
    label: 'Steel',
    smplrName: 'acoustic_guitar_steel',
    bodyFreqHz: 185,
    bodyGainDb: 2.2,
    brightnessBias: 1.35,
    sustainScale: 1.15,
    pickNoiseGain: 0.095,
    pickNoiseFreqHz: 3800,
    oscType: 'sawtooth',
    harmonic2Gain: 0.34,
    harmonic3Gain: 0.16,
  },
  jazz: {
    id: 'jazz',
    label: 'Jazz',
    smplrName: 'electric_guitar_jazz',
    bodyFreqHz: 260,
    bodyGainDb: 4.0,
    brightnessBias: 0.65,
    sustainScale: 1.28,
    pickNoiseGain: 0.03,
    pickNoiseFreqHz: 1450,
    oscType: 'triangle',
    harmonic2Gain: 0.18,
    harmonic3Gain: 0.04,
  },
  clean: {
    id: 'clean',
    label: 'Clean',
    smplrName: 'electric_guitar_clean',
    bodyFreqHz: 240,
    bodyGainDb: 1.5,
    brightnessBias: 1.25,
    sustainScale: 1.32,
    pickNoiseGain: 0.065,
    pickNoiseFreqHz: 3200,
    oscType: 'sawtooth',
    harmonic2Gain: 0.28,
    harmonic3Gain: 0.12,
  },
};

export const GUITAR_VOICE_LIST: GuitarVoiceProfile[] = [
  GUITAR_VOICES.nylon,
  GUITAR_VOICES.steel,
  GUITAR_VOICES.jazz,
  GUITAR_VOICES.clean,
];

export interface GuitarSoundConfig {
  voice: GuitarVoiceId;
  engine: GuitarEngineMode;
  /** Master guitar level 0..1 */
  volume: number;
  /** Tone / brightness 0 (dark/warm) .. 1 (bright/crisp) */
  tone: number;
  /** Note decay multiplier 0.5..1.8 */
  sustain: number;
  /** Room reverb wet send 0..1 */
  reverb: number;
  /** Playback transposition in semitones (-2..+7) without changing tab fingerings */
  capo: number;
}

export const DEFAULT_GUITAR_SOUND_CONFIG: GuitarSoundConfig = {
  voice: 'nylon',
  engine: 'samples',
  volume: 0.85,
  tone: 0.55,
  sustain: 1.0,
  reverb: 0.28,
  capo: 0,
};

export interface GuitarAudioStatus {
  loading: boolean;
  message: string;
}

const STORAGE_KEY = 'musictools.guitarSoundConfig.v1';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeGuitarSoundConfig(
  raw: Partial<GuitarSoundConfig> | null | undefined,
): GuitarSoundConfig {
  const voice: GuitarVoiceId =
    raw?.voice && raw.voice in GUITAR_VOICES ? raw.voice : DEFAULT_GUITAR_SOUND_CONFIG.voice;
  const engine: GuitarEngineMode =
    raw?.engine === 'samples' || raw?.engine === 'synth'
      ? raw.engine
      : DEFAULT_GUITAR_SOUND_CONFIG.engine;

  return {
    voice,
    engine,
    volume:
      typeof raw?.volume === 'number' && Number.isFinite(raw.volume)
        ? clamp(raw.volume, 0, 1)
        : DEFAULT_GUITAR_SOUND_CONFIG.volume,
    tone:
      typeof raw?.tone === 'number' && Number.isFinite(raw.tone)
        ? clamp(raw.tone, 0, 1)
        : DEFAULT_GUITAR_SOUND_CONFIG.tone,
    sustain:
      typeof raw?.sustain === 'number' && Number.isFinite(raw.sustain)
        ? clamp(raw.sustain, 0.5, 1.8)
        : DEFAULT_GUITAR_SOUND_CONFIG.sustain,
    reverb:
      typeof raw?.reverb === 'number' && Number.isFinite(raw.reverb)
        ? clamp(raw.reverb, 0, 1)
        : DEFAULT_GUITAR_SOUND_CONFIG.reverb,
    capo:
      typeof raw?.capo === 'number' && Number.isFinite(raw.capo)
        ? Math.round(clamp(raw.capo, -2, 7))
        : DEFAULT_GUITAR_SOUND_CONFIG.capo,
  };
}

export function loadSavedGuitarSoundConfig(): GuitarSoundConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GUITAR_SOUND_CONFIG };
    return normalizeGuitarSoundConfig(JSON.parse(raw) as Partial<GuitarSoundConfig>);
  } catch {
    return { ...DEFAULT_GUITAR_SOUND_CONFIG };
  }
}

export function saveGuitarSoundConfig(config: GuitarSoundConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota / private mode errors
  }
}

/** Map normalized tone (0..1) and voice profile into a musical lowpass cutoff (Hz). */
export function toneToCutoffHz(tone: number, voice: GuitarVoiceId): number {
  const profile = GUITAR_VOICES[voice];
  const baseHz = 1250 * Math.pow(6.2, clamp(tone, 0, 1));
  return Math.round(clamp(baseHz * profile.brightnessBias, 950, 9500));
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type SmplrSoundfont = ReturnType<typeof Soundfont>;

/**
 * Configurable guitar audio engine for the Scores page:
 * supports MusyngKite SoundFont guitar presets via `smplr` with seamless fallback
 * to a voice-modeled plucked-string Web Audio synthesizer, live Tone/EQ/Reverb/Sustain/Capo,
 * metronome click, and immediate voice cancellation.
 */
export class NylonGuitarSynth {
  private ctx: AudioContext | null = null;
  private guitarInput: GainNode | null = null;
  private bodyEq: BiquadFilterNode | null = null;
  private toneFilter: BiquadFilterNode | null = null;
  private guitarGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private metroGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private smplrVoices: Partial<Record<GuitarVoiceId, SmplrSoundfont>> = {};
  private loadingVoices: Partial<Record<GuitarVoiceId, Promise<SmplrSoundfont>>> = {};
  private activeNodes: Set<AudioScheduledSourceNode> = new Set();

  private config: GuitarSoundConfig = { ...DEFAULT_GUITAR_SOUND_CONFIG };
  private onStatus?: (status: GuitarAudioStatus) => void;

  constructor(
    initialConfig?: Partial<GuitarSoundConfig>,
    onStatus?: (status: GuitarAudioStatus) => void,
  ) {
    this.config = normalizeGuitarSoundConfig(initialConfig);
    this.onStatus = onStatus;
  }

  public setStatusListener(listener: ((status: GuitarAudioStatus) => void) | undefined): void {
    this.onStatus = listener;
  }

  public getConfig(): GuitarSoundConfig {
    return { ...this.config };
  }

  public updateConfig(next: Partial<GuitarSoundConfig>): void {
    const prevVoice = this.config.voice;
    const prevEngine = this.config.engine;
    this.config = normalizeGuitarSoundConfig({ ...this.config, ...next });
    this.applyAudioParams();

    if (
      this.ctx &&
      this.config.engine === 'samples' &&
      (this.config.voice !== prevVoice || prevEngine !== 'samples')
    ) {
      void this.ensureVoiceLoaded(this.config.voice);
    }
  }

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 3;
      comp.attack.value = 0.006;
      comp.release.value = 0.14;
      comp.connect(this.ctx.destination);

      // Stereo room reverb
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createRoomImpulse(this.ctx, 1.35, 2.7);
      this.reverbWetGain = this.ctx.createGain();
      this.reverbNode.connect(this.reverbWetGain);
      this.reverbWetGain.connect(comp);

      // Guitar bus: input -> body shelf EQ -> tone lowpass -> master volume -> dry + reverb
      this.guitarInput = this.ctx.createGain();
      this.bodyEq = this.ctx.createBiquadFilter();
      this.bodyEq.type = 'lowshelf';

      this.toneFilter = this.ctx.createBiquadFilter();
      this.toneFilter.type = 'lowpass';
      this.toneFilter.Q.value = 0.65;

      this.guitarGain = this.ctx.createGain();

      this.guitarInput.connect(this.bodyEq);
      this.bodyEq.connect(this.toneFilter);
      this.toneFilter.connect(this.guitarGain);
      this.guitarGain.connect(comp);
      this.guitarGain.connect(this.reverbNode);

      // Dedicated metronome bus (unaffected by guitar volume/reverb/tone)
      this.metroGain = this.ctx.createGain();
      this.metroGain.gain.value = 0.36;
      this.metroGain.connect(comp);

      // Short noise buffer for acoustic pick/nail pluck transients
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.applyAudioParams();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private applyAudioParams(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const profile = GUITAR_VOICES[this.config.voice];

    if (this.bodyEq) {
      this.bodyEq.frequency.setTargetAtTime(profile.bodyFreqHz, t, 0.02);
      this.bodyEq.gain.setTargetAtTime(profile.bodyGainDb, t, 0.02);
    }
    if (this.toneFilter) {
      this.toneFilter.frequency.setTargetAtTime(
        toneToCutoffHz(this.config.tone, this.config.voice),
        t,
        0.02,
      );
    }
    if (this.guitarGain) {
      this.guitarGain.gain.setTargetAtTime(this.config.volume * 0.85, t, 0.02);
    }
    if (this.reverbWetGain) {
      this.reverbWetGain.gain.setTargetAtTime(this.config.reverb * 0.55, t, 0.02);
    }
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
        lp = lp * 0.72 + white * 0.28;
        channel[i] = lp * env;
      }
    }
    return impulse;
  }

  public async ensureVoiceLoaded(voiceId: GuitarVoiceId = this.config.voice): Promise<boolean> {
    this.ensureContext();
    if (this.config.engine !== 'samples') {
      this.onStatus?.({ loading: false, message: '' });
      return true;
    }
    if (this.smplrVoices[voiceId]) {
      this.onStatus?.({ loading: false, message: '' });
      return true;
    }

    const existing = this.loadingVoices[voiceId];
    if (existing) {
      try {
        await existing;
        return true;
      } catch {
        return false;
      }
    }

    const profile = GUITAR_VOICES[voiceId];
    this.onStatus?.({ loading: true, message: `Loading ${profile.label} guitar…` });

    const inst = new Soundfont(this.ctx!, {
      instrument: profile.smplrName,
      kit: 'MusyngKite',
      destination: this.guitarInput!,
    });

    const p = inst.load
      .then(() => {
        this.smplrVoices[voiceId] = inst;
        delete this.loadingVoices[voiceId];
        this.onStatus?.({ loading: false, message: '' });
        return inst;
      })
      .catch((err) => {
        delete this.loadingVoices[voiceId];
        this.onStatus?.({ loading: false, message: '' });
        throw err;
      });

    this.loadingVoices[voiceId] = p;
    try {
      await p;
      return true;
    } catch {
      return false;
    }
  }

  public get currentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private trackNode(node: AudioScheduledSourceNode): void {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
    };
  }

  private synthPluck(
    midi: number,
    t0: number,
    durationSec: number,
    velocity: number,
    profile: GuitarVoiceProfile,
  ): void {
    const ctx = this.ctx!;
    if (!this.guitarInput) return;

    const freq = midiToHz(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    osc1.type = profile.oscType;
    osc2.type = 'sine';
    osc3.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2, t0);
    osc3.frequency.setValueAtTime(freq * 3, t0);

    const g2 = ctx.createGain();
    g2.gain.value = profile.harmonic2Gain;
    const g3 = ctx.createGain();
    g3.gain.value = profile.harmonic3Gain;

    // Dynamic string pluck brightness decay (bright attack -> mellow sustain)
    const pluckFilter = ctx.createBiquadFilter();
    pluckFilter.type = 'lowpass';
    const attackCut = Math.min(
      8200,
      freq * (4.5 + this.config.tone * 5.0) * profile.brightnessBias,
    );
    pluckFilter.frequency.setValueAtTime(Math.max(500, attackCut), t0);
    pluckFilter.frequency.exponentialRampToValueAtTime(
      Math.max(320, freq * (1.35 + this.config.tone * 0.9)),
      t0 + Math.min(0.75, durationSec * 0.7),
    );
    pluckFilter.Q.value = 0.85;

    const env = ctx.createGain();
    const peak = velocity * 0.62;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peak, t0 + 0.006);
    env.gain.exponentialRampToValueAtTime(peak * 0.34, t0 + Math.min(0.28, durationSec * 0.35));
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + durationSec);

    osc1.connect(pluckFilter);
    osc2.connect(g2);
    g2.connect(pluckFilter);
    osc3.connect(g3);
    g3.connect(pluckFilter);
    pluckFilter.connect(env);
    env.connect(this.guitarInput);

    // Subtle acoustic pick/nail transient burst
    if (this.noiseBuffer && profile.pickNoiseGain > 0) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = profile.pickNoiseFreqHz * (0.75 + this.config.tone * 0.55);
      bp.Q.value = 1.6;
      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.0001, t0);
      nEnv.gain.linearRampToValueAtTime(velocity * profile.pickNoiseGain * 1.4, t0 + 0.002);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.018);

      noise.connect(bp);
      bp.connect(nEnv);
      nEnv.connect(this.guitarInput);
      this.trackNode(noise);
      noise.start(t0);
      noise.stop(t0 + 0.025);
    }

    this.trackNode(osc1);
    this.trackNode(osc2);
    this.trackNode(osc3);
    osc1.start(t0);
    osc2.start(t0);
    osc3.start(t0);
    osc1.stop(t0 + durationSec + 0.05);
    osc2.stop(t0 + durationSec + 0.05);
    osc3.stop(t0 + durationSec + 0.05);
  }

  public pluck(midi: number, time: number, durationSec = 1.15, velocity = 0.36): void {
    const ctx = this.ensureContext();
    const profile = GUITAR_VOICES[this.config.voice];
    const t0 = Math.max(time, ctx.currentTime);
    const soundingMidi = Math.max(24, Math.min(108, midi + this.config.capo));
    const scaledDuration = Math.max(0.25, durationSec * this.config.sustain * profile.sustainScale);

    if (this.config.engine === 'samples') {
      const inst = this.smplrVoices[this.config.voice];
      if (inst) {
        inst.start({
          note: soundingMidi,
          time: t0,
          duration: scaledDuration,
          velocity: Math.round(clamp(velocity * 260, 28, 124)),
        });
        return;
      }
      // Trigger background sample load while seamlessly playing synth fallback right now
      void this.ensureVoiceLoaded(this.config.voice);
    }

    this.synthPluck(soundingMidi, t0, scaledDuration, velocity, profile);
  }

  public click(time: number, accent = false): void {
    const ctx = this.ensureContext();
    if (!this.metroGain) return;

    const t0 = Math.max(time, ctx.currentTime);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, t0);
    gain.gain.setValueAtTime(accent ? 0.24 : 0.13, t0);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.035);

    osc.connect(gain);
    gain.connect(this.metroGain);
    this.trackNode(osc);
    osc.start(t0);
    osc.stop(t0 + 0.045);
  }

  public strumChord(voicing: ChordVoicing): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.015;
    let delay = 0;
    for (let i = 0; i < 6; i++) {
      const fret = voicing.frets[i];
      if (fret >= 0) {
        const st = (6 - i) as 1 | 2 | 3 | 4 | 5 | 6;
        this.pluck(OPEN_STRING_MIDI[st] + fret, now + delay, 1.45, 0.36);
        delay += 0.026;
      }
    }
  }

  /** Immediately silence all ringing / scheduled guitar & click voices. */
  public stopAll(): void {
    for (const inst of Object.values(this.smplrVoices)) {
      if (!inst) continue;
      try {
        inst.stop();
      } catch {
        // ignore if already idle
      }
    }
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // ignore already stopped
      }
    }
    this.activeNodes.clear();
  }

  public dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export { NylonGuitarSynth as GuitarAudioEngine };

export function getVoicingPitches(voicing: ChordVoicing): string[] {
  const result: string[] = [];
  for (let i = 0; i < 6; i++) {
    const fret = voicing.frets[i];
    if (fret >= 0) {
      const st = (6 - i) as 1 | 2 | 3 | 4 | 5 | 6;
      const name = PITCH_NAMES[(OPEN_STRING_MIDI[st] + fret) % 12];
      if (!result.includes(name)) {
        result.push(name);
      }
    }
  }
  return result;
}
