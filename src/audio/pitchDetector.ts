export interface PitchDetectionResult {
  frequencyHz: number;
  /** Confidence in 0..1 (higher is cleaner/more periodic) */
  clarity: number;
  /** Signal RMS amplitude */
  rms: number;
}

export interface YinOptions {
  /** Minimum RMS amplitude to trigger detection (noise gate) */
  minRms?: number;
  /** YIN CMNDF dip threshold (lower = stricter, default 0.16) */
  threshold?: number;
  /** Minimum detectable frequency in Hz (default 65 Hz, covers low Bari/Tenor sax) */
  minFreqHz?: number;
  /** Maximum detectable frequency in Hz (default 1350 Hz, covers altissimo) */
  maxFreqHz?: number;
}

/**
 * YIN fundamental frequency estimator with parabolic interpolation.
 * Designed for sustained monophonic wind instruments (saxophone) with sub-cent accuracy.
 */
export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  options: YinOptions = {},
): PitchDetectionResult | null {
  const minRms = options.minRms ?? 0.012;
  const threshold = options.threshold ?? 0.16;
  const minFreqHz = options.minFreqHz ?? 65;
  const maxFreqHz = options.maxFreqHz ?? 1350;

  // 1. RMS noise gate
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    const s = buffer[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < minRms) return null;

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreqHz));
  const maxTau = Math.min(halfLen - 2, Math.ceil(sampleRate / minFreqHz));
  if (maxTau <= minTau) return null;

  // 2. Difference function d(tau)
  const diff = new Float32Array(maxTau + 2);
  for (let tau = minTau; tau <= maxTau + 1; tau++) {
    let sum = 0;
    for (let j = 0; j < halfLen; j++) {
      const delta = buffer[j] - buffer[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // 3. Cumulative mean normalized difference function d'(tau)
  const cmndf = new Float32Array(maxTau + 2);
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau + 1; tau++) {
    if (tau < minTau) {
      let sum = 0;
      for (let j = 0; j < halfLen; j++) {
        const delta = buffer[j] - buffer[j + tau];
        sum += delta * delta;
      }
      runningSum += sum;
      cmndf[tau] = 1;
    } else {
      runningSum += diff[tau];
      cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
    }
  }

  // 4. Absolute threshold search: first local minimum below threshold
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

  if (tauEstimate === -1) return null;

  // 5. Parabolic interpolation around tauEstimate for sub-sample precision
  const x0 = tauEstimate > minTau ? tauEstimate - 1 : tauEstimate;
  const x2 = tauEstimate < maxTau ? tauEstimate + 1 : tauEstimate;
  let refinedTau = tauEstimate;

  if (x0 !== tauEstimate && x2 !== tauEstimate) {
    const s0 = cmndf[x0];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[x2];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-12) {
      refinedTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const frequencyHz = sampleRate / refinedTau;
  if (!Number.isFinite(frequencyHz) || frequencyHz < minFreqHz || frequencyHz > maxFreqHz) {
    return null;
  }

  const clarity = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
  return { frequencyHz, clarity, rms };
}
