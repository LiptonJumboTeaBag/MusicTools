export type ChordQuality = 'min' | 'maj' | 'dom';

export interface XmlPitch {
  step: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
  alter: number;
  octave: number;
}

export interface SpelledPitch {
  midi: number;
  name: string;       // e.g. "B♭"
  nameWithOctave: string; // e.g. "B♭3"
  abcToken: string;   // e.g. "_B,"
  xml: XmlPitch;
}

export interface RootSpec {
  /** Pitch class 0..11 (C=0 .. B=11) */
  pc: number;
  /** Letter index 0..6 (C=0, D=1, E=2, F=3, G=4, A=5, B=6) */
  letter: number;
  /** Accidental (-1 flat, 0 natural, +1 sharp) */
  alter: number;
  /** Comfortable written root MIDI in saxophone middle/low staff range (B♭3=58..A4=69) */
  writtenRootMidi: number;
  /** Display name e.g. "B♭", "C♯" */
  label: string;
}

const LETTERS: XmlPitch['step'][] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL_PC = [0, 2, 4, 5, 7, 9, 11];

const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/**
 * Canonical 12 roots starting from B♭3 (MIDI 58) up to A4 (MIDI 69),
 * matching saxophone written range and standard jazz enharmonic spelling.
 */
export const MINOR_ROOTS_CHROMATIC: RootSpec[] = [
  { pc: 10, letter: 6, alter: -1, writtenRootMidi: 58, label: 'B♭' },
  { pc: 11, letter: 6, alter: 0,  writtenRootMidi: 59, label: 'B'  },
  { pc: 0,  letter: 0, alter: 0,  writtenRootMidi: 60, label: 'C'  },
  { pc: 1,  letter: 0, alter: 1,  writtenRootMidi: 61, label: 'C♯' },
  { pc: 2,  letter: 1, alter: 0,  writtenRootMidi: 62, label: 'D'  },
  { pc: 3,  letter: 2, alter: -1, writtenRootMidi: 63, label: 'E♭' },
  { pc: 4,  letter: 2, alter: 0,  writtenRootMidi: 64, label: 'E'  },
  { pc: 5,  letter: 3, alter: 0,  writtenRootMidi: 65, label: 'F'  },
  { pc: 6,  letter: 3, alter: 1,  writtenRootMidi: 66, label: 'F♯' },
  { pc: 7,  letter: 4, alter: 0,  writtenRootMidi: 67, label: 'G'  },
  { pc: 8,  letter: 4, alter: 1,  writtenRootMidi: 68, label: 'G♯' },
  { pc: 9,  letter: 5, alter: 0,  writtenRootMidi: 69, label: 'A'  },
];

/** For major/dominant drills, D♭, G♭, A♭ are cleaner than C♯, F♯, G♯. */
export const MAJOR_ROOTS_CHROMATIC: RootSpec[] = [
  { pc: 10, letter: 6, alter: -1, writtenRootMidi: 58, label: 'B♭' },
  { pc: 11, letter: 6, alter: 0,  writtenRootMidi: 59, label: 'B'  },
  { pc: 0,  letter: 0, alter: 0,  writtenRootMidi: 60, label: 'C'  },
  { pc: 1,  letter: 1, alter: -1, writtenRootMidi: 61, label: 'D♭' },
  { pc: 2,  letter: 1, alter: 0,  writtenRootMidi: 62, label: 'D'  },
  { pc: 3,  letter: 2, alter: -1, writtenRootMidi: 63, label: 'E♭' },
  { pc: 4,  letter: 2, alter: 0,  writtenRootMidi: 64, label: 'E'  },
  { pc: 5,  letter: 3, alter: 0,  writtenRootMidi: 65, label: 'F'  },
  { pc: 6,  letter: 4, alter: -1, writtenRootMidi: 66, label: 'G♭' },
  { pc: 7,  letter: 4, alter: 0,  writtenRootMidi: 67, label: 'G'  },
  { pc: 8,  letter: 5, alter: -1, writtenRootMidi: 68, label: 'A♭' },
  { pc: 9,  letter: 5, alter: 0,  writtenRootMidi: 69, label: 'A'  },
];

