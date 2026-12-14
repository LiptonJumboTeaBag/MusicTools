import {
  MAJOR_ROOTS_CHROMATIC,
  MINOR_ROOTS_CHROMATIC,
  pcToChordRootName,
  spellInterval,
  type ChordQuality,
  type RootSpec,
  type XmlPitch,
} from './theory';
import { writtenToConcertMidi, type InstrumentId } from './transposition';

export interface ScaleDegreeSpec {
  label: string;
  diatonicStep: number;
  semitones: number;
}

export type KeyOrder =
  | 'chromatic-up'
  | 'chromatic-down'
  | 'circle-4ths'
  | 'circle-5ths'
  | 'whole-steps'
  | 'minor-3rds'
  | 'random';

export type DrillDirection = 'up' | 'down' | 'up-down';

export interface DrillPattern {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  chordQuality: ChordQuality;
  chordSuffix: string;
  degrees: ScaleDegreeSpec[];
  /** Default direction for this pattern */
  defaultDirection: DrillDirection;
  /** Number of notes per beat in default ascending mode (1 = quarters, 2 = eighths) */
  baseSubdivision: 1 | 2;
  practiceTip: string;
}

export const DRILL_PATTERNS: DrillPattern[] = [
  {
    id: 'minor-1345',
    name: 'Minor 1‑3‑4‑5',
    shortName: 'Minor 1‑♭3‑4‑5',
    subtitle: 'Natural minor degrees 1 · ♭3 · 4 · 5',
    chordQuality: 'min',
    chordSuffix: 'm',
    degrees: [
      { label: '1',  diatonicStep: 0, semitones: 0 },
      { label: '♭3', diatonicStep: 2, semitones: 3 },
      { label: '4',  diatonicStep: 3, semitones: 5 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Start slow around 60 BPM, say the chord name before each bar, and aim for zero pause across barlines. Switch Direction to Up & Down (1‑♭3‑4‑5‑4‑♭3‑1) or Circle of 4ths once clean.',
  },
  {
    id: 'minor-digital',
    name: 'Minor Digital 1‑2‑3‑5',
    shortName: 'Minor 1‑2‑♭3‑5',
    subtitle: 'Coltrane minor cell 1 · 2 · ♭3 · 5',
    chordQuality: 'min',
    chordSuffix: 'm7',
    degrees: [
      { label: '1',  diatonicStep: 0, semitones: 0 },
      { label: '2',  diatonicStep: 1, semitones: 2 },
      { label: '♭3', diatonicStep: 2, semitones: 3 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Keep the 2 → ♭3 half-step crisp and in tune. Try enabling Just Intonation (5-Limit) to hear how high a pure 6:5 minor third sits.',
  },
  {
    id: 'minor-2135',
    name: 'Minor 2‑1‑♭3‑5',
    shortName: 'Minor 2‑1‑♭3‑5',
    subtitle: 'Permuted minor digital cell 2 · 1 · ♭3 · 5',
    chordQuality: 'min',
    chordSuffix: 'm7',
    degrees: [
      { label: '2',  diatonicStep: 1, semitones: 2 },
      { label: '1',  diatonicStep: 0, semitones: 0 },
      { label: '♭3', diatonicStep: 2, semitones: 3 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Approach the root cleanly from the 9th (2 → 1) then spring up across the minor triad (♭3 → 5).',
  },
  {
    id: 'minor-3521',
    name: 'Minor ♭3‑5‑2‑1',
    shortName: 'Minor ♭3‑5‑2‑1',
    subtitle: 'Permuted minor digital cell ♭3 · 5 · 2 · 1',
    chordQuality: 'min',
    chordSuffix: 'm7',
    degrees: [
      { label: '♭3', diatonicStep: 2, semitones: 3 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
      { label: '2',  diatonicStep: 1, semitones: 2 },
      { label: '1',  diatonicStep: 0, semitones: 0 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Classic enclosure contour resolving 2 → 1. Keep the leap from 5 down to 2 relaxed and connected.',
  },
  {
    id: 'minor-3125',
    name: 'Minor ♭3‑1‑2‑5',
    shortName: 'Minor ♭3‑1‑2‑5',
    subtitle: 'Permuted minor digital cell ♭3 · 1 · 2 · 5',
    chordQuality: 'min',
    chordSuffix: 'm7',
    degrees: [
      { label: '♭3', diatonicStep: 2, semitones: 3 },
      { label: '1',  diatonicStep: 0, semitones: 0 },
      { label: '2',  diatonicStep: 1, semitones: 2 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Pivot cleanly from the ♭3 down to the root and keep the 2 → 5 fourth interval centered in tune.',
  },
  {
    id: 'minor-7-arp',
    name: 'Minor 7th Arpeggio',
    shortName: 'Minor 7 (1‑♭3‑5‑♭7)',
    subtitle: 'Minor seventh chord tones 1 · ♭3 · 5 · ♭7',
    chordQuality: 'min',
    chordSuffix: 'm7',
    degrees: [
      { label: '1',  diatonicStep: 0, semitones: 0 },
      { label: '♭3', diatonicStep: 2, semitones: 3 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
      { label: '♭7', diatonicStep: 6, semitones: 10 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Listen for the rootless Rhodes chord underneath — your ♭3 and ♭7 are the guide tones that define the harmony.',
  },
  {
    id: 'major-digital',
    name: 'Major Digital 1‑2‑3‑5',
    shortName: 'Major 1‑2‑3‑5',
    subtitle: 'Coltrane major cell 1 · 2 · 3 · 5',
    chordQuality: 'maj',
    chordSuffix: 'maj7',
    degrees: [
      { label: '1', diatonicStep: 0, semitones: 0 },
      { label: '2', diatonicStep: 1, semitones: 2 },
      { label: '3', diatonicStep: 2, semitones: 4 },
      { label: '5', diatonicStep: 4, semitones: 7 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Check your major 3rd against the Intonation Tracker — a pure 5:4 major third sits 13.7¢ flatter than equal temperament.',
  },
  {
    id: 'major-2135',
    name: 'Major 2‑1‑3‑5',
    shortName: 'Major 2‑1‑3‑5',
    subtitle: 'Permuted major digital cell 2 · 1 · 3 · 5',
    chordQuality: 'maj',
    chordSuffix: 'maj7',
    degrees: [
      { label: '2', diatonicStep: 1, semitones: 2 },
      { label: '1', diatonicStep: 0, semitones: 0 },
      { label: '3', diatonicStep: 2, semitones: 4 },
      { label: '5', diatonicStep: 4, semitones: 7 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Start securely on the 2nd (9th) of each key without hunting for the root first — great ear and key-center training.',
  },
  {
    id: 'major-3521',
    name: 'Major 3‑5‑2‑1',
    shortName: 'Major 3‑5‑2‑1',
    subtitle: 'Permuted major digital cell 3 · 5 · 2 · 1',
    chordQuality: 'maj',
    chordSuffix: 'maj7',
    degrees: [
      { label: '3', diatonicStep: 2, semitones: 4 },
      { label: '5', diatonicStep: 4, semitones: 7 },
      { label: '2', diatonicStep: 1, semitones: 2 },
      { label: '1', diatonicStep: 0, semitones: 0 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Hearing the 3rd on beat 1 locks your harmonic ear immediately; resolve smoothly 2 → 1 across all 12 keys.',
  },
  {
    id: 'major-3125',
    name: 'Major 3‑1‑2‑5',
    shortName: 'Major 3‑1‑2‑5',
    subtitle: 'Permuted major digital cell 3 · 1 · 2 · 5',
    chordQuality: 'maj',
    chordSuffix: 'maj7',
    degrees: [
      { label: '3', diatonicStep: 2, semitones: 4 },
      { label: '1', diatonicStep: 0, semitones: 0 },
      { label: '2', diatonicStep: 1, semitones: 2 },
      { label: '5', diatonicStep: 4, semitones: 7 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Open on the major 3rd, drop to the root, and finish bright on the 5th.',
  },
  {
    id: 'dom7-arp',
    name: 'Dominant 7th Arpeggio',
    shortName: 'Dom 7 (1‑3‑5‑♭7)',
    subtitle: 'Dominant seventh chord tones 1 · 3 · 5 · ♭7',
    chordQuality: 'dom',
    chordSuffix: '7',
    degrees: [
      { label: '1',  diatonicStep: 0, semitones: 0 },
      { label: '3',  diatonicStep: 2, semitones: 4 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
      { label: '♭7', diatonicStep: 6, semitones: 10 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 1,
    practiceTip:
      'Practice in Circle of 4ths to build instant ii–V–I muscle memory. Try 7-Limit Blues/Jazz tuning to explore the pure 7:4 harmonic seventh (−31.2¢).',
  },
  {
    id: 'dorian-scale',
    name: 'Dorian Scale (1–8)',
    shortName: 'Dorian (8ths)',
    subtitle: 'Full Dorian mode 1 · 2 · ♭3 · 4 · 5 · 6 · ♭7 · 1',
    chordQuality: 'min',
    chordSuffix: 'm7',
    degrees: [
      { label: '1',  diatonicStep: 0, semitones: 0 },
      { label: '2',  diatonicStep: 1, semitones: 2 },
      { label: '♭3', diatonicStep: 2, semitones: 3 },
      { label: '4',  diatonicStep: 3, semitones: 5 },
      { label: '5',  diatonicStep: 4, semitones: 7 },
      { label: '6',  diatonicStep: 5, semitones: 9 },
      { label: '♭7', diatonicStep: 6, semitones: 10 },
      { label: '8',  diatonicStep: 7, semitones: 12 },
    ],
    defaultDirection: 'up',
    baseSubdivision: 2,
    practiceTip:
      'Dial in 60–66% swing and mute the Guide Sax to practice crisp jazz eighth-note articulation over the walking bass and hi-hat.',
  },
];

export const KEY_ORDER_LABELS: Record<KeyOrder, string> = {
  'chromatic-up': 'Chromatic ↑ (from B♭)',
  'chromatic-down': 'Chromatic ↓ (from A)',
  'circle-4ths': 'Circle of 4ths (Jazz)',
  'circle-5ths': 'Circle of 5ths',
  'whole-steps': 'Whole Steps (2×6)',
  'minor-3rds': 'Minor 3rds (3×4)',
  random: 'Random 12 Keys',
};

export interface DrillNote {
  /** Global index across all notes in the drill (matches abcjs .abcjs-note index) */
  globalIndex: number;
  barIndex: number;
  noteIndexInBar: number;
  writtenMidi: number;
  concertMidi: number;
  name: string;
  nameWithOctave: string;
  abcToken: string;
  degreeLabel: string;
  /** Semitone interval above the bar's root (0..12) */
  semitoneFromRoot: number;
  /** Offset in quarter-note beats from start of bar (0..4) */
  beatOffset: number;
  /** Duration in quarter-note beats (0.5 = eighth, 1 = quarter) */
  durationBeats: number;
  /** Whether this note is on an offbeat eighth (eligible for swing delay) */
  isOffbeatEighth: boolean;
  xml: XmlPitch;
}

export interface DrillBar {
  barIndex: number;
  root: RootSpec;
  chordQuality: ChordQuality;
  /** Written chord symbol for the horn player, e.g. "B♭m" */
  writtenChordLabel: string;
  /** Sounding concert chord symbol for the rhythm section, e.g. "A♭m" on B♭ Tenor */
  concertChordLabel: string;
  rootWrittenMidi: number;
  rootConcertMidi: number;
  /** Unique note names summary for the reference card */
  notesSummary: string;
  notes: DrillNote[];
}

export interface DrillConfig {
  patternId: string;
  direction: DrillDirection;
  keyOrder: KeyOrder;
  instrumentId: InstrumentId;
  randomSeed?: number;
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = (seed >>> 0) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function orderRoots(roots: RootSpec[], keyOrder: KeyOrder, seed = 42): RootSpec[] {
  const byPc = new Map<number, RootSpec>(roots.map((r) => [r.pc, r]));
  const pick = (pcs: number[]) => pcs.map((pc) => byPc.get(pc)!);

  switch (keyOrder) {
    case 'chromatic-up':
      return [...roots];
    case 'chromatic-down':
      return [...roots].reverse();
    case 'circle-4ths':
      // Standard jazz cycle starting on B♭: B♭ E♭ A♭ D♭ G♭ B E A D G C F
      return pick([10, 3, 8, 1, 6, 11, 4, 9, 2, 7, 0, 5]);
    case 'circle-5ths':
      return pick([0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5]);
    case 'whole-steps':
      // Two whole-tone families: B♭ C D E F♯ G♯ | B C♯ E♭ F G A
      return pick([10, 0, 2, 4, 6, 8, 11, 1, 3, 5, 7, 9]);
    case 'minor-3rds':
      // Three diminished cycles: B♭ C♯ E G | B D F G♯ | C E♭ F♯ A
      return pick([10, 1, 4, 7, 11, 2, 5, 8, 0, 3, 6, 9]);
    case 'random':
      return seededShuffle(roots, seed);
  }
}

export function getPatternById(id: string): DrillPattern {
  return DRILL_PATTERNS.find((p) => p.id === id) ?? DRILL_PATTERNS[0];
}

interface ScheduledDegree {
  degree: ScaleDegreeSpec;
  beatOffset: number;
  durationBeats: number;
  isOffbeatEighth: boolean;
}

function buildBarSequence(pattern: DrillPattern, direction: DrillDirection): ScheduledDegree[] {
  const degs = pattern.degrees;

  // 8-note scale pattern (e.g. Dorian)
  if (degs.length === 8) {
    if (direction === 'down') {
      return [...degs].reverse().map((degree, i) => ({
        degree,
        beatOffset: i * 0.5,
        durationBeats: 0.5,
        isOffbeatEighth: i % 2 === 1,
      }));
    }
    if (direction === 'up-down') {
      // 1 2 b3 4 5 4 b3 1 (8 eighths) — clean 1-bar up-and-back contour
      const contour = [degs[0], degs[1], degs[2], degs[3], degs[4], degs[3], degs[2], degs[0]];
      return contour.map((degree, i) => ({
        degree,
        beatOffset: i * 0.5,
        durationBeats: 0.5,
        isOffbeatEighth: i % 2 === 1,
      }));
    }
    return degs.map((degree, i) => ({
      degree,
      beatOffset: i * 0.5,
      durationBeats: 0.5,
      isOffbeatEighth: i % 2 === 1,
    }));
  }

  // 4-note cell pattern (default 4 quarter notes, or 1-3-4-5-4-3-1 in 4/4)
  if (direction === 'down') {
    return [...degs].reverse().map((degree, i) => ({
      degree,
      beatOffset: i,
      durationBeats: 1,
      isOffbeatEighth: false,
    }));
  }

  if (direction === 'up-down') {
    // 6 eighth notes + 1 quarter note on beat 4 = exact 4/4 bar (1-b3-4-5-4-b3-1)
    const seq = [degs[0], degs[1], degs[2], degs[3], degs[2], degs[1], degs[0]];
    return seq.map((degree, i) => {
      const isFinal = i === seq.length - 1;
      const beatOffset = i * 0.5;
      return {
        degree,
        beatOffset,
        durationBeats: isFinal ? 1 : 0.5,
        isOffbeatEighth: !isFinal && i % 2 === 1,
      };
    });
  }

  return degs.map((degree, i) => ({
    degree,
    beatOffset: i,
    durationBeats: 1,
    isOffbeatEighth: false,
  }));
}

export function generateDrillBars(config: DrillConfig): DrillBar[] {
  const pattern = getPatternById(config.patternId);
  const baseRoots =
    pattern.chordQuality === 'min' ? MINOR_ROOTS_CHROMATIC : MAJOR_ROOTS_CHROMATIC;
  const orderedRoots = orderRoots(baseRoots, config.keyOrder, config.randomSeed);
  const seq = buildBarSequence(pattern, config.direction);

  let globalIndex = 0;

  return orderedRoots.map((root, barIndex) => {
    const rootWrittenMidi = root.writtenRootMidi;
    const rootConcertMidi = writtenToConcertMidi(rootWrittenMidi, config.instrumentId);
    const writtenChordLabel = `${root.label}${pattern.chordSuffix}`;
    const concertRootPc = ((rootConcertMidi % 12) + 12) % 12;
    const concertChordLabel = `${pcToChordRootName(concertRootPc, true)}${pattern.chordSuffix}`;

    // Summary shows the unique degrees of the base pattern in ascending order
    const summaryNames = pattern.degrees.slice(0, 4).map((d) =>
      spellInterval(root, d.diatonicStep, d.semitones).name,
    );
    const notesSummary =
      pattern.degrees.length > 4
        ? `${summaryNames.join(' ')} …`
        : summaryNames.join(' ');

    const notes: DrillNote[] = seq.map((item, noteIndexInBar) => {
      const spelled = spellInterval(root, item.degree.diatonicStep, item.degree.semitones);
      const concertMidi = writtenToConcertMidi(spelled.midi, config.instrumentId);
      return {
        globalIndex: globalIndex++,
        barIndex,
        noteIndexInBar,
        writtenMidi: spelled.midi,
        concertMidi,
        name: spelled.name,
        nameWithOctave: spelled.nameWithOctave,
        abcToken: spelled.abcToken,
        degreeLabel: item.degree.label,
        semitoneFromRoot: item.degree.semitones,
        beatOffset: item.beatOffset,
        durationBeats: item.durationBeats,
        isOffbeatEighth: item.isOffbeatEighth,
        xml: spelled.xml,
      };
    });

    return {
      barIndex,
      root,
      chordQuality: pattern.chordQuality,
      writtenChordLabel,
      concertChordLabel,
      rootWrittenMidi,
      rootConcertMidi,
      notesSummary,
      notes,
    };
  });
}
