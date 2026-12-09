export interface PitchDetectionResult {
  frequencyHz: number;
  /** Confidence in 0..1 (higher is cleaner/more periodic) */
  clarity: number;
  /** Signal RMS amplitude after DC removal */
  rms: number;
}

export interface YinOptions {
  /** Minimum RMS amplitude to trigger detection (noise gate, default 0.003 for acoustic mics) */
  minRms?: number;
  /** Primary YIN CMNDF threshold (first local dip below this wins, default 0.20) */
  threshold?: number;
  /** Fallback global minimum CMNDF cap for rich/breathy acoustic tones (default 0.35) */
  fallbackThreshold?: number;
  /** Minimum detectable frequency in Hz (default 65 Hz, covers low Bari/Tenor sax) */
  minFreqHz?: number;
  /** Maximum detectable frequency in Hz (default 1350 Hz, covers altissimo) */
  maxFreqHz?: number;
}

/**
 * Compute DC-removed RMS amplitude for a live signal level meter.
 */
export function computeRms(buffer: Float32Array): number {
  if (buffer.length === 0) return 0;
  let mean = 0;
  for (let i = 0; i < buffer.length; i++) {
    mean += buffer[i];
  }
  mean /= buffer.length;

  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    const centered = buffer[i] - mean;
    sumSq += centered * centered;
  }
  return Math.sqrt(sumSq / buffer.length);
}

/**
 * YIN fundamental frequency estimator with DC removal, two-pass threshold search,
 * and parabolic interpolation. Tuned for live laptop/phone mics picking up acoustic
 * wind instruments (saxophone, voice, flute) with strong harmonics and breath noise.
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  options: YinOptions = {},
): PitchDetectionResult | null {
  const minRms = options.minRms ?? 0.003;
  const threshold = options.threshold ?? 0.2;
  const fallbackThreshold = options.fallbackThreshold ?? 0.35;
  const minFreqHz = options.minFreqHz ?? 65;
  const maxFreqHz = options.maxFreqHz ?? 1350;

  if (buffer.length < 64) return null;

  // 1. Remove DC offset & check RMS noise gate
  let mean = 0;
  for (let i = 0; i < buffer.length; i++) {
    mean += buffer[i];
  }
  mean /= buffer.length;

  const centered = new Float32Array(buffer.length);
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    const s = buffer[i] - mean;
    centered[i] = s;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < minRms) return null;

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreqHz));
  const maxTau = Math.min(halfLen - 2, Math.ceil(sampleRate / minFreqHz));
  if (maxTau <= minTau) return null;

  // 2. Difference function d(tau) & cumulative mean normalized difference d'(tau)
  const cmndf = new Float32Array(maxTau + 2);
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau + 1; tau++) {
    let sum = 0;
    for (let j = 0; j < halfLen; j++) {
      const delta = centered[j] - centered[j + tau];
      sum += delta * delta;
    }
    runningSum += sum;
    cmndf[tau] = tau < minTau ? 1 : runningSum > 0 ? (sum * tau) / runningSum : 1;
  }

  // 3. Primary search: first local minimum below strict threshold
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // 4. Fallback search: global minimum if still periodic enough (handles breathy/room sax tones)
  if (tauEstimate === -1) {
    let bestTau = -1;
    let bestVal = fallbackThreshold;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        bestTau = tau;
      }
    }
    tauEstimate = bestTau;
  }

  if (tauEstimate === -1) return null;

  // 5. Parabolic interpolation around tauEstimate for sub-cent precision
  let refinedTau = tauEstimate;
  if (tauEstimate > minTau && tauEstimate < maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-12) {
      const shift = (s2 - s0) / denom;
      if (Math.abs(shift) <= 1) {
        refinedTau = tauEstimate + shift;
      }
    }
  }

  const frequencyHz = sampleRate / refinedTau;
  if (!Number.isFinite(frequencyHz) || frequencyHz < minFreqHz || frequencyHz > maxFreqHz) {
    return null;
  }

  const clarity = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
  return { frequencyHz, clarity, rms };
}
