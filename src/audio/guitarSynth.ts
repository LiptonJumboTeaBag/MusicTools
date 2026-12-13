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

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Lightweight zero-dependency Web Audio nylon-string guitar synthesizer
 * and metronome click generator.
 */
export class NylonGuitarSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.42;

      const bodyEq = this.ctx.createBiquadFilter();
      bodyEq.type = 'lowshelf';
      bodyEq.frequency.value = 210;
      bodyEq.gain.value = 3.5;

      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 3400;

      this.masterGain.connect(bodyEq);
      bodyEq.connect(warmth);
      warmth.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public get currentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public pluck(midi: number, time: number, durationSec = 1.15, velocity = 0.36): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const freq = midiToHz(midi);
    const t0 = Math.max(time, ctx.currentTime);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2, t0);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4800, freq * 6.5), t0);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(380, freq * 1.6),
      t0 + Math.min(0.65, durationSec),
    );
    filter.Q.value = 0.8;

    const gain2 = ctx.createGain();
    gain2.gain.value = 0.22;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(velocity, t0 + 0.007);
    env.gain.exponentialRampToValueAtTime(velocity * 0.32, t0 + 0.22);
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + durationSec);

    osc1.connect(filter);
    osc2.connect(gain2);
    gain2.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + durationSec + 0.05);
    osc2.stop(t0 + durationSec + 0.05);
  }

  public click(time: number, accent = false): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const t0 = Math.max(time, ctx.currentTime);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, t0);
    gain.gain.setValueAtTime(accent ? 0.22 : 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.035);

    osc.connect(gain);
    gain.connect(this.masterGain);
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
        this.pluck(OPEN_STRING_MIDI[st] + fret, now + delay, 1.45, 0.34);
        delay += 0.026;
      }
    }
  }
}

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
