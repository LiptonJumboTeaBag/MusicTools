export type InstrumentId = 'tenor' | 'alto' | 'soprano' | 'baritone' | 'concert';

export interface InstrumentProfile {
  id: InstrumentId;
  label: string;
  shortLabel: string;
  keyName: string;
  /** Semitones to ADD to a written MIDI note to obtain sounding concert MIDI */
  transpositionSemitones: number;
  /** General MIDI program number (0-indexed) */
  gmProgram: number;
  /** Instrument name in smplr MusyngKite SoundFont */
  smplrName: string;
  /** MusicXML chromatic transpose value (same sign as transpositionSemitones) */
  xmlDiatonic: number;
  xmlChromatic: number;
  xmlOctaveChange: number;
}

export const INSTRUMENTS: Record<InstrumentId, InstrumentProfile> = {
  tenor: {
    id: 'tenor',
    label: 'B♭ Tenor Sax',
    shortLabel: 'Tenor (B♭)',
    keyName: 'B♭',
    transpositionSemitones: -14,
    gmProgram: 66,
    smplrName: 'tenor_sax',
    xmlDiatonic: -1,
    xmlChromatic: -2,
    xmlOctaveChange: -1,
  },
  alto: {
    id: 'alto',
    label: 'E♭ Alto Sax',
    shortLabel: 'Alto (E♭)',
    keyName: 'E♭',
    transpositionSemitones: -9,
    gmProgram: 65,
    smplrName: 'alto_sax',
    xmlDiatonic: -5,
    xmlChromatic: -9,
    xmlOctaveChange: 0,
  },
  soprano: {
    id: 'soprano',
    label: 'B♭ Soprano Sax',
    shortLabel: 'Soprano (B♭)',
    keyName: 'B♭',
    transpositionSemitones: -2,
    gmProgram: 64,
    smplrName: 'soprano_sax',
    xmlDiatonic: -1,
    xmlChromatic: -2,
    xmlOctaveChange: 0,
  },
  baritone: {
    id: 'baritone',
    label: 'E♭ Baritone Sax',
    shortLabel: 'Bari (E♭)',
    keyName: 'E♭',
    transpositionSemitones: -21,
    gmProgram: 67,
    smplrName: 'baritone_sax',
    xmlDiatonic: -5,
    xmlChromatic: -9,
    xmlOctaveChange: -1,
  },
  concert: {
    id: 'concert',
    label: 'Concert C',
    shortLabel: 'Concert C',
    keyName: 'C',
    transpositionSemitones: 0,
    gmProgram: 66,
    smplrName: 'tenor_sax',
    xmlDiatonic: 0,
    xmlChromatic: 0,
    xmlOctaveChange: 0,
  },
};

export const INSTRUMENT_LIST: InstrumentProfile[] = [
  INSTRUMENTS.tenor,
  INSTRUMENTS.alto,
  INSTRUMENTS.soprano,
  INSTRUMENTS.baritone,
  INSTRUMENTS.concert,
];

/** Convert a written saxophone MIDI note to its sounding concert MIDI pitch. */
export function writtenToConcertMidi(writtenMidi: number, instrumentId: InstrumentId): number {
  return writtenMidi + INSTRUMENTS[instrumentId].transpositionSemitones;
}

/** Convert a sounding concert MIDI pitch to the written MIDI note on the given horn. */
export function concertToWrittenMidi(concertMidi: number, instrumentId: InstrumentId): number {
  return concertMidi - INSTRUMENTS[instrumentId].transpositionSemitones;
}
