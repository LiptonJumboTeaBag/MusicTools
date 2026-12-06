import { describe, expect, it } from 'vitest';
import {
  centsBetween,
  getTargetPitchInfo,
  intervalOffsetFromEtCents,
} from '../tuning';

describe('tuning systems (12-TET, Just Intonation, Pythagorean, Meantone)', () => {
  it('computes exact 5-limit Just Intonation deviations from 12-TET', () => {
    expect(intervalOffsetFromEtCents('just-5', 0)).toBeCloseTo(0, 5);
    // Pure minor 3rd (6:5) is +15.64¢ sharper than 12-TET
    expect(intervalOffsetFromEtCents('just-5', 3)).toBeCloseTo(15.641, 2);
    // Pure major 3rd (5:4) is -13.69¢ flatter than 12-TET
    expect(intervalOffsetFromEtCents('just-5', 4)).toBeCloseTo(-13.686, 2);
    // Pure 4th (4:3) is -1.96¢
    expect(intervalOffsetFromEtCents('just-5', 5)).toBeCloseTo(-1.955, 2);
    // Pure 5th (3:2) is +1.96¢
    expect(intervalOffsetFromEtCents('just-5', 7)).toBeCloseTo(1.955, 2);
  });

  it('computes pure 7:4 harmonic seventh in 7-limit Jazz/Blues tuning', () => {
    expect(intervalOffsetFromEtCents('just-7', 10)).toBeCloseTo(-31.174, 2);
  });

  it('computes exact target frequencies for A4=440 and non-standard A4=442', () => {
    // Concert C5 (MIDI 72) as minor 3rd above A4 (440 Hz) in 5-limit Just Intonation = 440 * 6/5 = 528 Hz
    const info = getTargetPitchInfo(72, 3, {
      systemId: 'just-5',
      a4Hz: 440,
      toleranceCents: 10,
      applyToPlayback: true,
    });
    expect(info.targetHz).toBeCloseTo(528, 3);
    expect(info.ratioLabel).toBe('6:5');
    expect(centsBetween(info.targetHz, info.etHz)).toBeCloseTo(15.641, 2);

    // A4 = 442 Hz shifts root A4 by ~+7.85¢
    const a442 = getTargetPitchInfo(69, 0, {
      systemId: 'equal',
      a4Hz: 442,
      toleranceCents: 10,
      applyToPlayback: true,
    });
    expect(a442.targetHz).toBeCloseTo(442, 4);
    expect(a442.detuneFromA440Cents).toBeCloseTo(7.85, 1);
  });
});
