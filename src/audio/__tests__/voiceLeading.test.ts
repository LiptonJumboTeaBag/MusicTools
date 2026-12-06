import { describe, expect, it } from 'vitest';
import { buildRootlessRhodesVoicing, buildWalkingBassBar, fitBassRoot } from '../voiceLeading';

describe('jazz voice leading', () => {
  it('avoids repeating beat 1 when approaching chromatically upward', () => {
    // B♭m (46) -> Bm (47): approach should be 1 semitone from the folded next root (above, not repeating beat 1)
    const line = buildWalkingBassBar(46, 47, 'min');
    const nextFolded = fitBassRoot(47, line[0], 31, 48);
    expect(line).toHaveLength(4);
    expect(line[0]).not.toBe(line[3]);
    expect(Math.abs(line[3] - nextFolded)).toBe(1);
  });

  it('keeps walking bass smooth across all 12 chromatic keys without octave cliffs', () => {
    let prevLast: number | undefined;
    for (let root = 46; root < 58; root++) {
      const line = buildWalkingBassBar(root, root + 1, 'min', prevLast);
      for (const note of line) {
        expect(note).toBeGreaterThanOrEqual(28);
        expect(note).toBeLessThanOrEqual(55);
      }
      if (prevLast !== undefined) {
        expect(Math.abs(line[0] - prevLast)).toBeLessThanOrEqual(5);
      }
      prevLast = line[3];
    }
  });

  it('produces smooth voice-led rootless Rhodes voicings in the middle register', () => {
    let prev: number[] | undefined;
    for (let pc = 0; pc < 12; pc++) {
      const voicing = buildRootlessRhodesVoicing(48 + pc, 'min', prev);
      expect(voicing).toHaveLength(4);
      const mean = voicing.reduce((a, b) => a + b, 0) / voicing.length;
      expect(mean).toBeGreaterThanOrEqual(51);
      expect(mean).toBeLessThanOrEqual(69);
      if (prev) {
        const totalMove = voicing.reduce((s, n, i) => s + Math.abs(n - prev![i]), 0);
        expect(totalMove).toBeLessThanOrEqual(12);
      }
      prev = voicing;
    }
  });
});
