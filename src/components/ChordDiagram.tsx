import { useLayoutEffect, useRef, useState } from 'react';
import { getVoicingPitches } from '../audio/guitarSynth';
import type { ChordVoicing } from '../scores/types';

interface ChordDiagramSvgProps {
  voicing: ChordVoicing;
  maxWidth?: number;
  anchorStrings?: number[];
}

export function ChordDiagramSvg({
  voicing,
  maxWidth = 104,
  anchorStrings,
}: ChordDiagramSvgProps) {
  const width = 104;
  const height = 94;
  const left = 22;
  const top = 21;
  const strSpacing = 12;
  const fretSpacing = 15;
  const numFrets = 4;
  const base = voicing.baseFret || 1;

  let barreX1 = -1;
  let barreX2 = -1;
  let barreY = -1;
  if (voicing.barreFret) {
    const rel = voicing.barreFret - base + 1;
    if (rel >= 1 && rel <= numFrets) {
      const first = voicing.frets.indexOf(voicing.barreFret);
      const last = voicing.frets.lastIndexOf(voicing.barreFret);
      if (first >= 0 && last > first) {
        barreX1 = left + first * strSpacing;
        barreX2 = left + last * strSpacing;
        barreY = top + (rel - 0.5) * fretSpacing;
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="chord-diagram-svg"
      style={{ maxWidth }}
      aria-hidden="true"
    >
      {base > 1 ? (
        <text
          x={17}
          y={top + fretSpacing * 0.72}
          textAnchor="end"
          fontSize={10.5}
          fontFamily="var(--font-mono)"
          fill="var(--muted)"
        >
          {base}fr
        </text>
      ) : (
        <line
          x1={left}
          y1={top}
          x2={left + strSpacing * 5}
          y2={top}
          stroke="var(--ink)"
          strokeWidth={3}
          strokeLinecap="round"
        />
      )}

      {Array.from({ length: numFrets + 1 }, (_, f) => {
        const y = top + f * fretSpacing;
        return (
          <line
            key={`f-${f}`}
            x1={left}
            y1={y}
            x2={left + strSpacing * 5}
            y2={y}
            stroke="var(--rule-strong)"
            strokeWidth={1}
          />
        );
      })}

      {Array.from({ length: 6 }, (_, s) => {
        const x = left + s * strSpacing;
        return (
          <line
            key={`s-${s}`}
            x1={x}
            y1={top}
            x2={x}
            y2={top + numFrets * fretSpacing}
            stroke="var(--muted)"
            strokeOpacity={0.55}
            strokeWidth={s < 3 ? 1.3 : 1}
          />
        );
      })}

      {barreX1 >= 0 && (
        <line
          x1={barreX1}
          y1={barreY}
          x2={barreX2}
          y2={barreY}
          stroke="var(--accent)"
          strokeWidth={8}
          strokeLinecap="round"
          opacity={0.26}
        />
      )}

      {voicing.frets.map((fret, s) => {
        const x = left + s * strSpacing;
        if (fret < 0) {
          return (
            <text
              key={`n-${s}`}
              x={x}
              y={top - 6}
              textAnchor="middle"
              fontSize={11}
              fontFamily="var(--font-mono)"
              fill="var(--muted)"
            >
              ×
            </text>
          );
        }
        if (fret === 0) {
          return (
            <circle
              key={`n-${s}`}
              cx={x}
              cy={top - 8.5}
              r={3.3}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={1.3}
            />
          );
        }
        const rel = fret - base + 1;
        const y = top + (rel - 0.5) * fretSpacing;
        const stringNum = 6 - s;
        const isAnchor = Boolean(anchorStrings?.includes(stringNum));
        return (
          <g key={`n-${s}`}>
            {isAnchor && (
              <circle
                cx={x}
                cy={y}
                r={6.1}
                fill="none"
                stroke="var(--tune-good)"
                strokeWidth={1.5}
              />
            )}
            <circle cx={x} cy={y} r={4.4} fill="var(--accent)" />
          </g>
        );
      })}
    </svg>
  );
}

export interface HoveredChordState {
  voicing: ChordVoicing;
  anchorRect: DOMRect;
}

interface ChordPopoverProps {
  hovered: HoveredChordState | null;
}

export function ChordPopover({ hovered }: ChordPopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!hovered || !el) {
      setPos(null);
      return;
    }

    const popRect = el.getBoundingClientRect();
    const { anchorRect } = hovered;
    const margin = 10;

    let left = anchorRect.left + anchorRect.width / 2 - popRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, left));

    let top = anchorRect.top - popRect.height - 10;
    if (top < margin) {
      top = anchorRect.bottom + 10;
    }

    setPos({ left: Math.round(left), top: Math.round(top) });
  }, [hovered]);

  if (!hovered) return null;

  const { voicing } = hovered;
  const fretStr = voicing.frets.map((f) => (f < 0 ? 'x' : String(f))).join('');
  const pitches = getVoicingPitches(voicing);

  return (
    <div
      ref={ref}
      role="tooltip"
      className="chord-popover no-print"
      style={
        pos
          ? { left: pos.left, top: pos.top, opacity: 1 }
          : { left: -9999, top: -9999, opacity: 0 }
      }
    >
      <div className="chord-popover-head">
        <span className="chord-popover-name">{voicing.name}</span>
        <span className="chord-popover-frets">{fretStr}</span>
      </div>
      <ChordDiagramSvg voicing={voicing} maxWidth={128} />
      <div className="chord-popover-pitches">{pitches.join(' · ')}</div>
    </div>
  );
}
