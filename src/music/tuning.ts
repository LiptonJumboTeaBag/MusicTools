export type TuningSystemId = 'equal' | 'just-5' | 'just-7' | 'pythagorean' | 'meantone';

export interface TuningIntervalSpec {
  /** Exact frequency ratio relative to chord root (e.g. 6/5 = 1.2) */
  ratio: number;
  /** Human-readable ratio label (e.g. "6:5", "7:4", "12-TET") */
  ratioLabel: string;
}

export interface TuningSystemProfile {
  id: TuningSystemId;
  name: string;
  shortName: string;
  description: string;
  /** 12 interval specs indexed by semitone above bar root (0..11) */
  intervals: TuningIntervalSpec[];
}

const ET_INTERVALS: TuningIntervalSpec[] = Array.from({ length: 12 }, (_, s) => ({
  ratio: Math.pow(2, s / 12),
  ratioLabel: '12-TET',
}));

/** 5-Limit Just Intonation: pure harmonic triads, fourths, and fifths relative to the bar root */
const JUST_5_INTERVALS: TuningIntervalSpec[] = [
  { ratio: 1 / 1,   ratioLabel: '1:1' },
  { ratio: 16 / 15, ratioLabel: '16:15' },
  { ratio: 9 / 8,   ratioLabel: '9:8' },
  { ratio: 6 / 5,   ratioLabel: '6:5' },    // +15.6¢ pure minor 3rd
  { ratio: 5 / 4,   ratioLabel: '5:4' },    // -13.7¢ pure major 3rd
  { ratio: 4 / 3,   ratioLabel: '4:3' },    // -2.0¢ pure 4th
  { ratio: 45 / 32, ratioLabel: '45:32' },  // -9.8¢
  { ratio: 3 / 2,   ratioLabel: '3:2' },    // +2.0¢ pure 5th
  { ratio: 8 / 5,   ratioLabel: '8:5' },    // +13.7¢ pure minor 6th
  { ratio: 5 / 3,   ratioLabel: '5:3' },    // -15.6¢ pure major 6th
  { ratio: 9 / 5,   ratioLabel: '9:5' },    // +17.6¢ pure 5-limit m7
  { ratio: 15 / 8,  ratioLabel: '15:8' },   // -11.7¢ pure major 7th
];

/** 7-Limit Jazz/Blues Just Intonation: locks dominant & blues ♭7 to the pure harmonic 7:4 (-31.2¢) */
const JUST_7_INTERVALS: TuningIntervalSpec[] = [
  { ratio: 1 / 1,   ratioLabel: '1:1' },
  { ratio: 16 / 15, ratioLabel: '16:15' },
  { ratio: 9 / 8,   ratioLabel: '9:8' },
  { ratio: 6 / 5,   ratioLabel: '6:5' },    // +15.6¢ pure minor 3rd
  { ratio: 5 / 4,   ratioLabel: '5:4' },    // -13.7¢ pure major 3rd
  { ratio: 4 / 3,   ratioLabel: '4:3' },    // -2.0¢ pure 4th
  { ratio: 7 / 5,   ratioLabel: '7:5' },    // -17.5¢ septimal tritone
  { ratio: 3 / 2,   ratioLabel: '3:2' },    // +2.0¢ pure 5th
  { ratio: 8 / 5,   ratioLabel: '8:5' },
  { ratio: 5 / 3,   ratioLabel: '5:3' },
  { ratio: 7 / 4,   ratioLabel: '7:4' },    // -31.2¢ pure harmonic 7th
  { ratio: 15 / 8,  ratioLabel: '15:8' },
];

/** Pythagorean tuning: stacked pure 3:2 fifths (expressive high major 3rds & tight leading tones) */
const PYTHAGOREAN_INTERVALS: TuningIntervalSpec[] = [
  { ratio: 1 / 1,       ratioLabel: '1:1' },
  { ratio: 256 / 243,   ratioLabel: '256:243' },
  { ratio: 9 / 8,       ratioLabel: '9:8' },
  { ratio: 32 / 27,     ratioLabel: '32:27' },   // -5.9¢
  { ratio: 81 / 64,     ratioLabel: '81:64' },   // +7.8¢
  { ratio: 4 / 3,       ratioLabel: '4:3' },     // -2.0¢
  { ratio: 729 / 512,   ratioLabel: '729:512' },
  { ratio: 3 / 2,       ratioLabel: '3:2' },     // +2.0¢
  { ratio: 128 / 81,    ratioLabel: '128:81' },
  { ratio: 27 / 16,     ratioLabel: '27:16' },   // +5.9¢
  { ratio: 16 / 9,      ratioLabel: '16:9' },    // -3.9¢
  { ratio: 243 / 128,   ratioLabel: '243:128' }, // +9.8¢
];

