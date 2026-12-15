import { matchesVoiceFocus } from '../scores/practiceHelpers';
import type { ChordVoicing, TabMeasure, VoiceFocus } from '../scores/types';
import type { HoveredChordState } from './ChordDiagram';

interface TabStaffProps {
  sectionId: string;
  measures: TabMeasure[];
  activeMeasureKey: string | null;
  activeSlot: number | null;
  highlightedChord: string | null;
  voiceFocus?: VoiceFocus;
  viewBoxWidth?: number;
  measureWidth?: number;
  resolveVoicing: (label: string, measureNum: number) => ChordVoicing | null;
  onMeasureClick: (sectionId: string, measureNum: number) => void;
  onChordHover: (state: HoveredChordState | null) => void;
  onChordClick: (voicing: ChordVoicing) => void;
}

const STRING_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'] as const;

export function TabStaff({
  sectionId,
  measures,
  activeMeasureKey,
  activeSlot,
  highlightedChord,
  voiceFocus = 'all',
  viewBoxWidth,
  measureWidth,
  resolveVoicing,
  onMeasureClick,
  onChordHover,
  onChordClick,
}: TabStaffProps) {
  const hasRhLabels = measures.some((m) => m.events.some((ev) => Boolean(ev.rh)));
  const clefW = 32;
  const measW = measureWidth ?? 416;
  const rightPad = 14;
  const contentW = clefW + measures.length * measW + rightPad;
  const totalW = viewBoxWidth !== undefined ? Math.max(viewBoxWidth, contentW) : contentW;
  const totalH = hasRhLabels ? 204 : 190;

  const chordY = 25;
  const mNumY = 41;
  const staffTop = 51;
  const strGap = 17;
  const staffBottom = staffTop + 5 * strGap;
  const stemTop = staffBottom + 9;
  const stemBot = staffBottom + 32;
  const beamY = stemBot;

  return (
    <svg
      viewBox={`0 0 ${totalW} ${totalH}`}
      className="tab-staff-svg"
    >
      {/* String lines + left tuning labels */}
      {STRING_LABELS.map((label, s) => {
        const y = staffTop + s * strGap;
        const stringNum = s + 1;
        const inFocus = matchesVoiceFocus(stringNum, voiceFocus);
        return (
          <g key={label}>
            <line
              x1={clefW}
              y1={y}
              x2={clefW + measures.length * measW}
              y2={y}
              stroke="var(--muted)"
              strokeOpacity={inFocus ? 0.36 : 0.16}
              strokeWidth={s >= 3 ? 1.25 : 1}
            />
            <text
              x={14}
              y={y + 4}
              textAnchor="middle"
              fontSize={12}
              fontFamily="var(--font-mono)"
              fontWeight={500}
              fill="var(--muted)"
              opacity={inFocus ? 1 : 0.3}
            >
              {label}
            </text>
          </g>
        );
      })}

      {/* Measures */}
      {measures.map((m, idx) => {
        const x0 = clefW + idx * measW;
        const xr = x0 + measW;
        const innerPadL = m.bar === '|:' ? 28 : 22;
        const innerPadR = 22;
        const slotStep = (measW - innerPadL - innerPadR) / 7.5;
        const slotX = (slot: number) => x0 + innerPadL + slot * slotStep;

        const key = `${sectionId}:${m.num}`;
        const isActiveMeasure = activeMeasureKey === key;
        const isChordMatch =
          Boolean(highlightedChord) && m.chords.some((c) => c.label === highlightedChord);

        const beamGroups: [number[], number[]] = [[], []];
        for (const ev of m.events) {
          if (ev.dur === 'e') {
            beamGroups[ev.slot < 4 ? 0 : 1].push(slotX(ev.slot));
          }
        }

        return (
          <g key={key} data-measure-key={key}>
            {/* Highlight & clickable hit area */}
            {isChordMatch && (
              <rect
                x={x0}
                y={6}
                width={measW}
                height={totalH - 12}
                rx={6}
                className="tab-measure-match"
                pointerEvents="none"
              />
            )}
            {isActiveMeasure && (
              <rect
                x={x0}
                y={6}
                width={measW}
                height={totalH - 12}
                rx={6}
                className="tab-measure-active"
                pointerEvents="none"
              />
            )}
            {isActiveMeasure && activeSlot !== null && (
              <rect
                x={slotX(activeSlot) - 13}
                y={staffTop - 8}
                width={26}
                height={staffBottom - staffTop + 16}
                rx={5}
                className="tab-beat-cursor"
                pointerEvents="none"
              />
            )}
            <rect
              x={x0}
              y={6}
              width={measW}
              height={totalH - 12}
              rx={6}
              className="tab-measure-hit"
              onClick={() => onMeasureClick(sectionId, m.num)}
            />

            {/* Beat 1 & Beat 3 guide ticks */}
            {[0, 4].map((beatSlot) => (
              <line
                key={`b-${beatSlot}`}
                x1={slotX(beatSlot)}
                y1={staffTop - 2}
                x2={slotX(beatSlot)}
                y2={staffBottom + 2}
                stroke="var(--rule)"
                strokeDasharray="2 3"
                pointerEvents="none"
              />
            ))}

            {/* Left barline */}
            {m.bar === '|:' ? (
              <>
                <line
                  x1={x0}
                  y1={staffTop}
                  x2={x0}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={3.5}
                />
                <line
                  x1={x0 + 6}
                  y1={staffTop}
                  x2={x0 + 6}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={1.2}
                />
                <circle cx={x0 + 12} cy={staffTop + 1.5 * strGap} r={2.2} fill="var(--ink)" />
                <circle cx={x0 + 12} cy={staffTop + 3.5 * strGap} r={2.2} fill="var(--ink)" />
              </>
            ) : (
              <line
                x1={x0}
                y1={staffTop}
                x2={x0}
                y2={staffBottom}
                stroke="var(--ink)"
                strokeOpacity={0.55}
                strokeWidth={1.2}
              />
            )}

            {/* Right barline */}
            {m.bar === ':|' ? (
              <>
                <circle cx={xr - 12} cy={staffTop + 1.5 * strGap} r={2.2} fill="var(--ink)" />
                <circle cx={xr - 12} cy={staffTop + 3.5 * strGap} r={2.2} fill="var(--ink)" />
                <line
                  x1={xr - 6}
                  y1={staffTop}
                  x2={xr - 6}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={1.2}
                />
                <line
                  x1={xr}
                  y1={staffTop}
                  x2={xr}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={3.5}
                />
              </>
            ) : m.bar === '||' ? (
              <>
                <line
                  x1={xr - 4.5}
                  y1={staffTop}
                  x2={xr - 4.5}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={1.2}
                />
                <line
                  x1={xr}
                  y1={staffTop}
                  x2={xr}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={1.2}
                />
              </>
            ) : m.bar === '|]' ? (
              <>
                <line
                  x1={xr - 5.5}
                  y1={staffTop}
                  x2={xr - 5.5}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={1.2}
                />
                <line
                  x1={xr}
                  y1={staffTop}
                  x2={xr}
                  y2={staffBottom}
                  stroke="var(--ink)"
                  strokeWidth={3.8}
                />
              </>
            ) : idx === measures.length - 1 ? (
              <line
                x1={xr}
                y1={staffTop}
                x2={xr}
                y2={staffBottom}
                stroke="var(--ink)"
                strokeOpacity={0.55}
                strokeWidth={1.2}
              />
            ) : null}

            {/* Measure number */}
            <text
              x={x0 + 6}
              y={mNumY}
              fontSize={11}
              fontFamily="var(--font-mono)"
              fill="var(--muted)"
              pointerEvents="none"
            >
              m{m.num}
            </text>

            {/* Interactive chord symbols (hover -> guitar shape popover, click -> strum) */}
            {m.chords.map((c) => {
              const cx = slotX(c.slot) - 6;
              const pillW = Math.max(32, Math.round(c.label.length * 8.6 + 12));
              const voicing = resolveVoicing(c.label, m.num);

              return (
                <g
                  key={`c-${c.slot}-${c.label}`}
                  className="tab-chord-group"
                  onMouseEnter={(e) => {
                    if (!voicing) return;
                    onChordHover({
                      voicing,
                      anchorRect: e.currentTarget.getBoundingClientRect(),
                    });
                  }}
                  onMouseLeave={() => onChordHover(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (voicing) onChordClick(voicing);
                  }}
                >
                  <rect
                    x={cx - 5}
                    y={chordY - 15}
                    width={pillW}
                    height={21}
                    rx={5}
                    className="tab-chord-pill"
                  />
                  <text
                    x={cx}
                    y={chordY}
                    fontSize={14}
                    fontWeight={600}
                    fontFamily="var(--font-display)"
                    fill="var(--accent)"
                    pointerEvents="none"
                  >
                    {c.label}
                  </text>
                </g>
              );
            })}

            {/* Rhythmic stems & beams */}
            {m.events.map((ev) => {
              const ex = slotX(ev.slot);
              if (ev.dur === 'e') {
                return (
                  <line
                    key={`st-${ev.slot}`}
                    x1={ex}
                    y1={stemTop}
                    x2={ex}
                    y2={stemBot}
                    stroke="var(--muted)"
                    strokeWidth={1.35}
                    pointerEvents="none"
                  />
                );
              }
              if (ev.dur === 'q') {
                return (
                  <line
                    key={`st-${ev.slot}`}
                    x1={ex}
                    y1={stemTop}
                    x2={ex}
                    y2={stemBot}
                    stroke="var(--muted)"
                    strokeWidth={1.55}
                    pointerEvents="none"
                  />
                );
              }
              if (ev.dur === 'h') {
                return (
                  <g key={`st-${ev.slot}`} pointerEvents="none">
                    <line
                      x1={ex}
                      y1={stemTop + 7}
                      x2={ex}
                      y2={stemBot}
                      stroke="var(--muted)"
                      strokeWidth={1.55}
                    />
                    <circle
                      cx={ex}
                      cy={stemTop + 3.5}
                      r={3.4}
                      fill="none"
                      stroke="var(--muted)"
                      strokeWidth={1.45}
                    />
                  </g>
                );
              }
              return (
                <ellipse
                  key={`st-${ev.slot}`}
                  cx={ex}
                  cy={stemTop + 12}
                  rx={5.8}
                  ry={3.8}
                  fill="none"
                  stroke="var(--muted)"
                  strokeWidth={1.55}
                  pointerEvents="none"
                />
              );
            })}

            {beamGroups.map((grp, gIdx) =>
              grp.length >= 2 ? (
                <line
                  key={`bm-${gIdx}`}
                  x1={grp[0] - 0.7}
                  y1={beamY}
                  x2={grp[grp.length - 1] + 0.7}
                  y2={beamY}
                  stroke="var(--muted)"
                  strokeWidth={3}
                  pointerEvents="none"
                />
              ) : null,
            )}

            {/* Fret numbers with paper knockout + RH fingerings & escape rings */}
            {m.events.map((ev) => {
              const ex = slotX(ev.slot);
              const isSlotActive = isActiveMeasure && activeSlot === ev.slot;
              const hasFocusedNote = ev.notes.some((n) => matchesVoiceFocus(n.string, voiceFocus));

              return (
                <g key={`ev-${ev.slot}`} pointerEvents="none">
                  {ev.notes.map((n) => {
                    const ny = staffTop + (n.string - 1) * strGap;
                    const inFocus = matchesVoiceFocus(n.string, voiceFocus);
                    const isEscapeNote = Boolean(ev.escape) && n.fret === 0;
                    return (
                      <g key={`nt-${n.string}-${n.fret}`}>
                        <rect
                          x={ex - 8}
                          y={ny - 8}
                          width={16}
                          height={16}
                          rx={4}
                          fill={isSlotActive && inFocus ? 'var(--accent)' : 'var(--paper)'}
                          stroke={isEscapeNote ? 'var(--accent)' : undefined}
                          strokeWidth={isEscapeNote ? 1.15 : undefined}
                          strokeDasharray={isEscapeNote ? '2 2' : undefined}
                          strokeOpacity={isEscapeNote ? (inFocus ? 0.85 : 0.22) : undefined}
                        />
                        <text
                          x={ex}
                          y={ny + 4.5}
                          textAnchor="middle"
                          fontSize={12.5}
                          fontFamily="var(--font-mono)"
                          fontWeight={600}
                          fill={isSlotActive && inFocus ? 'var(--paper)' : 'var(--ink)'}
                          opacity={inFocus ? 1 : 0.22}
                        >
                          {n.fret}
                        </text>
                      </g>
                    );
                  })}
                  {ev.rh && (
                    <text
                      x={ex}
                      y={beamY + 14}
                      textAnchor="middle"
                      fontSize={10}
                      fontFamily="var(--font-mono)"
                      fontWeight={500}
                      fill="var(--muted)"
                      opacity={hasFocusedNote ? 1 : 0.22}
                    >
                      {ev.rh}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
