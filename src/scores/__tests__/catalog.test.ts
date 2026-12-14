import { describe, expect, it } from 'vitest';
import { ONE_MORE_TIME_SCORE, SCORES_CATALOG } from '../catalog';

describe('SCORES_CATALOG', () => {
  it('contains One More Time, One More Chance with all 85 measures summing to 4/4', () => {
    expect(SCORES_CATALOG.length).toBeGreaterThanOrEqual(1);
    expect(ONE_MORE_TIME_SCORE.measures.size).toBe(85);

    for (const [num, measure] of ONE_MORE_TIME_SCORE.measures.entries()) {
      if (num === 1) {
        expect(measure.events).toHaveLength(0);
        continue;
      }
      const totalSlots = measure.events.reduce((acc, ev) => acc + ev.slots, 0);
      expect(totalSlots, `measure ${num}`).toBe(8);

      for (const mark of measure.chords) {
        const voicing = ONE_MORE_TIME_SCORE.resolveChordVoicing(mark.label, num);
        expect(voicing, `voicing for ${mark.label} at m${num}`).not.toBeNull();
      }
    }
  });

  it('uses open Bridge G voicing on m50-52 and barre G elsewhere', () => {
    const chorusG = ONE_MORE_TIME_SCORE.resolveChordVoicing('G', 21);
    const bridgeG = ONE_MORE_TIME_SCORE.resolveChordVoicing('G', 50);
    expect(chorusG?.baseFret).toBe(3);
    expect(bridgeG?.baseFret).toBe(1);
    expect(bridgeG?.frets).toEqual([3, -1, 0, 0, 0, 3]);
  });
});
