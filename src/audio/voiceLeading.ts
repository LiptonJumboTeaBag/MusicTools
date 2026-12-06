import type { ChordQuality } from '../music/theory';

/**
 * Fold a pitch class (0..11) into the upright bass root sweet spot [minMidi, maxMidi]
 * choosing the octave closest to a target MIDI pitch to eliminate abrupt octave cliffs.
 */
export function fitBassRoot(
  concertRootMidi: number,
  targetCenter = 40,
  minMidi = 31,
  maxMidi = 48,
): number {
  const pc = ((concertRootMidi % 12) + 12) % 12;
  let best = minMidi + ((pc - (minMidi % 12) + 12) % 12);
  let bestDist = Math.abs(best - targetCenter);

  for (let m = best; m <= maxMidi; m += 12) {
    const dist = Math.abs(m - targetCenter);
    if (dist < bestDist) {
      best = m;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Generate a musical 4-beat jazz walking upright bass line for one bar.
 * Avoids octave cliffs and picks a smart half-step approach (above or below)
 * into the next bar's root without repeating beat 1 or beat 3.
 */
export function buildWalkingBassBar(
  concertRootMidi: number,
  nextConcertRootMidi: number,
  chordQuality: ChordQuality,
  prevLastMidi?: number,
): [number, number, number, number] {
  const center = prevLastMidi !== undefined ? Math.min(45, Math.max(35, prevLastMidi)) : 40;
  const root = fitBassRoot(concertRootMidi, center, 31, 48);
  const nextRoot = fitBassRoot(nextConcertRootMidi, root, 31, 48);

  const thirdInterval = chordQuality === 'min' ? 3 : 4;
  const fifthInterval = 7;

  // Choose beat 2 & beat 3 contour so the line flows naturally inside upright register
  const goingUp = nextRoot >= root;
  const beat2 = goingUp ? root + thirdInterval : root + fifthInterval;
  const beat3 = goingUp ? root + fifthInterval : root + thirdInterval;

  // Smart chromatic approach into nextRoot: compare half-step below vs half-step above
  const below = nextRoot - 1;
  const above = nextRoot + 1;

  const scoreCandidate = (cand: number): number => {
    let penalty = Math.abs(cand - beat3);
    if (cand === beat3) penalty += 20; // avoid repeating beat 3
    if (cand === root) penalty += 8;   // avoid repeating beat 1 when moving up chromatically
    if (cand < 28 || cand > 55) penalty += 30; // keep in upright bass range
    return penalty;
  };

  const approach = scoreCandidate(above) < scoreCandidate(below) ? above : below;
  return [root, beat2, beat3, approach];
}

const ROOTLESS_SHAPES: Record<ChordQuality, number[][]> = {
  // Bill Evans rootless Type A (3-5-7-9), Type B (7-9-3-5), and close inversion (5-7-9-3)
  min: [
    [3, 7, 10, 14],
    [10, 14, 15, 19],
    [7, 10, 14, 15],
  ],
  maj: [
    [4, 7, 11, 14],
    [11, 14, 16, 19],
    [7, 11, 14, 16],
  ],
  dom: [
    [4, 9, 10, 14],
    [10, 14, 16, 21],
    [9, 10, 14, 16],
  ],
};

function voicingDistance(a: number[], b: number[]): number {
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  let sum = 0;
  for (let i = 0; i < Math.min(sa.length, sb.length); i++) {
    sum += Math.abs(sa[i] - sb[i]);
  }
  return sum;
}

/**
 * Build a smooth voice-led rootless jazz Rhodes chord voicing in the warm middle register
 * (roughly D3..A4, mean MIDI 51..69) so comping stays lush and out of the bass & sax range.
 */
export function buildRootlessRhodesVoicing(
  concertRootMidi: number,
  chordQuality: ChordQuality,
  prevVoicing?: number[],
): number[] {
  const pc = ((concertRootMidi % 12) + 12) % 12;
  const shapes = ROOTLESS_SHAPES[chordQuality];
  const candidates: number[][] = [];

  for (const shape of shapes) {
    for (const baseOctave of [24, 36, 48, 60]) {
      const voicing = shape.map((semi) => baseOctave + pc + semi);
      const mean = voicing.reduce((a, b) => a + b, 0) / voicing.length;
      if (mean >= 51 && mean <= 69) {
        candidates.push(voicing);
      }
    }
  }

  if (candidates.length === 0) {
    return shapes[0].map((semi) => 48 + pc + semi);
  }

  if (!prevVoicing || prevVoicing.length === 0) {
    // Pick candidate closest to warm middle C4..F4 center (MIDI 60)
    return candidates.reduce((best, cur) => {
      const bestMean = best.reduce((a, b) => a + b, 0) / best.length;
      const curMean = cur.reduce((a, b) => a + b, 0) / cur.length;
      return Math.abs(curMean - 60) < Math.abs(bestMean - 60) ? cur : best;
    });
  }

  return candidates.reduce((best, cur) =>
    voicingDistance(cur, prevVoicing) < voicingDistance(best, prevVoicing) ? cur : best,
  );
}