/** Quarter-Comma Meantone: pure 5:4 major thirds with fifths tempered by 1/4 syntonic comma */
const QCM_FIFTH = Math.pow(5, 0.25); // ~1.4953488
function meantoneRatio(fifthsSteps: number): number {
  let r = Math.pow(QCM_FIFTH, fifthsSteps);
  while (r >= 2) r /= 2;
  while (r < 1) r *= 2;
  return r;
}
const MEANTONE_FIFTH_STEPS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
const MEANTONE_INTERVALS: TuningIntervalSpec[] = MEANTONE_FIFTH_STEPS.map((steps, semi) => ({
  ratio: meantoneRatio(steps),
  ratioLabel: semi === 0 ? '1:1' : semi === 4 ? '5:4' : `5^(${steps}/4)`,
}));

export const TUNING_SYSTEMS: Record<TuningSystemId, TuningSystemProfile> = {
  equal: {
    id: 'equal',
    name: '12-TET (Equal Temperament)',
    shortName: '12-TET Equal',
    description: 'Standard equal 100¢ semitones used by modern pianos and digital tuners.',
    intervals: ET_INTERVALS,
  },
  'just-5': {
    id: 'just-5',
    name: 'Just Intonation (5-Limit Pure)',
    shortName: 'Just (5-Limit Pure)',
    description: 'Pure harmonic ratios relative to each bar root (♭3 = 6:5 +15.6¢, 3 = 5:4 −13.7¢, 5 = 3:2 +2.0¢).',
    intervals: JUST_5_INTERVALS,
  },
  'just-7': {
    id: 'just-7',
    name: 'Just Intonation (7-Limit Jazz/Blues)',
    shortName: 'Just (7-Limit Jazz)',
    description: 'Pure 5-limit triads plus the natural harmonic 7:4 seventh (−31.2¢) for locked horn-section chords.',
    intervals: JUST_7_INTERVALS,
  },
  pythagorean: {
    id: 'pythagorean',
    name: 'Pythagorean (Pure 3:2 Fifths)',
    shortName: 'Pythagorean',
    description: 'Stacked pure fifths — expressive bright major 3rds (+7.8¢) and tight melodic minor 3rds (−5.9¢).',
    intervals: PYTHAGOREAN_INTERVALS,
  },
  meantone: {
    id: 'meantone',
    name: 'Quarter-Comma Meantone',
    shortName: 'Meantone (Pure 3rds)',
    description: 'Pure 5:4 major thirds (−13.7¢) with slightly narrowed fifths (−3.4¢).',
    intervals: MEANTONE_INTERVALS,
  },
};

export const TUNING_SYSTEM_LIST: TuningSystemProfile[] = [
  TUNING_SYSTEMS.equal,
  TUNING_SYSTEMS['just-5'],
  TUNING_SYSTEMS['just-7'],
  TUNING_SYSTEMS.pythagorean,
  TUNING_SYSTEMS.meantone,
];

export interface TuningConfig {
  systemId: TuningSystemId;
  a4Hz: number;
  toleranceCents: number;
  applyToPlayback: boolean;
}

export interface TargetPitchInfo {
  targetHz: number;
  etHz: number;
  /** Cents offset of the active tuning target relative to 12-TET (e.g. +15.6 for pure 6:5 m3) */
  pureOffsetFromEtCents: number;
  /** Total cents detune relative to A4=440Hz 12-TET (used directly by Web Audio / smplr detune) */
  detuneFromA440Cents: number;
  ratioLabel: string;
}

export function centsBetween(measuredHz: number, referenceHz: number): number {
  return 1200 * Math.log2(measuredHz / referenceHz);
}

export function globalA4DetuneCents(a4Hz: number): number {
  return 1200 * Math.log2(a4Hz / 440);
}

export function getIntervalSpec(systemId: TuningSystemId, semitonesFromRoot: number): TuningIntervalSpec {
  const mod = ((semitonesFromRoot % 12) + 12) % 12;
  return TUNING_SYSTEMS[systemId].intervals[mod];
}

/**
 * Compute the exact cents deviation of an interval in `systemId` relative to 12-TET.
 * Positive = sharper than equal temperament; negative = flatter.
 */
export function intervalOffsetFromEtCents(systemId: TuningSystemId, semitonesFromRoot: number): number {
  const mod = ((semitonesFromRoot % 12) + 12) % 12;
  const spec = getIntervalSpec(systemId, mod);
  const pureCents = 1200 * Math.log2(spec.ratio);
  return pureCents - mod * 100;
}

/**
 * Compute exact target frequency (Hz) for a concert MIDI note given its scale interval
 * above the current bar's root, tuning system, and A4 reference pitch.
 */
export function getTargetPitchInfo(
  concertMidi: number,
  semitonesFromRoot: number,
  config: TuningConfig,
): TargetPitchInfo {
  const etHz = config.a4Hz * Math.pow(2, (concertMidi - 69) / 12);
  const pureOffsetFromEtCents = intervalOffsetFromEtCents(config.systemId, semitonesFromRoot);
  const targetHz = etHz * Math.pow(2, pureOffsetFromEtCents / 1200);
  const detuneFromA440Cents = globalA4DetuneCents(config.a4Hz) + pureOffsetFromEtCents;
  const { ratioLabel } = getIntervalSpec(config.systemId, semitonesFromRoot);

  return {
    targetHz,
    etHz,
    pureOffsetFromEtCents,
    detuneFromA440Cents,
    ratioLabel,
  };
}
