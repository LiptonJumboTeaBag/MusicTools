import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateAbcNotation } from '../abcGenerator';
import { generateDrillBars } from '../drills';
import {
  clampZoom,
  computeDrillsLayout,
  computeTabLayout,
  loadSavedZoom,
  saveZoom,
  stepZoom,
  ZOOM_DEFAULT,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  ZOOM_STORAGE_KEY,
} from '../scoreZoom';

describe('scoreZoom engine', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('exposes expected zoom constants', () => {
    expect(ZOOM_MIN).toBe(0.6);
    expect(ZOOM_MAX).toBe(1.6);
    expect(ZOOM_STEP).toBe(0.1);
    expect(ZOOM_DEFAULT).toBe(1.0);
    expect(ZOOM_STORAGE_KEY).toBe('musictools.scoreZoom.v1');
  });

  it('clamps out-of-range and non-finite zoom values and rounds to integer percents', () => {
    expect(clampZoom(0.2)).toBe(0.6);
    expect(clampZoom(-1)).toBe(0.6);
    expect(clampZoom(0.594)).toBe(0.6);
    expect(clampZoom(1.61)).toBe(1.6);
    expect(clampZoom(2.8)).toBe(1.6);
    expect(clampZoom(0.754)).toBe(0.75);
    expect(clampZoom(0.756)).toBe(0.76);
    expect(clampZoom(Number.NaN)).toBe(ZOOM_DEFAULT);
    expect(clampZoom(Number.POSITIVE_INFINITY)).toBe(ZOOM_DEFAULT);
  });

  it('steps zoom cleanly without floating-point drift across the full range', () => {
    const upward: number[] = [];
    let current = ZOOM_MIN;
    for (let i = 0; i < 10; i++) {
      current = stepZoom(current, 1);
      upward.push(current);
    }
    expect(upward).toEqual([0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6]);
    expect(stepZoom(ZOOM_MAX, 1)).toBe(1.6);

    const downward: number[] = [];
    current = ZOOM_MAX;
    for (let i = 0; i < 10; i++) {
      current = stepZoom(current, -1);
      downward.push(current);
    }
    expect(downward).toEqual([1.5, 1.4, 1.3, 1.2, 1.1, 1.0, 0.9, 0.8, 0.7, 0.6]);
    expect(stepZoom(ZOOM_MIN, -1)).toBe(0.6);

    expect(stepZoom(1.0, 3)).toBe(1.3);
    expect(stepZoom(1.0, -3)).toBe(0.7);
  });

  it('loads and saves zoom safely with localStorage and handles storage errors', () => {
    expect(loadSavedZoom()).toBe(ZOOM_DEFAULT);

    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, val);
      },
    });

    saveZoom(1.3);
    expect(store.get(ZOOM_STORAGE_KEY)).toBe('1.3');
    expect(loadSavedZoom()).toBe(1.3);

    store.set(ZOOM_STORAGE_KEY, '0.25');
    expect(loadSavedZoom()).toBe(ZOOM_MIN);

    store.set(ZOOM_STORAGE_KEY, 'not-a-number');
    expect(loadSavedZoom()).toBe(ZOOM_DEFAULT);

    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(() => saveZoom(0.8)).not.toThrow();
    expect(loadSavedZoom()).toBe(ZOOM_DEFAULT);
  });

  it('computes tab barsPerRow reflow and constant viewBox scaling ratio on a 910px container', () => {
    const cases: Array<{ zoom: number; expectedBars: number }> = [
      { zoom: 0.6, expectedBars: 4 },
      { zoom: 0.7, expectedBars: 3 },
      { zoom: 0.8, expectedBars: 3 },
      { zoom: 1.0, expectedBars: 2 },
      { zoom: 1.3, expectedBars: 1 },
      { zoom: 1.6, expectedBars: 1 },
    ];

    for (const { zoom, expectedBars } of cases) {
      const layout = computeTabLayout(910, zoom);
      expect(layout.barsPerRow, `zoom=${zoom}`).toBe(expectedBars);
      expect(910 / layout.viewBoxWidth).toBeCloseTo(zoom, 8);
      expect(layout.clefWidth).toBe(32);
      expect(layout.rightPad).toBe(14);
      expect(layout.clefWidth + layout.barsPerRow * layout.measureWidth + layout.rightPad).toBeCloseTo(
        layout.viewBoxWidth,
        8,
      );
    }

    // Extreme container clamps
    const tiny = computeTabLayout(120, 1.0);
    expect(tiny.viewBoxWidth).toBe(320);
    expect(tiny.barsPerRow).toBe(1);
    expect(tiny.measureWidth).toBe(350);

    const ultraWide = computeTabLayout(2400, 0.6);
    expect(ultraWide.barsPerRow).toBe(6);
  });

  it('computes drills layout with balanced 12-bar divisors and scaled staffWidth', () => {
    const allSteps = [0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6];
    for (const z of allSteps) {
      const layout = computeDrillsLayout(920, z);
      expect(12 % layout.barsPerLine, `barsPerLine divisor at zoom=${z}`).toBe(0);
      expect(layout.staffWidth).toBe(Math.round(920 / z));
    }

    expect(computeDrillsLayout(920, 0.6).barsPerLine).toBe(6);
    expect(computeDrillsLayout(920, 0.72).barsPerLine).toBe(6);
    expect(computeDrillsLayout(920, 0.8).barsPerLine).toBe(4);
    expect(computeDrillsLayout(920, 1.0).barsPerLine).toBe(4);
    expect(computeDrillsLayout(920, 1.15).barsPerLine).toBe(4);
    expect(computeDrillsLayout(920, 1.2).barsPerLine).toBe(3);
    expect(computeDrillsLayout(920, 1.3).barsPerLine).toBe(3);
    expect(computeDrillsLayout(920, 1.4).barsPerLine).toBe(3);
    expect(computeDrillsLayout(920, 1.5).barsPerLine).toBe(2);
    expect(computeDrillsLayout(920, 1.6).barsPerLine).toBe(2);

    expect(computeDrillsLayout(200, 1.0).staffWidth).toBe(420);
  });

  it('reflows ABC notation bar lines using drillsLayout.barsPerLine', () => {
    const bars = generateDrillBars({
      patternId: 'minor-1345',
      direction: 'up',
      keyOrder: 'chromatic-up',
      instrumentId: 'tenor',
    });

    const countStaffLines = (abc: string) =>
      abc
        .split('\n')
        .filter((line) => line.includes('|') && !line.startsWith('Q:')).length;

    expect(
      countStaffLines(
        generateAbcNotation(bars, {
          bpm: 60,
          showChords: true,
          showDegrees: true,
          showNoteNames: false,
          barsPerLine: computeDrillsLayout(920, 0.7).barsPerLine,
        }),
      ),
    ).toBe(2);

    expect(
      countStaffLines(
        generateAbcNotation(bars, {
          bpm: 60,
          showChords: true,
          showDegrees: true,
          showNoteNames: false,
          barsPerLine: computeDrillsLayout(920, 1.0).barsPerLine,
        }),
      ),
    ).toBe(3);

    expect(
      countStaffLines(
        generateAbcNotation(bars, {
          bpm: 60,
          showChords: true,
          showDegrees: true,
          showNoteNames: false,
          barsPerLine: computeDrillsLayout(920, 1.3).barsPerLine,
        }),
      ),
    ).toBe(4);

    expect(
      countStaffLines(
        generateAbcNotation(bars, {
          bpm: 60,
          showChords: true,
          showDegrees: true,
          showNoteNames: false,
          barsPerLine: computeDrillsLayout(920, 1.6).barsPerLine,
        }),
      ),
    ).toBe(6);
  });
});
