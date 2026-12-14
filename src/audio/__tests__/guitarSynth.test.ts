import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GUITAR_SOUND_CONFIG,
  GUITAR_VOICE_LIST,
  getVoicingPitches,
  normalizeGuitarSoundConfig,
  toneToCutoffHz,
} from '../guitarSynth';

describe('guitar sound configuration & voicing helpers', () => {
  it('exposes all 4 guitar voices with distinct SoundFont names', () => {
    expect(GUITAR_VOICE_LIST.map((v) => v.id)).toEqual(['nylon', 'steel', 'jazz', 'clean']);
    const smplrNames = new Set(GUITAR_VOICE_LIST.map((v) => v.smplrName));
    expect(smplrNames.size).toBe(4);
  });

  it('normalizes and clamps out-of-range sound config values safely', () => {
    const cfg = normalizeGuitarSoundConfig({
      voice: 'invalid' as never,
      engine: 'synth',
      volume: 2.5,
      tone: -0.4,
      sustain: 9,
      reverb: 1.4,
      capo: 12,
    });
    expect(cfg).toEqual({
      voice: DEFAULT_GUITAR_SOUND_CONFIG.voice,
      engine: 'synth',
      volume: 1,
      tone: 0,
      sustain: 1.8,
      reverb: 1,
      capo: 7,
    });
  });

  it('maps tone monotonically and differentiates Jazz (darker) vs Steel (brighter)', () => {
    const dark = toneToCutoffHz(0, 'nylon');
    const bright = toneToCutoffHz(1, 'nylon');
    expect(bright).toBeGreaterThan(dark * 3);

    const jazzMid = toneToCutoffHz(0.5, 'jazz');
    const steelMid = toneToCutoffHz(0.5, 'steel');
    expect(steelMid).toBeGreaterThan(jazzMid);
  });

  it('extracts unique pitch names from a chord voicing', () => {
    const pitches = getVoicingPitches({
      name: 'Aadd9',
      frets: [-1, 0, 7, 6, 5, 7],
      baseFret: 5,
    });
    expect(pitches).toEqual(['A', 'C♯', 'E', 'B']);
  });
});
