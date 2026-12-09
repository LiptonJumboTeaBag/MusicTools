import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { startMicSession, type MicSession } from '../audio/micInput';
import type { DrillBar, DrillNote } from '../music/drills';
import { spellMidi } from '../music/theory';
import { concertToWrittenMidi, INSTRUMENTS, type InstrumentId } from '../music/transposition';
import {
  centsBetween,
  getTargetPitchInfo,
  intervalOffsetFromEtCents,
  TUNING_SYSTEM_LIST,
  TUNING_SYSTEMS,
  type TuningConfig,
  type TuningSystemId,
} from '../music/tuning';

interface PitchSample {
  timeMs: number;
  centsVsTarget: number | null;
}

interface LiveReadout {
  hz: number;
  writtenName: string;
  concertName: string;
  centsVsTarget: number;
  centsVsEt: number;
  inTune: boolean;
  ratioLabel: string;
  pureOffset: number;
}

interface IntonationTrackerProps {
  activeBar: DrillBar;
  targetNote: DrillNote;
  instrumentId: InstrumentId;
  tuning: TuningConfig;
  isPlaying: boolean;
  waitMode: boolean;
  autoStartMic?: boolean;
  onChangeTuning: (next: TuningConfig) => void;
  onToggleWaitMode: () => void;
  onHearTarget: (concertMidi: number, detuneCents: number) => void;
  onNoteInTuneHold: (globalNoteIndex: number) => void;
  onSelectTargetNote?: (globalNoteIndex: number) => void;
}

const WINDOW_MS = 5500;
const MAX_CENTS_AXIS = 50;
const HOLD_MS_FOR_WAIT_MODE = 260;

