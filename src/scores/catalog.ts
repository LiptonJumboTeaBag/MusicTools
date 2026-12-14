import { OPEN_STRING_MIDI, PITCH_NAMES } from '../audio/guitarSynth';
import type {
  BarlineKind,
  ChordVoicing,
  GuitarScore,
  NoteDuration,
  ScoreDrill,
  ScoreSection,
  TabChordMark,
  TabEvent,
  TabMeasure,
  TabNote,
} from './types';

type RawMeasureTuple = [number, BarlineKind, string];

const DURATION_SLOTS: Record<NoteDuration, number> = {
  e: 1,
  q: 2,
  h: 4,
  w: 8,
};

const ONE_MORE_TIME_RAW: RawMeasureTuple[] = [
  [1, '', 'empty'],
  [2, '|:', 'q:1/7+2/5+3/6+4/7+5/0 e:1/7+2/5 e:5/0 e:1/7+2/6+3/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [3, ':|', 'e:1/7+2/7+3/7+5/0 e:3/7 e:1/9+2/7 e:5/0 e:1/7+2/6+3/7+5/0 e:3/7 e:1/7+2/6 e:3/7'],
  [4, '', 'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [5, '', 'e:1/9+2/7+3/7+4/0 e:3/7 e:1/9+2/7 e:4/0 e:1/7+2/6+3/7+4/0 e:3/7 e:1/7+2/6 e:4/0'],
  [6, '', 'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [7, '', 'e:1/9+2/7+3/7+4/0 e:3/7 e:1/9+2/7 e:4/0 e:1/7+2/6+3/7+4/0 e:3/7 e:1/7+2/6 e:4/0'],
  [8, '', 'e:2/5+5/4 e:3/6+4/6 e:1/4+2/5 e:6/4 e:2/2+3/2+6/2 e:4/4 e:1/2+2/2 e:4/4'],
  [9, '', 'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 e:2/1+3/2+6/1 e:3/2 e:1/1 e:6/1'],
  [10, '', 'e:2/5+5/4 e:3/6+4/6 e:1/4+2/5 e:6/4 e:2/2+3/2+6/2 e:4/4 e:1/2+2/2 e:4/4'],
  [11, '||', 'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 e:2/1+3/2+6/1 e:3/2 e:1/1 e:6/1'],
  [12, '', 'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [13, '', 'e:1/9+2/7+3/7+4/0 e:3/7 e:1/9+2/7 e:4/0 e:1/7+2/6+3/7+4/0 e:3/7 e:1/7+2/6 e:4/0'],
  [14, '', 'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [15, '', 'e:1/9+2/7+3/7+4/0 e:3/7 e:1/9+2/7 e:4/0 e:1/7+2/6+3/7+4/0 e:3/7 e:1/7+2/6 e:4/0'],
  [16, '', 'e:2/5+5/4 e:3/6+4/6 e:1/4+2/5 e:6/4 e:2/2+3/2+6/2 e:4/4 e:1/2+2/2 e:4/4'],
  [17, '', 'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 e:2/1+3/2+6/1 e:3/2 e:1/1 e:6/1'],
  [18, '', 'e:2/5+5/4 e:3/6+4/6 e:1/4+2/5 e:6/4 e:2/2+3/2+6/2 e:4/4 e:1/2+2/2 e:4/4'],
  [19, '||', 'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 h:1/1+2/1+3/2+4/3+5/3+6/1'],
  [20, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [21, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [22, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [23, '', 'e:5/2 e:3/2 e:1/2 e:5/0 e:6/0 e:4/2 e:1/0+2/0+3/1 e:4/2'],
  [24, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [25, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [26, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [27, '||', 'e:5/2 e:3/2 e:1/2 e:5/0 h:1/0+2/0+3/1+4/2+5/2+6/0'],
  [28, '', 'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/5'],
  [29, '', 'e:1/0+2/2+5/0 e:4/2 e:2/2+3/2 e:5/0 q:1/0+2/2+3/2+4/2+5/0 e:2/2+3/2 e:5/0'],
  [30, '||', 'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 h:2/3+3/4+4/5+6/3'],
  [31, '', 'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [32, '', 'e:1/9+2/7+3/7+4/0 e:3/7 e:1/9+2/7 e:4/0 e:1/7+2/6+3/7+4/0 e:3/7 e:1/7+2/6 e:4/0'],
  [33, '', 'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [34, '', 'e:1/9+2/7+3/7+4/0 e:3/7 e:1/9+2/7 e:4/0 e:1/7+2/6+3/7+4/0 e:3/7 e:1/7+2/6 e:4/0'],
  [35, '', 'e:2/5+5/4 e:3/6+4/6 e:1/4+2/5 e:6/4 e:2/2+3/2+6/2 e:4/4 e:1/2+2/2 e:4/4'],
  [36, '', 'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 e:2/1+3/2+6/1 e:3/2 e:1/1 e:6/1'],
  [37, '', 'e:2/5+5/4 e:3/6+4/6 e:1/4+2/5 e:6/4 e:2/2+3/2+6/2 e:4/4 e:1/2+2/2 e:4/4'],
  [38, '||', 'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 h:1/1+2/1+3/2+4/3+5/3+6/1'],
  [39, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [40, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [41, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [42, '', 'e:5/2 e:3/2 e:1/2 e:5/0 e:6/0 e:4/2 e:1/0+2/0+3/1 e:4/2'],
  [43, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [44, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [45, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [46, '||', 'e:5/2 e:3/2 e:1/2 e:5/0 h:1/0+2/0+3/1+4/2+5/2+6/0'],
  [47, '', 'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/5'],
  [48, '', 'e:1/0+2/2+5/0 e:4/2 e:2/2+3/2 e:5/0 q:1/0+2/2+3/2+4/2+5/0 e:2/2+3/2 e:5/0'],
  [49, '||', 'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 h:2/3+3/4+4/5+6/3'],
  [50, '', 'e:6/1 e:4/3 e:1/1+2/1 e:4/3 e:6/3 e:3/0 e:1/3+2/0 e:3/0'],
  [51, '', 'e:2/1+3/2+5/0 e:4/2 e:2/0+3/0+6/3 e:4/0 e:2/1+3/2+6/2 e:4/2 e:2/1+3/2 e:4/2'],
  [52, '', 'e:6/1 e:4/3 e:1/1+2/1 e:4/3 e:6/3 e:3/0 e:1/3+2/0 e:3/0'],
  [53, '||', 'q:1/0+2/0+3/2+4/2+5/2+6/0 q:1/0+2/0+3/2+4/2+5/2+6/0 e:6/0 e:1/0 e:2/0 e:3/1'],
  [54, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [55, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [56, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [57, '', 'e:5/2 e:3/2 e:1/2 e:5/0 e:6/0 e:4/2 e:1/0+2/0+3/1 e:4/2'],
  [58, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [59, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [60, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [61, '', 'e:5/2 e:3/2 e:1/2 e:5/0 e:6/0 e:4/2 e:1/0+2/0+3/1 e:4/2'],
  [62, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [63, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [64, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [65, '||', 'e:5/2 e:3/2 e:1/2 e:5/0 h:1/0+2/0+3/1+4/2+5/2+6/0'],
  [66, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [67, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [68, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [69, '', 'e:5/2 e:3/2 e:1/2 e:5/0 h:1/0+2/0+3/1+4/2+5/2+6/0'],
  [70, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [71, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [72, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [73, '', 'e:5/2 e:3/2 e:1/2 e:5/0 h:1/0+2/0+3/1+4/2+5/2+6/0'],
  [74, '', 'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2'],
  [75, '', 'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2'],
  [76, '', 'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2'],
  [77, '||', 'e:5/2 e:3/2 e:1/2 e:5/0 h:1/0+2/0+3/1+4/2+5/2+6/0'],
  [78, '', 'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/5'],
  [79, '', 'e:1/0+2/2+5/0 e:4/2 e:2/2+3/2 e:5/0 q:1/0+2/2+3/2+4/2+5/0 e:2/2+3/2 e:5/0'],
  [80, '', 'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/5'],
  [81, '', 'e:1/0+2/2+5/0 e:4/2 e:2/2+3/2 e:5/0 q:1/0+2/2+3/2+4/2+5/0 e:2/2+3/2 e:5/0'],
  [82, '||', 'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 h:2/3+3/4+4/5+6/3'],
  [83, '', 'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0'],
  [84, '', 'e:1/7+2/7+5/0 e:3/7 e:1/9 e:3/7 e:1/7+2/6+3/7+5/0 e:3/7 e:2/6 e:3/0'],
  [85, '|]', 'w:1/0+2/0+3/2+4/2+5/0'],
];

const ONE_MORE_TIME_CHORD_MAP: Record<string, TabChordMark[]> = {
  empty: [],
  'q:1/7+2/5+3/6+4/7+5/0 e:1/7+2/5 e:5/0 e:1/7+2/6+3/6+5/0 e:3/6 e:1/7+2/6 e:5/0': [
    { slot: 0, label: 'Aadd9' },
    { slot: 4, label: 'A+(add9)' },
  ],
  'e:1/7+2/7+3/7+5/0 e:3/7 e:1/9+2/7 e:5/0 e:1/7+2/6+3/7+5/0 e:3/7 e:1/7+2/6 e:3/7': [
    { slot: 0, label: 'D6/A' },
    { slot: 4, label: 'Dm6/A' },
  ],
  'e:2/5+5/0 e:3/6 e:1/7+2/5 e:5/0 e:2/6+5/0 e:3/6 e:1/7+2/6 e:5/0': [
    { slot: 0, label: 'Aadd9' },
    { slot: 4, label: 'A+(add9)' },
  ],
  'e:1/9+2/7+3/7+4/0 e:3/7 e:1/9+2/7 e:4/0 e:1/7+2/6+3/7+4/0 e:3/7 e:1/7+2/6 e:4/0': [
    { slot: 0, label: 'Dmaj7' },
    { slot: 4, label: 'Dm6' },
  ],
  'e:2/5+5/4 e:3/6+4/6 e:1/4+2/5 e:6/4 e:2/2+3/2+6/2 e:4/4 e:1/2+2/2 e:4/4': [
    { slot: 0, label: 'C#m' },
    { slot: 4, label: 'F#m' },
  ],
  'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 e:2/1+3/2+6/1 e:3/2 e:1/1 e:6/1': [
    { slot: 0, label: 'Bm' },
    { slot: 4, label: 'F' },
  ],
  'e:2/3+3/4+5/2 e:4/4 e:1/2+2/3 e:5/0 h:1/1+2/1+3/2+4/3+5/3+6/1': [
    { slot: 0, label: 'Bm' },
    { slot: 4, label: 'F' },
  ],
  'e:1/0+2/2+3/2+5/0 e:4/2 e:2/2+3/2 e:4/2 e:2/2+3/1+5/0 e:4/2 e:2/2+3/1 e:4/2': [
    { slot: 0, label: 'A' },
    { slot: 4, label: 'Amaj7' },
  ],
  'e:2/3+3/4+6/3 e:4/5 e:2/3+3/4 e:4/5 e:2/2+3/3+6/2 e:4/4 e:1/2 e:6/2': [
    { slot: 0, label: 'G' },
    { slot: 4, label: 'F#' },
  ],
  'e:2/3+5/2 e:3/4 e:1/2 e:5/2 e:3/3+5/2 e:4/4 e:1/2 e:5/2': [
    { slot: 0, label: 'Bm' },
    { slot: 4, label: 'Bm(maj7)' },
  ],
  'e:5/2 e:3/2 e:1/2 e:5/0 e:6/0 e:4/2 e:1/0+2/0+3/1 e:4/2': [
    { slot: 0, label: 'Bm7' },
    { slot: 4, label: 'E' },
  ],
  'e:5/2 e:3/2 e:1/2 e:5/0 h:1/0+2/0+3/1+4/2+5/2+6/0': [
    { slot: 0, label: 'Bm7' },
    { slot: 4, label: 'E' },
  ],
  'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/5': [
    { slot: 0, label: 'G' },
  ],
  'e:1/0+2/2+5/0 e:4/2 e:2/2+3/2 e:5/0 q:1/0+2/2+3/2+4/2+5/0 e:2/2+3/2 e:5/0': [
    { slot: 0, label: 'A' },
  ],
  'e:2/3+3/4+6/3 e:5/5 e:2/3+3/4 e:6/3 h:2/3+3/4+4/5+6/3': [{ slot: 0, label: 'G' }],
  'e:6/1 e:4/3 e:1/1+2/1 e:4/3 e:6/3 e:3/0 e:1/3+2/0 e:3/0': [
    { slot: 0, label: 'F' },
    { slot: 4, label: 'G' },
  ],
  'e:2/1+3/2+5/0 e:4/2 e:2/0+3/0+6/3 e:4/0 e:2/1+3/2+6/2 e:4/2 e:2/1+3/2 e:4/2': [
    { slot: 0, label: 'Am' },
    { slot: 2, label: 'G' },
    { slot: 4, label: 'F#m7b5' },
  ],
  'q:1/0+2/0+3/2+4/2+5/2+6/0 q:1/0+2/0+3/2+4/2+5/2+6/0 e:6/0 e:1/0 e:2/0 e:3/1': [
    { slot: 0, label: 'Esus4' },
    { slot: 4, label: 'E' },
  ],
  'e:1/7+2/7+5/0 e:3/7 e:1/9 e:3/7 e:1/7+2/6+3/7+5/0 e:3/7 e:2/6 e:3/0': [
    { slot: 0, label: 'D6/A' },
    { slot: 4, label: 'Dm6/A' },
  ],
  'w:1/0+2/0+3/2+4/2+5/0': [{ slot: 0, label: 'Asus2' }],
};

const ONE_MORE_TIME_CHORDS: ChordVoicing[] = [
  { name: 'Aadd9', frets: [-1, 0, 7, 6, 5, 7], baseFret: 5 },
  { name: 'A+(add9)', frets: [-1, 0, -1, 6, 6, 7], baseFret: 5 },
  { name: 'D6/A', frets: [-1, 0, -1, 7, 7, 7], baseFret: 5 },
  { name: 'Dm6/A', frets: [-1, 0, -1, 7, 6, 7], baseFret: 5 },
  { name: 'Dmaj7', frets: [-1, -1, 0, 7, 7, 9], baseFret: 6 },
  { name: 'Dm6', frets: [-1, -1, 0, 7, 6, 7], baseFret: 5 },
  { name: 'C#m', frets: [-1, 4, 6, 6, 5, 4], baseFret: 4, barreFret: 4 },
  { name: 'F#m', frets: [2, -1, 4, 2, 2, 2], baseFret: 2, barreFret: 2 },
  { name: 'Bm', frets: [-1, 2, 4, 4, 3, 2], baseFret: 2, barreFret: 2 },
  { name: 'F', frets: [1, 3, 3, 2, 1, 1], baseFret: 1, barreFret: 1 },
  { name: 'A', frets: [-1, 0, 2, 2, 2, 0], baseFret: 1 },
  { name: 'Amaj7', frets: [-1, 0, 2, 1, 2, 0], baseFret: 1 },
  { name: 'G', frets: [3, 5, 5, 4, 3, -1], baseFret: 3, barreFret: 3 },
  { name: 'F#', frets: [2, -1, 4, 3, 2, 2], baseFret: 2, barreFret: 2 },
  { name: 'Bm(maj7)', frets: [-1, 2, 4, 3, -1, 2], baseFret: 1 },
  { name: 'Bm7', frets: [-1, 2, -1, 2, -1, 2], baseFret: 1 },
  { name: 'E', frets: [0, 2, 2, 1, 0, 0], baseFret: 1 },
  { name: 'Am', frets: [-1, 0, 2, 2, 1, -1], baseFret: 1 },
  { name: 'F#m7b5', frets: [2, -1, 2, 2, 1, -1], baseFret: 1 },
  { name: 'Esus4', frets: [0, 2, 2, 2, 0, 0], baseFret: 1 },
  { name: 'Asus2', frets: [-1, 0, 2, 2, 0, 0], baseFret: 1 },
];

const CHORD_BY_NAME = new Map(ONE_MORE_TIME_CHORDS.map((c) => [c.name, c]));
const BRIDGE_G_VOICING: ChordVoicing = { name: 'G', frets: [3, -1, 0, 0, 0, 3], baseFret: 1 };
const BRIDGE_F_VOICING: ChordVoicing = { name: 'F', frets: [1, -1, 3, -1, 1, 1], baseFret: 1 };

function parseMeasure(raw: RawMeasureTuple): TabMeasure {
  const [num, bar, data] = raw;
  const events: TabEvent[] = [];
  let pos = 0;

  if (data !== 'empty') {
    for (const token of data.split(/\s+/)) {
      const [durRaw, notesStr] = token.split(':');
      const dur = durRaw as NoteDuration;
      const slots = DURATION_SLOTS[dur];
      const notes: TabNote[] = notesStr.split('+').map((pair) => {
        const [stRaw, frRaw] = pair.split('/');
        const st = Number(stRaw) as 1 | 2 | 3 | 4 | 5 | 6;
        const fret = Number(frRaw);
        const midi = OPEN_STRING_MIDI[st] + fret;
        const pitchName = `${PITCH_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
        return { string: st, fret, midi, pitchName };
      });
      events.push({ slot: pos, dur, slots, notes });
      pos += slots;
    }
  }

  return {
    num,
    bar,
    events,
    chords: ONE_MORE_TIME_CHORD_MAP[data] ?? [],
  };
}

/**
 * Unique musical building blocks of the piece — every distinct riff, cadence,
 * and harmonic pattern appears once with zero redundant repeats.
 */
const COMPACT_SECTIONS: ScoreSection[] = [
  { id: 'intro', title: 'Intro', badge: 'm2–3 ×2', measures: [2, 3], repeats: 2 },
  {
    id: 'verse-pedal',
    title: 'Verse · Pedal',
    badge: 'm4–5 ×2',
    measures: [4, 5],
    repeats: 2,
  },
  {
    id: 'verse-barre',
    title: 'Verse · Barre',
    badge: 'm16–19',
    measures: [16, 17, 18, 19],
  },
  {
    id: 'chorus',
    title: 'Chorus',
    badge: 'm20–27',
    measures: [20, 21, 22, 23, 24, 25, 26, 27],
  },
  { id: 'vamp', title: 'G–A–G Vamp', badge: 'm28–30', measures: [28, 29, 30] },
  { id: 'bridge', title: 'Bridge', badge: 'm50–53', measures: [50, 51, 52, 53] },
  { id: 'outro', title: 'Outro', badge: 'm83–85', measures: [83, 84, 85] },
];

/**
 * Complete through-composed song form (m2–85) aligned strictly to 8-bar verse
 * periods (VA×2 + VB×2), 4-bar chorus cycles, and standalone G–A–G interludes.
 */
const FULL_SECTIONS: ScoreSection[] = [
  { id: 'intro', title: 'Intro', badge: 'm2–3 ×2', measures: [2, 3], repeats: 2 },
  {
    id: 'verse1a',
    title: 'Verse 1A',
    badge: 'm4–11',
    measures: [4, 5, 6, 7, 8, 9, 10, 11],
  },
  {
    id: 'verse1b',
    title: 'Verse 1B',
    badge: 'm12–19',
    measures: [12, 13, 14, 15, 16, 17, 18, 19],
  },
  {
    id: 'chorus1',
    title: 'Chorus 1',
    badge: 'm20–27',
    measures: [20, 21, 22, 23, 24, 25, 26, 27],
  },
  { id: 'interlude1', title: 'Interlude 1', badge: 'm28–30', measures: [28, 29, 30] },
  {
    id: 'verse2',
    title: 'Verse 2',
    badge: 'm31–38',
    measures: [31, 32, 33, 34, 35, 36, 37, 38],
  },
  {
    id: 'chorus2',
    title: 'Chorus 2',
    badge: 'm39–46',
    measures: [39, 40, 41, 42, 43, 44, 45, 46],
  },
  { id: 'interlude2', title: 'Interlude 2', badge: 'm47–49', measures: [47, 48, 49] },
  { id: 'bridge', title: 'Bridge', badge: 'm50–53', measures: [50, 51, 52, 53] },
  {
    id: 'chorus3',
    title: 'Chorus 3',
    badge: 'm54–65',
    measures: [54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65],
  },
  {
    id: 'chorus4',
    title: 'Chorus 4',
    badge: 'm66–77',
    measures: [66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77],
  },
  {
    id: 'final-vamp',
    title: 'Final Vamp',
    badge: 'm78–82',
    measures: [78, 79, 80, 81, 82],
  },
  { id: 'outro', title: 'Outro', badge: 'm83–85', measures: [83, 84, 85] },
];

/**
 * Progressive drills ordered from core pedal grooves and barre bottlenecks
 * to the two hardest section-transition seams so the player can stitch the
 * entire song together smoothly at 60 BPM.
 */
const ONE_MORE_TIME_DRILLS: ScoreDrill[] = [
  {
    id: 'drill-intro-pedal',
    title: 'High Pedal Cliché',
    badge: 'm2–3',
    focus: 'Frets 5–9 · Open A Pedal',
    startBpm: 44,
    targetBpm: 60,
    measures: [2, 3],
  },
  {
    id: 'drill-verse-bass',
    title: 'Verse Bass Shift',
    badge: 'm4–5',
    focus: 'A→D Pedal · Stretch to 9',
    startBpm: 46,
    targetBpm: 60,
    measures: [4, 5],
  },
  {
    id: 'drill-barre-cascade',
    title: 'Barre Cascade',
    badge: 'm8–9',
    focus: 'C#m · F#m · Bm · F',
    startBpm: 40,
    targetBpm: 60,
    measures: [8, 9],
  },
  {
    id: 'drill-chorus-walkdown',
    title: 'Chorus Walkdown',
    badge: 'm20–21',
    focus: 'A · Amaj7 · G · F#',
    startBpm: 46,
    targetBpm: 60,
    measures: [20, 21],
  },
  {
    id: 'drill-bm-cliche',
    title: 'Bm Line Cliché',
    badge: 'm22–23',
    focus: 'Bm · Bm(maj7) · Bm7 · E',
    startBpm: 46,
    targetBpm: 60,
    measures: [22, 23],
  },
  {
    id: 'drill-bridge-changes',
    title: 'Bridge Quick Changes',
    badge: 'm50–53',
    focus: 'Am · G · F#m7b5 · Esus4',
    startBpm: 44,
    targetBpm: 60,
    measures: [50, 51, 52, 53],
  },
  {
    id: 'drill-seam-chorus',
    title: 'Seam · Verse → Chorus',
    badge: 'm18–21',
    focus: '1st-Fret F Hold → Open A',
    startBpm: 44,
    targetBpm: 60,
    measures: [18, 19, 20, 21],
  },
  {
    id: 'drill-seam-leap',
    title: 'Seam · Vamp → High Verse',
    badge: 'm29–32',
    focus: '3rd-Fret G → 5th-Fret Aadd9',
    startBpm: 44,
    targetBpm: 60,
    measures: [29, 30, 31, 32],
  },
];

export const ONE_MORE_TIME_SCORE: GuitarScore = {
  id: 'one-more-time-one-more-chance',
  title: 'One More Time, One More Chance',
  artist: '山崎まさよし (Masayoshi Yamazaki)',
  key: 'A',
  tuning: 'E A D G B e',
  capo: 0,
  bpm: 60,
  timeSignature: '4/4',
  sourceUrl:
    'https://www.songsterr.com/a/wsa/masayoshi-yamazaki-one-more-time-one-more-chance-acoustic-tab-s49348',
  measures: new Map(ONE_MORE_TIME_RAW.map((r) => [r[0], parseMeasure(r)])),
  chords: ONE_MORE_TIME_CHORDS,
  resolveChordVoicing: (label, measureNum) => {
    if (label === 'G' && measureNum >= 50 && measureNum <= 52) return BRIDGE_G_VOICING;
    if (label === 'F' && (measureNum === 50 || measureNum === 52)) return BRIDGE_F_VOICING;
    return CHORD_BY_NAME.get(label) ?? null;
  },
  compactSections: COMPACT_SECTIONS,
  fullSections: FULL_SECTIONS,
  drills: ONE_MORE_TIME_DRILLS,
};

export const SCORES_CATALOG: GuitarScore[] = [ONE_MORE_TIME_SCORE];
