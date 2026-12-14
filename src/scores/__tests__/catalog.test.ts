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

  it('covers m2–85 contiguously in fullSections aligned to 8-bar verses and 4-bar choruses', () => {
    const flattened = ONE_MORE_TIME_SCORE.fullSections.flatMap((sec) => sec.measures);
    const expected = Array.from({ length: 84 }, (_, idx) => idx + 2);
    expect(flattened).toEqual(expected);

    for (const sec of ONE_MORE_TIME_SCORE.fullSections) {
      expect(sec.title).not.toMatch(/^\d+:\d+/);
      if (sec.title.startsWith('Verse')) {
        expect(sec.measures.length, sec.title).toBe(8);
        expect(ONE_MORE_TIME_SCORE.measures.get(sec.measures[0])?.chords[0]?.label).toBe('Aadd9');
      }
      if (sec.title.startsWith('Chorus')) {
        expect(sec.measures.length % 4, sec.title).toBe(0);
        expect(ONE_MORE_TIME_SCORE.measures.get(sec.measures[0])?.chords[0]?.label).toBe('A');
      }
    }
  });

  it('represents every unique musical measure pattern of the piece in compactSections', () => {
    const signature = (measureNum: number) => {
      const m = ONE_MORE_TIME_SCORE.measures.get(measureNum);
      return JSON.stringify(
        m?.events.map((ev) => [ev.slot, ev.dur, ev.notes.map((n) => `${n.string}/${n.fret}`)]),
      );
    };

    const allUnique = new Set<string>();
    for (let m = 2; m <= 85; m += 1) {
      allUnique.add(signature(m));
    }

    const compactUnique = new Set(
      ONE_MORE_TIME_SCORE.compactSections.flatMap((sec) => sec.measures).map(signature),
    );

    expect(compactUnique).toEqual(allUnique);
  });

  it('renames vamp sections cleanly to Interlude and Outro Interlude', () => {
    const compactInterlude = ONE_MORE_TIME_SCORE.compactSections.find((s) => s.id === 'interlude');
    expect(compactInterlude?.title).toBe('Interlude');
    expect(compactInterlude?.measures).toEqual([28, 29, 30]);

    const outroInterlude = ONE_MORE_TIME_SCORE.fullSections.find((s) => s.id === 'outro-interlude');
    expect(outroInterlude?.title).toBe('Outro Interlude');
    expect(outroInterlude?.measures).toEqual([78, 79, 80, 81, 82]);
  });

  it('defines 14 progressive drills across 5 ordered stages with valid custom and song measures', () => {
    const drills = ONE_MORE_TIME_SCORE.drills ?? [];
    expect(drills.length).toBe(14);

    const stagesSeen = new Set<number>();
    let prevStage = 0;
    const ids = new Set<string>();

    for (const drill of drills) {
      expect(ids.has(drill.id), `duplicate drill id ${drill.id}`).toBe(false);
      ids.add(drill.id);
      expect(drill.stage).toBeGreaterThanOrEqual(prevStage);
      prevStage = drill.stage;
      stagesSeen.add(drill.stage);

      expect(drill.stageLabel.length).toBeGreaterThan(0);
      expect(drill.measures.length).toBeGreaterThanOrEqual(2);
      expect(drill.startBpm).toBeGreaterThanOrEqual(36);
      expect(drill.startBpm).toBeLessThanOrEqual(drill.targetBpm);
      expect(drill.targetBpm).toBeLessThanOrEqual(110);
      expect(drill.focus.length).toBeGreaterThan(0);

      if (drill.stage <= 4) {
        expect(drill.customMeasures, `customMeasures on ${drill.id}`).toBeDefined();
        const customMap = new Map(drill.customMeasures!.map((m) => [m.num, m]));
        for (const num of drill.measures) {
          const cm = customMap.get(num);
          expect(cm, `custom measure ${num} in ${drill.id}`).toBeDefined();
          const totalSlots = cm!.events.reduce((acc, ev) => acc + ev.slots, 0);
          expect(totalSlots, `slots in ${drill.id} m${num}`).toBe(8);
          for (const mark of cm!.chords) {
            const voicing = ONE_MORE_TIME_SCORE.resolveChordVoicing(mark.label, cm!.num);
            expect(voicing, `voicing for ${mark.label} in ${drill.id} m${cm!.num}`).not.toBeNull();
          }
        }
      } else {
        expect(drill.customMeasures).toBeUndefined();
        for (const num of drill.measures) {
          const m = ONE_MORE_TIME_SCORE.measures.get(num);
          expect(m, `measure ${num} in drill ${drill.id}`).toBeDefined();
          expect(m?.events.length ?? 0, `non-empty measure ${num}`).toBeGreaterThan(0);
        }
      }
    }

    expect([...stagesSeen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });
});