function formatSignedCents(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  if (Math.abs(rounded) < 0.05) return '0.0¢';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(1)}¢`;
}

export function IntonationTracker({
  activeBar,
  targetNote,
  instrumentId,
  tuning,
  isPlaying,
  waitMode,
  onChangeTuning,
  onToggleWaitMode,
  onHearTarget,
  onNoteInTuneHold,
  onSelectTargetNote,
}: IntonationTrackerProps) {
  const [micActive, setMicActive] = useState(false);
  const [micLabel, setMicLabel] = useState<string>('');
  const [demoActive, setDemoActive] = useState(false);
  const [lockToTarget, setLockToTarget] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [readout, setReadout] = useState<LiveReadout | null>(null);
  const [rmsPct, setRmsPct] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const samplesRef = useRef<PitchSample[]>([]);
  const rafRef = useRef<number | null>(null);
  const micRef = useRef<MicSession | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const lastTriggeredNoteRef = useRef<number | null>(null);
  const activePureOffsetRef = useRef<number>(0);
  const activeRatioRef = useRef<string>('1:1');

  const targetInfo = useMemo(
    () => getTargetPitchInfo(targetNote.concertMidi, targetNote.semitoneFromRoot, tuning),
    [targetNote.concertMidi, targetNote.semitoneFromRoot, tuning],
  );

  // Lock to target automatically during Playback or Wait Mode; Auto-track nearest note when idle
  const effectiveLock = lockToTarget || isPlaying || waitMode;

  const latestRef = useRef({
    activeBar,
    targetInfo,
    targetNote,
    tuning,
    instrumentId,
    waitMode,
    effectiveLock,
    demoActive,
    micActive,
    onNoteInTuneHold,
  });

  useEffect(() => {
    latestRef.current = {
      activeBar,
      targetInfo,
      targetNote,
      tuning,
      instrumentId,
      waitMode,
      effectiveLock,
      demoActive,
      micActive,
      onNoteInTuneHold,
    };
  }, [
    activeBar,
    targetInfo,
    targetNote,
    tuning,
    instrumentId,
    waitMode,
    effectiveLock,
    demoActive,
    micActive,
    onNoteInTuneHold,
  ]);

  useEffect(() => {
    holdStartRef.current = null;
    lastTriggeredNoteRef.current = null;
  }, [targetNote.globalIndex]);

  const stopMic = useCallback(() => {
    if (micRef.current) {
      micRef.current.stop();
      micRef.current = null;
    }
    setMicActive(false);
    setMicLabel('');
    setRmsPct(0);
  }, []);

  const startMic = useCallback(async () => {
    setMicError(null);
    setDemoActive(false);
    try {
      const session = await startMicSession();
      micRef.current = session;
      setMicLabel(session.deviceLabel);
      setMicActive(true);
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Mic permission blocked in browser settings.'
          : 'Mic unavailable — try Demo or check browser mic permissions.';
      setMicError(msg);
      setMicActive(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (micRef.current) {
        micRef.current.stop();
        micRef.current = null;
      }
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    let lastUiUpdate = 0;

    const drawGraph = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssWidth = canvas.clientWidth || 640;
      const cssHeight = canvas.clientHeight || 118;
      const targetW = Math.round(cssWidth * dpr);
      const targetH = Math.round(cssHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const padLeft = 38;
      const padRight = 10;
      const padTop = 10;
      const padBottom = 12;
      const plotW = cssWidth - padLeft - padRight;
      const plotH = cssHeight - padTop - padBottom;

      const centsToY = (c: number) => {
        const clamped = Math.max(-MAX_CENTS_AXIS, Math.min(MAX_CENTS_AXIS, c));
        return padTop + ((MAX_CENTS_AXIS - clamped) / (2 * MAX_CENTS_AXIS)) * plotH;
      };

      const { tuning: tCfg } = latestRef.current;
      const system = TUNING_SYSTEMS[tCfg.systemId];
      const pureOffset = activePureOffsetRef.current;
      const ratioLabel = activeRatioRef.current;

      ctx.fillStyle = '#fbfaf7';
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      // Green in-tune tolerance corridor
      const yTopBand = centsToY(tCfg.toleranceCents);
      const yBotBand = centsToY(-tCfg.toleranceCents);
      ctx.fillStyle = 'rgba(45, 106, 79, 0.12)';
      ctx.fillRect(padLeft, yTopBand, plotW, yBotBand - yTopBand);

      // Grid lines
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const tick of [-40, -20, 0, 20, 40]) {
        const y = centsToY(tick);
        ctx.strokeStyle = tick === 0 ? '#2d6a4f' : '#e6e1d7';
        ctx.lineWidth = tick === 0 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();

        if (tick === 0 || Math.abs(tick) === 40) {
          ctx.fillStyle = tick === 0 ? '#2d6a4f' : '#7b8090';
          const label = tick === 0 ? '0¢' : `${tick > 0 ? '+' : '−'}${Math.abs(tick)}`;
          ctx.fillText(label, padLeft - 5, y);
        }
      }

      // Dashed 12-TET reference line when active tuning differs from equal temperament
      if (Math.abs(pureOffset) >= 0.4 && Math.abs(pureOffset) <= MAX_CENTS_AXIS) {
        const etCents = -pureOffset;
        const yEt = centsToY(etCents);
        ctx.save();
        ctx.strokeStyle = '#3c5c8a';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(padLeft, yEt);
        ctx.lineTo(padLeft + plotW, yEt);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#3c5c8a';
        ctx.textAlign = 'right';
        ctx.textBaseline = etCents > 0 ? 'bottom' : 'top';
        ctx.fillText(
          `12-TET ${formatSignedCents(etCents)}`,
          padLeft + plotW - 4,
          yEt + (etCents > 0 ? -2 : 2),
        );
      }

      // Active tuning label on 0¢ line
      ctx.fillStyle = '#2d6a4f';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${system.shortName} · ${ratioLabel}`, padLeft + 5, centsToY(0) - 2);

      // Pitch trajectory
      const samples = samplesRef.current;
      let lastPt: { x: number; y: number; color: string } | null = null;
      for (let i = 1; i < samples.length; i++) {
        const prev = samples[i - 1];
        const cur = samples[i];
        if (prev.centsVsTarget === null || cur.centsVsTarget === null) continue;
        if (cur.timeMs - prev.timeMs > 240) continue;

        const x0 = padLeft + ((prev.timeMs - (nowMs - WINDOW_MS)) / WINDOW_MS) * plotW;
        const x1 = padLeft + ((cur.timeMs - (nowMs - WINDOW_MS)) / WINDOW_MS) * plotW;
        if (x1 < padLeft) continue;

        const y0 = centsToY(prev.centsVsTarget);
        const y1 = centsToY(cur.centsVsTarget);
        const absC = Math.abs(cur.centsVsTarget);
        const color =
          absC <= tCfg.toleranceCents
            ? '#2d6a4f'
            : absC <= 22
              ? '#b0731a'
              : '#8a3b2e';

        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.max(padLeft, x0), y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        lastPt = { x: x1, y: y1, color };
      }

      if (lastPt) {
        ctx.fillStyle = lastPt.color;
        ctx.beginPath();
        ctx.arc(lastPt.x, lastPt.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbfaf7';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      ctx.restore();
    };

    const tick = (nowMs: number) => {
      const state = latestRef.current;
      let detectedHz: number | null = null;
      let rms = 0;

      if (state.micActive && micRef.current) {
        const polled = micRef.current.poll();
        rms = polled.rms;
        if (polled.pitch) {
          detectedHz = polled.pitch.frequencyHz;
        }
      } else if (state.demoActive) {
        const tSec = nowMs / 1000;
        const vibrato = Math.sin(tSec * 2 * Math.PI * 5.0) * 3.6;
        const drift = Math.sin(tSec * 0.65) * 6.0;
        detectedHz = state.targetInfo.targetHz * Math.pow(2, (vibrato + drift) / 1200);
        rms = 0.08 + Math.abs(Math.sin(tSec * 2)) * 0.04;
      }

      if (detectedHz !== null) {
        const nearestConcertMidi = Math.round(69 + 12 * Math.log2(detectedHz / state.tuning.a4Hz));
        const nearestWrittenMidi = concertToWrittenMidi(nearestConcertMidi, state.instrumentId);

        // In Auto mode (when idle), measure against the nearest played note's pure interval
        // relative to the active bar root so ANY played note tracks smoothly in the graph center.
        let refInfo = state.targetInfo;
        if (!state.effectiveLock) {
          const semiAboveBarRoot =
            (((nearestConcertMidi - state.activeBar.rootConcertMidi) % 12) + 12) % 12;
          refInfo = getTargetPitchInfo(nearestConcertMidi, semiAboveBarRoot, state.tuning);
        }

        activePureOffsetRef.current = refInfo.pureOffsetFromEtCents;
        activeRatioRef.current = refInfo.ratioLabel;

        const centsVsTarget = centsBetween(detectedHz, refInfo.targetHz);
        const centsVsEt = centsBetween(detectedHz, refInfo.etHz);
        const inTune = Math.abs(centsVsTarget) <= state.tuning.toleranceCents;

        samplesRef.current.push({ timeMs: nowMs, centsVsTarget });

        // Wait mode sustain check (always checked against the exact score target note)
        if (state.waitMode) {
          const targetCents = centsBetween(detectedHz, state.targetInfo.targetHz);
          if (Math.abs(targetCents) <= state.tuning.toleranceCents) {
            if (holdStartRef.current === null) holdStartRef.current = nowMs;
            if (
              nowMs - holdStartRef.current >= HOLD_MS_FOR_WAIT_MODE &&
              lastTriggeredNoteRef.current !== state.targetNote.globalIndex
            ) {
              lastTriggeredNoteRef.current = state.targetNote.globalIndex;
              state.onNoteInTuneHold(state.targetNote.globalIndex);
            }
          } else {
            holdStartRef.current = null;
          }
        }

        if (nowMs - lastUiUpdate > 65) {
          lastUiUpdate = nowMs;
          setRmsPct(Math.min(100, Math.round(Math.sqrt(rms) * 260)));
          setReadout({
            hz: detectedHz,
            concertName: spellMidi(nearestConcertMidi, true).nameWithOctave,
            writtenName: spellMidi(nearestWrittenMidi, true).nameWithOctave,
            centsVsTarget,
            centsVsEt,
            inTune,
            ratioLabel: refInfo.ratioLabel,
            pureOffset: refInfo.pureOffsetFromEtCents,
          });
        }
      } else {
        activePureOffsetRef.current = state.targetInfo.pureOffsetFromEtCents;
        activeRatioRef.current = state.targetInfo.ratioLabel;
        samplesRef.current.push({ timeMs: nowMs, centsVsTarget: null });
        holdStartRef.current = null;
        if (nowMs - lastUiUpdate > 90) {
          lastUiUpdate = nowMs;
          setRmsPct(Math.min(100, Math.round(Math.sqrt(rms) * 260)));
          if (rms < 0.003) {
            setReadout(null);
          }
        }
      }

      const cutoff = nowMs - WINDOW_MS - 300;
      while (samplesRef.current.length > 0 && samplesRef.current[0].timeMs < cutoff) {
        samplesRef.current.shift();
      }

      drawGraph(nowMs);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const instrument = INSTRUMENTS[instrumentId];

  const uniqueBarIntervals = useMemo(() => {
    const seen = new Set<number>();
    const list: Array<{
      globalIndex: number;
      degree: string;
      semi: number;
      offset: number;
      ratio: string;
    }> = [];
    for (const n of activeBar.notes) {
      const mod = ((n.semitoneFromRoot % 12) + 12) % 12;
      if (seen.has(mod)) continue;
      seen.add(mod);
      const info = getTargetPitchInfo(n.concertMidi, n.semitoneFromRoot, tuning);
      list.push({
        globalIndex: n.globalIndex,
        degree: n.degreeLabel,
        semi: mod,
        offset: intervalOffsetFromEtCents(tuning.systemId, n.semitoneFromRoot),
        ratio: info.ratioLabel,
      });
    }
    return list;
  }, [activeBar, tuning]);

  const deviationClass = !readout
    ? ''
    : readout.inTune
      ? 'is-good'
      : Math.abs(readout.centsVsTarget) <= 22
        ? 'is-warn'
        : 'is-off';

  return (
    <div className="dock-drawer" id="intonation-tracker" aria-label="Intonation pitch graph">
      {micError && (
        <div className="dock-notice is-error" role="alert">
          {micError}
        </div>
      )}

      <div className="tuner-strip">
        {/* Left: Mic + Live Level Meter + Compact Readout */}
        <div className="tuner-left">
          <div className="tuner-mic-row">
            <button
              type="button"
              id="mic-toggle-btn"
              className="toggle-chip is-green"
              aria-pressed={micActive}
              title={micLabel ? `Active: ${micLabel}` : 'Start live microphone pitch tracking'}
              onClick={() => (micActive ? stopMic() : void startMic())}
            >
              <span className="dot" />
              {micActive ? 'Mic On' : 'Start Mic'}
            </button>

            <button
              type="button"
              id="demo-horn-toggle"
              className="toggle-chip"
              aria-pressed={demoActive}
              title="Simulate horn pitch"
              onClick={() => {
                if (!demoActive && micActive) stopMic();
                setDemoActive((v) => !v);
              }}
            >
              Demo
            </button>

            <button
              type="button"
              id="hear-target-btn"
              className="btn-step"
              title="Play target pitch in selected tuning"
              onClick={() => onHearTarget(targetNote.concertMidi, targetInfo.detuneFromA440Cents)}
            >
              ♪
            </button>
          </div>

          {/* Live Mic Input Level Meter */}
          <div className="level-meter" title="Live microphone input level">
            <div className="level-meter-fill" style={{ width: `${rmsPct}%` }} />
          </div>

          <div className="tuner-live-readout">
            <span className="tuner-note-big" id="tuner-detected-note">
              {readout
                ? instrument.transpositionSemitones !== 0
                  ? readout.writtenName
                  : readout.concertName
                : targetNote.nameWithOctave}
            </span>
            <span className={`tuner-cents-big ${deviationClass}`} id="tuner-cents-active">
              {readout ? formatSignedCents(readout.centsVsTarget) : '—'}
            </span>
          </div>

          <div className="tuner-subline">
            <span id="tuner-target-note">
              {readout ? `${readout.hz.toFixed(1)} Hz` : `${targetInfo.targetHz.toFixed(1)} Hz`}
            </span>
            <span id="tuner-cents-et">
              {readout && tuning.systemId !== 'equal'
                ? `ET ${formatSignedCents(readout.centsVsEt)}`
                : `${targetInfo.ratioLabel}`}
            </span>
          </div>

          <div className="tuner-mini-controls">
            <button
              type="button"
              id="wait-mode-toggle"
              className="toggle-chip is-green"
              aria-pressed={waitMode}
              title="Hold each note in tune to advance"
              onClick={onToggleWaitMode}
            >
              <span className="dot" />
              Wait
            </button>

            <button
              type="button"
              id="lock-target-toggle"
              className="toggle-chip"
              aria-pressed={effectiveLock}
              title="Auto-track any note you play vs lock strictly to highlighted score note"
              onClick={() => setLockToTarget((v) => !v)}
            >
              {effectiveLock ? 'Lock' : 'Auto'}
            </button>
          </div>
        </div>

        {/* Right: Tuning Controls + Degree Pills + Scrolling Pitch Graph */}
        <div className="tuner-right">
          <div className="tuner-graph-bar">
            <div className="inline-field">
              <select
                id="tuning-system-select"
                className="pill-select"
                aria-label="Tuning system"
                value={tuning.systemId}
                onChange={(e) =>
                  onChangeTuning({ ...tuning, systemId: e.target.value as TuningSystemId })
                }
              >
                {TUNING_SYSTEM_LIST.map((sys) => (
                  <option key={sys.id} value={sys.id}>
                    {sys.shortName}
                  </option>
                ))}
              </select>

              <select
                id="a4-reference-select"
                className="pill-select"
                aria-label="A4 reference Hz"
                value={tuning.a4Hz}
                onChange={(e) => onChangeTuning({ ...tuning, a4Hz: Number(e.target.value) })}
              >
                {[415, 432, 440, 442, 444].map((hz) => (
                  <option key={hz} value={hz}>
                    A={hz}
                  </option>
                ))}
              </select>

              <select
                id="tolerance-select"
                className="pill-select"
                aria-label="In-tune tolerance"
                value={tuning.toleranceCents}
                onChange={(e) =>
                  onChangeTuning({ ...tuning, toleranceCents: Number(e.target.value) })
                }
              >
                <option value={5}>±5¢</option>
                <option value={10}>±10¢</option>
                <option value={15}>±15¢</option>
              </select>

              <button
                type="button"
                id="apply-tuning-playback-toggle"
                className="toggle-chip"
                aria-pressed={tuning.applyToPlayback}
                title="Apply pure/non-standard tuning to Guide Sax playback too"
                onClick={() =>
                  onChangeTuning({ ...tuning, applyToPlayback: !tuning.applyToPlayback })
                }
              >
                <span className="dot" />
                Tune Sax
              </button>
            </div>

            <div className="degree-pills" aria-label="Target scale degree">
              {uniqueBarIntervals.map((iv) => {
                const isSelected =
                  ((targetNote.semitoneFromRoot % 12) + 12) % 12 === iv.semi;
                return (
                  <button
                    key={iv.semi}
                    type="button"
                    className={`degree-pill${isSelected ? ' is-active' : ''}`}
                    title={`${iv.degree}: ${iv.ratio} (${formatSignedCents(iv.offset)} vs 12-TET)`}
                    onClick={() => {
                      setLockToTarget(true);
                      onSelectTargetNote?.(iv.globalIndex);
                    }}
                  >
                    {iv.degree} {iv.offset !== 0 ? formatSignedCents(iv.offset) : iv.ratio}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="tuner-canvas-box">
            <canvas
              ref={canvasRef}
              id="pitch-graph-canvas"
              className="pitch-canvas"
              aria-label="Live scrolling pitch intonation graph"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
