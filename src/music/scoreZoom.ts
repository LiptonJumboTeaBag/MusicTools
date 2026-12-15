export const ZOOM_MIN = 0.6;
export const ZOOM_MAX = 1.6;
export const ZOOM_STEP = 0.1;
export const ZOOM_DEFAULT = 1.0;
export const ZOOM_STORAGE_KEY = 'musictools.scoreZoom.v1';

export interface TabLayout {
  viewBoxWidth: number;
  barsPerRow: number;
  measureWidth: number;
  clefWidth: number;
  rightPad: number;
}

export interface DrillsLayout {
  staffWidth: number;
  barsPerLine: number;
}

/**
 * Clamp a zoom factor to [ZOOM_MIN, ZOOM_MAX], rounded to the nearest integer percent.
 */
export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return ZOOM_DEFAULT;
  const pct = Math.round(zoom * 100);
  const minPct = Math.round(ZOOM_MIN * 100);
  const maxPct = Math.round(ZOOM_MAX * 100);
  return Math.max(minPct, Math.min(maxPct, pct)) / 100;
}

/**
 * Step zoom by 10% increments using integer-percent arithmetic to avoid float drift.
 */
export function stepZoom(current: number, steps: number): number {
  const safeCurrent = Number.isFinite(current) ? current : ZOOM_DEFAULT;
  const safeSteps = Number.isFinite(steps) ? steps : 0;
  const stepPct = Math.round(ZOOM_STEP * 100);
  const nextPct = Math.round(safeCurrent * 100) + safeSteps * stepPct;
  return clampZoom(nextPct / 100);
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

export function loadSavedZoom(): number {
  try {
    const raw = getStorage()?.getItem(ZOOM_STORAGE_KEY);
    if (!raw) return ZOOM_DEFAULT;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampZoom(parsed) : ZOOM_DEFAULT;
  } catch {
    return ZOOM_DEFAULT;
  }
}

export function saveZoom(zoom: number): void {
  try {
    getStorage()?.setItem(ZOOM_STORAGE_KEY, String(clampZoom(zoom)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Compute MuseScore-style guitar tab layout: fixed page width (`width: 100%`)
 * paired with a scaled SVG viewBoxWidth and automatic bars-per-row reflow.
 */
export function computeTabLayout(containerWidth: number, zoom: number): TabLayout {
  const clefWidth = 32;
  const rightPad = 14;
  const minMeasureWidth = 350;
  const safeZoom = clampZoom(zoom);
  const safeContainer = Math.max(320, Number.isFinite(containerWidth) ? containerWidth : 320);
  const viewBoxWidth = safeContainer / safeZoom;
  const usableWidth = Math.max(minMeasureWidth, viewBoxWidth - clefWidth - rightPad);
  const barsPerRow = Math.max(1, Math.min(6, Math.floor(usableWidth / minMeasureWidth)));
  const measureWidth = usableWidth / barsPerRow;

  return {
    viewBoxWidth,
    barsPerRow,
    measureWidth,
    clefWidth,
    rightPad,
  };
}

/**
 * Compute ABCJS Drills layout: scaled virtual staffWidth plus balanced 12-key
 * line divisors (6, 4, 3, or 2 bars per line).
 */
export function computeDrillsLayout(containerWidth: number, zoom: number): DrillsLayout {
  const safeZoom = clampZoom(zoom);
  const safeContainer = Math.max(420, Number.isFinite(containerWidth) ? containerWidth : 420);
  const staffWidth = Math.round(safeContainer / safeZoom);
  const barsPerLine =
    safeZoom <= 0.72 ? 6 : safeZoom <= 1.15 ? 4 : safeZoom <= 1.4 ? 3 : 2;

  return {
    staffWidth,
    barsPerLine,
  };
}

/**
 * Attach non-passive Ctrl/Cmd + wheel (and trackpad pinch) zoom over a score container,
 * throttled to ~70ms so pinch gestures step smoothly without triggering browser page zoom.
 */
export function attachEngravingWheelZoom(
  el: HTMLElement,
  getZoom: () => number,
  onZoomChange: (nextZoom: number) => void,
): () => void {
  let lastStepAt = 0;

  const handleWheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (e.deltaY === 0) return;

    const now = performance.now();
    if (now - lastStepAt < 70) return;
    lastStepAt = now;

    const current = getZoom();
    const next = stepZoom(current, e.deltaY < 0 ? 1 : -1);
    if (next !== current) {
      onZoomChange(next);
    }
  };

  el.addEventListener('wheel', handleWheel, { passive: false });
  return () => el.removeEventListener('wheel', handleWheel);
}
