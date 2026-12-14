export type NoteDuration = 'e' | 'q' | 'h' | 'w';

export type BarlineKind = '' | '|:' | ':|' | '||' | '|]';

export interface TabNote {
  /** String number 1 (high e) to 6 (low E) */
  string: 1 | 2 | 3 | 4 | 5 | 6;
  fret: number;
  midi: number;
  pitchName: string;
}

export interface TabEvent {
  /** Eighth-note slot offset within 4/4 measure (0..7) */
  slot: number;
  dur: NoteDuration;
  slots: number;
  notes: TabNote[];
}

export interface TabChordMark {
  slot: number;
  label: string;
}

export interface TabMeasure {
  num: number;
  bar: BarlineKind;
  events: TabEvent[];
  chords: TabChordMark[];
}

export interface ChordVoicing {
  name: string;
  /** Frets ordered low-to-high: [E6, A5, D4, G3, B2, e1] (-1 = muted, 0 = open) */
  frets: [number, number, number, number, number, number];
  baseFret: number;
  barreFret?: number;
}

export interface ScoreSection {
  id: string;
  title: string;
  badge: string;
  measures: number[];
  repeats?: number;
}

export type DrillStage = 1 | 2 | 3 | 4 | 5;

export interface ScoreDrill extends ScoreSection {
  stage: DrillStage;
  stageLabel: string;
  /** Concise focus tags (e.g., "C#m · F#m · Bm · F") */
  focus: string;
  /** Recommended starting practice tempo in BPM */
  startBpm: number;
  /** Target song tempo in BPM */
  targetBpm: number;
  /** Optional newly authored drill measures; if omitted, measures resolve from score.measures */
  customMeasures?: TabMeasure[];
}

export interface GuitarScore {
  id: string;
  title: string;
  artist: string;
  key: string;
  tuning: string;
  capo: number;
  bpm: number;
  timeSignature: string;
  sourceUrl?: string;
  measures: Map<number, TabMeasure>;
  chords: ChordVoicing[];
  resolveChordVoicing: (label: string, measureNum: number) => ChordVoicing | null;
  compactSections: ScoreSection[];
  fullSections: ScoreSection[];
  drills?: ScoreDrill[];
}
