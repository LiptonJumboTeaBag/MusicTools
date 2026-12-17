import type { DrillBar } from './drills';

export interface AbcRenderOptions {
  bpm: number;
  showChords: boolean;
  showDegrees: boolean;
  showNoteNames: boolean;
  barsPerLine?: number;
}

/**
 * Format an ABC duration multiplier relative to L:1/8 (eighth note base).
 * 0.5 beats = eighth -> ""
 * 1.0 beats = quarter -> "2"
 * 1.5 beats = dotted quarter -> "3"
 * 2.0 beats = half -> "4"
 */
function durationToken(durationBeats: number, useQuarterBase: boolean): string {
  if (useQuarterBase) {
    if (durationBeats === 1) return '';
    if (durationBeats === 0.5) return '/2';
    if (durationBeats === 2) return '2';
    return '';
  }
  const eighths = Math.round(durationBeats * 2);
  return eighths === 1 ? '' : String(eighths);
}

/**
 * Generate a clean ABC notation string for a 12-bar drill.
 * Preserves exact 1-to-1 correspondence between DrillNote.globalIndex and
 * ABCJS rendered `.abcjs-note` SVG elements.
 */
export function generateAbcNotation(bars: DrillBar[], options: AbcRenderOptions): string {
  const allQuarters = bars.every((b) => b.notes.every((n) => n.durationBeats === 1));
  const barsPerLine =
    typeof options.barsPerLine === 'number' &&
    Number.isFinite(options.barsPerLine) &&
    options.barsPerLine > 0
      ? Math.floor(options.barsPerLine)
      : allQuarters
        ? 4
        : 3;
  const unitLength = allQuarters ? '1/4' : '1/8';

  const lines: string[] = [
    'X:1',
    'M:4/4',
    `L:${unitLength}`,
    `Q:1/4=${Math.round(options.bpm)}`,
    'K:C',
  ];

  for (let start = 0; start < bars.length; start += barsPerLine) {
    const chunk = bars.slice(start, start + barsPerLine);
    const barStrings = chunk.map((bar, idxInChunk) => {
      const isLastBarOverall = start + idxInChunk === bars.length - 1;
      const chordPrefix = options.showChords ? `"${bar.writtenChordLabel}"` : '';

      const noteTokens: string[] = [];
      for (let i = 0; i < bar.notes.length; i++) {
        const n = bar.notes[i];
        const prefix = i === 0 ? chordPrefix : '';
        const dur = durationToken(n.durationBeats, allQuarters);
        const token = `${prefix}${n.abcToken}${dur}`;

        // Group eighth notes cleanly in pairs/fours for readable beaming
        if (!allQuarters && n.durationBeats === 0.5 && i + 1 < bar.notes.length) {
          const next = bar.notes[i + 1];
          const sameBeatHalf =
            Math.floor(n.beatOffset / 2) === Math.floor(next.beatOffset / 2) &&
            next.durationBeats === 0.5;
          noteTokens.push(sameBeatHalf ? token : `${token} `);
        } else {
          noteTokens.push(`${token} `);
        }
      }

      const barline = isLastBarOverall ? '|]' : '|';
      return `${noteTokens.join('').trim()} ${barline}`;
    });

    lines.push(barStrings.join(' '));

    if (options.showDegrees || options.showNoteNames) {
      const lyricTokens = chunk.flatMap((bar) =>
        bar.notes.map((n) => {
          if (options.showDegrees && options.showNoteNames) {
            return `${n.degreeLabel}(${n.name})`;
          }
          return options.showDegrees ? n.degreeLabel : n.name;
        }),
      );
      lines.push(`w: ${lyricTokens.join(' ')}`);
    }
  }

  return `${lines.join('\n')}\n`;
}
