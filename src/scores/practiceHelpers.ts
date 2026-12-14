import type { VoiceFocus } from './types';

/**
 * Returns true if the given guitar string (1 = high e, 6 = low E) belongs to
 * the active voice focus filter (`all`, `bass` = strings 4–6, `treble` = strings 1–3).
 */
export function matchesVoiceFocus(stringNum: number, focus: VoiceFocus): boolean {
  if (focus === 'bass') return stringNum >= 4;
  if (focus === 'treble') return stringNum <= 3;
  return true;
}