export function formatAccidental(alter: number): string {
  if (alter === -2) return '𝄫';
  if (alter === -1) return '♭';
  if (alter === 1) return '♯';
  if (alter === 2) return '𝄪';
  return '';
}

function toAbcAccidental(alter: number): string {
  if (alter === -2) return '__';
  if (alter === -1) return '_';
  if (alter === 1) return '^';
  if (alter === 2) return '^^';
  return '';
}

/**
 * Convert a letter, accidental, and scientific octave (C4 = MIDI 60)
 * into an ABC notation pitch token (C4 -> "C", C5 -> "c", B3 -> "B,", C6 -> "c'").
 */
export function toAbcToken(step: XmlPitch['step'], alter: number, octave: number): string {
  const acc = toAbcAccidental(alter);
  if (octave <= 4) {
    const commas = ','.repeat(Math.max(0, 4 - octave));
    return `${acc}${step}${commas}`;
  }
  const apostrophes = "'".repeat(Math.max(0, octave - 5));
  return `${acc}${step.toLowerCase()}${apostrophes}`;
}

/**
 * Spell a pitch diatonically from a root spec using diatonic step (0 = root, 2 = 3rd, etc.)
 * and exact semitones above the root. Falls back cleanly to a readable enharmonic spelling
 * if double-accidentals would occur (e.g. G♯ minor ♭7 or similar edge cases).
 */
export function spellInterval(
  root: RootSpec,
  diatonicStep: number,
  semitones: number,
): SpelledPitch {
  const targetMidi = root.writtenRootMidi + semitones;
  const rootOctave = Math.floor(root.writtenRootMidi / 12) - 1;
  // Handle B♭3/B3/C4 octave boundary properly
  const rootNaturalMidi = (rootOctave + 1) * 12 + NATURAL_PC[root.letter];
  let adjRootOctave = rootOctave;
  if (rootNaturalMidi - root.writtenRootMidi > 6) adjRootOctave -= 1;
  if (root.writtenRootMidi - rootNaturalMidi > 6) adjRootOctave += 1;

  const totalLetters = root.letter + diatonicStep;
  const targetLetterIdx = ((totalLetters % 7) + 7) % 7;
  const octaveCarry = Math.floor(totalLetters / 7);
  const targetOctave = adjRootOctave + octaveCarry;
  const naturalTargetMidi = (targetOctave + 1) * 12 + NATURAL_PC[targetLetterIdx];
  const alter = targetMidi - naturalTargetMidi;

  if (Math.abs(alter) <= 1) {
    const step = LETTERS[targetLetterIdx];
    const name = `${step}${formatAccidental(alter)}`;
    return {
      midi: targetMidi,
      name,
      nameWithOctave: `${name}${targetOctave}`,
      abcToken: toAbcToken(step, alter, targetOctave),
      xml: { step, alter, octave: targetOctave },
    };
  }

  // Fallback to simple single-accidental enharmonic spelling
  return spellMidi(targetMidi, root.alter <= 0);
}

/** Spell an arbitrary MIDI note cleanly using either flats or sharps. */
export function spellMidi(midi: number, preferFlats = true): SpelledPitch {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const flatMap: Array<[XmlPitch['step'], number]> = [
    ['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0],
    ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0],
  ];
  const sharpMap: Array<[XmlPitch['step'], number]> = [
    ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0],
    ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0],
  ];
  const [step, alter] = (preferFlats ? flatMap : sharpMap)[pc];
  const name = `${step}${formatAccidental(alter)}`;
  return {
    midi,
    name,
    nameWithOctave: `${name}${octave}`,
    abcToken: toAbcToken(step, alter, octave),
    xml: { step, alter, octave },
  };
}

/** Format a pitch class (0..11) for concert chord labels. */
export function pcToChordRootName(pc: number, preferFlats = true): string {
  const norm = ((pc % 12) + 12) % 12;
  return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[norm];
}
