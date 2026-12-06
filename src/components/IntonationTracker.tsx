import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detectPitchYin } from '../audio/pitchDetector';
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
  centsVsEt: number | null;
  hz: number | null;
}

interface LiveReadout {
  hz: number;
  writtenName: string;
  concertName: string;
  centsVsTarget: number;
  centsVsEt: number;
  inTune: boolean;
}

interface IntonationTrackerProps {
  activeBar: DrillBar;
  targetNote: DrillNote;
  instrumentId: InstrumentId;
  tuning: TuningConfig;
  waitMode: boolean;
  onChangeTuning: (next: TuningConfig) => void;
  onToggleWaitMode: () => void;
  onHearTarget: (concertMidi: number, detuneCents: number) => void;
  onNoteInTuneHold: (globalNoteIndex: number) => void;
  onSelectTargetNote?: (globalNoteIndex: number) => void;
}

const WINDOW_MS = 6000;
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
  waitMode,
  onChangeTuning,
  onToggleWaitMode,
  onHearTarget,
  onNoteInTuneHold,
  onSelectTargetNote,
}: IntonationTrackerProps) {
  const [micActive, setMicActive] = useState(false);
  const [demoActive, setDemoActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [readout, setReadout] = useState<LiveReadout | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const samplesRef = useRef<PitchSample[]>([]);
  const rafRef = useRef<number | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timeBufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);

  const holdStartRef = useRef<number | null>(null);
  const lastTriggeredNoteRef = useRef<number | null>(null);

  const targetInfo = useMemo(
    () => getTargetPitchInfo(targetNote.concertMidi, targetNote.semitoneFromRoot, tuning),
    [targetNote.concertMidi, targetNote.semitoneFromRoot, tuning],
  );

  // Keep latest target/tuning values in refs for the 60fps animation loop
  const latestRef = useRef({
    targetInfo,
    targetNote,
    tuning,
    instrumentId,
    waitMode,
    demoActive,
    micActive,
    onNoteInTuneHold,
  });

  useEffect(() => {
    latestRef.current = {
      targetInfo,
      targetNote,
      tuning,
      instrumentId,
      waitMode,
      demoActive,
      micActive,
      onNoteInTuneHold,
    };
  }, [targetInfo, targetNote, tuning, instrumentId, waitMode, demoActive, micActive, onNoteInTuneHold]);

  // Reset hold tracker whenever target note changes
  useEffect(() => {
    holdStartRef.current = null;
    lastTriggeredNoteRef.current = null;
  }, [targetNote.globalIndex]);

  const stopMic = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (micCtxRef.current) {
      void micCtxRef.current.close();
      micCtxRef.current = null;
    }
    analyserRef.current = null;
    timeBufferRef.current = null;
    setMicActive(false);
  }, []);

  const startMic = useCallback(async () => {
    setMicError(null);
    setDemoActive(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      source.connect(analyser);

      streamRef.current = stream;
      micCtxRef.current = ctx;
      analyserRef.current = analyser;
      timeBufferRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      setMicActive(true);
    } catch {
      setMicError('Microphone access denied or unavailable. Try "Demo Horn" to preview the pitch graph.');
      setMicActive(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      stopMic();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [stopMic]);

  // Draw & sample loop
  useEffect(() => {
    let lastUiUpdate = 0;

    const drawGraph = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssWidth = canvas.clientWidth || 720;
      const cssHeight = canvas.clientHeight || 176;
      const targetW = Math.round(cssWidth * dpr);
      const targetH = Math.round(cssHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const padLeft = 46;
      const padRight = 14;
      const padTop = 14;
      const padBottom = 18;
      const plotW = cssWidth - padLeft - padRight;
      const plotH = cssHeight - padTop - padBottom;

      const centsToY = (c: number) => {
        const clamped = Math.max(-MAX_CENTS_AXIS, Math.min(MAX_CENTS_AXIS, c));
        return padTop + ((MAX_CENTS_AXIS - clamped) / (2 * MAX_CENTS_AXIS)) * plotH;
      };

      const { targetInfo: tInfo, tuning: tCfg } = latestRef.current;
      const system = TUNING_SYSTEMS[tCfg.systemId];

      // Paper background
      ctx.fillStyle = '#fbfaf7';
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      // In-tune green tolerance band around 0¢
      const yTopBand = centsToY(tCfg.toleranceCents);
      const yBotBand = centsToY(-tCfg.toleranceCents);
      ctx.fillStyle = 'rgba(45, 106, 79, 0.11)';
      ctx.fillRect(padLeft, yTopBand, plotW, yBotBand - yTopBand);

      // Horizontal gridlines & labels
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const tick of [-40, -20, 0, 20, 40]) {
        const y = centsToY(tick);
        ctx.strokeStyle = tick === 0 ? '#2d6a4f' : '#e4e0d7';
        ctx.lineWidth = tick === 0 ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();

        ctx.fillStyle = tick === 0 ? '#2d6a4f' : '#7b8090';
        const label = tick === 0 ? '0¢' : `${tick > 0 ? '+' : '−'}${Math.abs(tick)}¢`;
        ctx.fillText(label, padLeft - 6, y);
      }

      // Dashed 12-TET equal-temperament reference line when non-standard tuning shifts target
      if (Math.abs(tInfo.pureOffsetFromEtCents) >= 0.4) {
        // Because graph 0¢ = active pure target, 12-TET sits at -pureOffsetFromEtCents
        const etLineCents = -tInfo.pureOffsetFromEtCents;
        if (Math.abs(etLineCents) <= MAX_CENTS_AXIS) {
          const yEt = centsToY(etLineCents);
          ctx.save();
          ctx.strokeStyle = '#3c5c8a';
          ctx.lineWidth = 1.25;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(padLeft, yEt);
          ctx.lineTo(padLeft + plotW, yEt);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = '#3c5c8a';
          ctx.textAlign = 'right';
          ctx.textBaseline = etLineCents > 0 ? 'bottom' : 'top';
          ctx.fillText(
            `12-TET (${formatSignedCents(etLineCents)})`,
            padLeft + plotW - 4,
            yEt + (etLineCents > 0 ? -3 : 3),
          );
        }
      }

      // Label active tuning target line
      ctx.fillStyle = '#2d6a4f';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `Target: ${system.shortName} (${tInfo.ratioLabel})`,
        padLeft + 6,
        centsToY(0) - 3,
      );

      // Pitch trace
      const samples = samplesRef.current;
      let lastPoint: { x: number; y: number; color: string } | null = null;

      for (let i = 1; i < samples.length; i++) {
        const prev = samples[i - 1];
        const cur = samples[i];
        if (prev.centsVsTarget === null || cur.centsVsTarget === null) continue;
        if (cur.timeMs - prev.timeMs > 220) continue;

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

        lastPoint = { x: x1, y: y1, color };
      }

      if (lastPoint) {
        ctx.fillStyle = lastPoint.color;
        ctx.beginPath();
        ctx.arc(lastPoint.x, lastPoint.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbfaf7';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (!latestRef.current.micActive && !latestRef.current.demoActive) {
        ctx.fillStyle = '#7b8090';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '400 12px "IBM Plex Sans", sans-serif';
        ctx.fillText(
          'Enable Microphone or Demo Horn to plot live intonation against the active tuning system',
          padLeft + plotW / 2,
          padTop + plotH / 2 + 24,
        );
      }

      ctx.restore();
    };

    const tick = (nowMs: number) => {
      const state = latestRef.current;
      let detectedHz: number | null = null;

      if (state.micActive && analyserRef.current && timeBufferRef.current && micCtxRef.current) {
        analyserRef.current.getFloatTimeDomainData(timeBufferRef.current);
        const res = detectPitchYin(timeBufferRef.current, micCtxRef.current.sampleRate, {
          minRms: 0.012,
          threshold: 0.16,
        });
        if (res && res.clarity > 0.78) {
          detectedHz = res.frequencyHz;
        }
      } else if (state.demoActive) {
        // Realistic demo sax pitch: slowly glides from 12-TET into the pure target with gentle 5Hz vibrato
        const tSec = nowMs / 1000;
        const vibrato = Math.sin(tSec * 2 * Math.PI * 5.0) * 3.8;
        const slowDrift = Math.sin(tSec * 0.65) * 6.5;
        const cents = vibrato + slowDrift;
        detectedHz = state.targetInfo.targetHz * Math.pow(2, cents / 1200);
      }

      if (detectedHz !== null) {
        const centsVsTarget = centsBetween(detectedHz, state.targetInfo.targetHz);
        const centsVsEt = centsBetween(detectedHz, state.targetInfo.etHz);
        const inTune = Math.abs(centsVsTarget) <= state.tuning.toleranceCents;

        samplesRef.current.push({
          timeMs: nowMs,
          centsVsTarget,
          centsVsEt,
          hz: detectedHz,
        });

        // Wait mode sustain detection
        if (state.waitMode && inTune) {
          if (holdStartRef.current === null) {
            holdStartRef.current = nowMs;
          }
          const elapsed = nowMs - holdStartRef.current;
          if (nowMs - lastUiUpdate > 50) {
            setHoldProgress(Math.min(1, elapsed / HOLD_MS_FOR_WAIT_MODE));
          }
          if (
            elapsed >= HOLD_MS_FOR_WAIT_MODE &&
            lastTriggeredNoteRef.current !== state.targetNote.globalIndex
          ) {
            lastTriggeredNoteRef.current = state.targetNote.globalIndex;
            state.onNoteInTuneHold(state.targetNote.globalIndex);
          }
        } else {
          holdStartRef.current = null;
          if (nowMs - lastUiUpdate > 50) setHoldProgress(0);
        }

        if (nowMs - lastUiUpdate > 60) {
          lastUiUpdate = nowMs;
          const nearestConcertMidi = Math.round(
            69 + 12 * Math.log2(detectedHz / state.tuning.a4Hz),
          );
          const nearestWrittenMidi = concertToWrittenMidi(nearestConcertMidi, state.instrumentId);
          setReadout({
            hz: detectedHz,
            concertName: spellMidi(nearestConcertMidi, true).nameWithOctave,
            writtenName: spellMidi(nearestWrittenMidi, true).nameWithOctave,
            centsVsTarget,
            centsVsEt,
            inTune,
          });
        }
      } else {
        samplesRef.current.push({
          timeMs: nowMs,
          centsVsTarget: null,
          centsVsEt: null,
          hz: null,
        });
        holdStartRef.current = null;
        if (nowMs - lastUiUpdate > 160) {
          lastUiUpdate = nowMs;
          setReadout(null);
          setHoldProgress(0);
        }
      }

      // Prune samples older than window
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

  const currentSystem = TUNING_SYSTEMS[tuning.systemId];
  const instrument = INSTRUMENTS[instrumentId];

  // Build unique scale degrees in the current bar for the clickable interval tuning strip
  const uniqueBarIntervals = useMemo(() => {
    const seen = new Set<number>();
    const list: Array<{
      globalIndex: number;
      degree: string;
      name: string;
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
        name: n.name,
        semi: mod,
        offset: intervalOffsetFromEtCents(tuning.systemId, n.semitoneFromRoot),
        ratio: info.ratioLabel,
      });
    }
    return list;
  }, [activeBar, tuning]);

  const deviationClass = !readout
    ? ''
    : Math.abs(readout.centsVsTarget) <= tuning.toleranceCents
      ? 'is-good'
      : Math.abs(readout.centsVsTarget) <= 22
        ? 'is-warn'
        : 'is-off';

  return (
    <section className="panel no-print" id="intonation-tracker" aria-label="Intonation tracker and pitch graph">
      <div className="tuner-header">
        <div>
          <h2>Intonation Tracker &amp; Pitch Graph</h2>
          <span className="tuner-stat-sub">{currentSystem.description}</span>
        </div>

        <div className="controls-cluster">
          <button
            type="button"
            id="mic-toggle-btn"
            className={`toggle-chip is-green`}
            aria-pressed={micActive}
            onClick={() => (micActive ? stopMic() : void startMic())}
          >
            <span className="dot" />
            {micActive ? 'Stop Mic' : 'Start Mic'}
          </button>

          <button
            type="button"
            id="demo-horn-toggle"
            className="toggle-chip"
            aria-pressed={demoActive}
            title="Simulate a live horn signal to preview the pitch graph and non-standard tuning reference"
            onClick={() => {
              if (!demoActive && micActive) stopMic();
              setDemoActive((v) => !v);
            }}
          >
            <span className="dot" />
            Demo Horn
          </button>

          <button
            type="button"
            id="hear-target-btn"
            className="btn-secondary"
            title="Play the exact target note in the selected tuning system"
            onClick={() => onHearTarget(targetNote.concertMidi, targetInfo.detuneFromA440Cents)}
          >
            Hear Target
          </button>

          <button
            type="button"
            id="wait-mode-toggle"
            className="toggle-chip is-green"
            aria-pressed={waitMode}
            title="Wait on each note until you sustain it in tune in the selected tuning system"
            onClick={onToggleWaitMode}
          >
            <span className="dot" />
            Wait Mode{waitMode && holdProgress > 0 ? ` (${Math.round(holdProgress * 100)}%)` : ''}
          </button>
        </div>
      </div>

      <div className="panel-row panel-row--divider">
        <div className="controls-cluster">
          <label className="inline-field">
            <span className="field-label">Tuning</span>
            <select
              id="tuning-system-select"
              className="select-input"
              value={tuning.systemId}
              onChange={(e) =>
                onChangeTuning({ ...tuning, systemId: e.target.value as TuningSystemId })
              }
            >
              {TUNING_SYSTEM_LIST.map((sys) => (
                <option key={sys.id} value={sys.id}>
                  {sys.name}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-field">
            <span className="field-label">A4</span>
            <select
              id="a4-reference-select"
              className="select-input"
              value={tuning.a4Hz}
              onChange={(e) => onChangeTuning({ ...tuning, a4Hz: Number(e.target.value) })}
            >
              {[415, 432, 438, 440, 442, 444].map((hz) => (
                <option key={hz} value={hz}>
                  {hz} Hz{hz === 440 ? ' (Std)' : hz === 442 ? ' (Jazz/Orch)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-field">
            <span className="field-label">Band</span>
            <select
              id="tolerance-select"
              className="select-input"
              value={tuning.toleranceCents}
              onChange={(e) =>
                onChangeTuning({ ...tuning, toleranceCents: Number(e.target.value) })
              }
            >
              <option value={5}>±5¢ (Strict)</option>
              <option value={10}>±10¢ (Standard)</option>
              <option value={15}>±15¢ (Relaxed)</option>
            </select>
          </label>
        </div>

        <button
          type="button"
          id="apply-tuning-playback-toggle"
          className="toggle-chip"
          aria-pressed={tuning.applyToPlayback}
          title="Tune the Guide Sax playback to the active Just/non-standard tuning system"
          onClick={() =>
            onChangeTuning({ ...tuning, applyToPlayback: !tuning.applyToPlayback })
          }
        >
          <span className="dot" />
          Tune Guide Sax to Scale
        </button>
      </div>

      {micError && (
        <div className="audio-notice is-error" role="alert">
          <span>{micError}</span>
        </div>
      )}

      <div className="tuner-readouts">
        <div className="tuner-stat">
          <span className="field-label">Target ({activeBar.writtenChordLabel} · deg {targetNote.degreeLabel})</span>
          <span className="tuner-stat-val" id="tuner-target-note">
            {targetNote.nameWithOctave}
            {instrument.transpositionSemitones !== 0 && (
              <> ({spellMidi(targetNote.concertMidi, true).nameWithOctave})</>
            )}
          </span>
          <span className="tuner-stat-sub">
            {targetInfo.targetHz.toFixed(1)} Hz · {targetInfo.ratioLabel} (
            {formatSignedCents(targetInfo.pureOffsetFromEtCents)} vs ET)
          </span>
        </div>

        <div className="tuner-stat">
          <span className="field-label">Detected Pitch</span>
          <span className="tuner-stat-val" id="tuner-detected-note">
            {readout
              ? instrument.transpositionSemitones !== 0
                ? `${readout.writtenName} (${readout.concertName})`
                : readout.concertName
              : '—'}
          </span>
          <span className="tuner-stat-sub">
            {readout ? `${readout.hz.toFixed(1)} Hz` : micActive || demoActive ? 'Listening…' : 'Idle'}
          </span>
        </div>

        <div className="tuner-stat">
          <span className="field-label">vs {currentSystem.shortName}</span>
          <span className={`tuner-stat-val ${deviationClass}`} id="tuner-cents-active">
            {readout ? formatSignedCents(readout.centsVsTarget) : '—'}
          </span>
          <span className="tuner-stat-sub">
            {readout
              ? readout.inTune
                ? 'In tune!'
                : readout.centsVsTarget > 0
                  ? 'Sharp — relax embouchure'
                  : 'Flat — firm up air/voicing'
              : `Goal: ±${tuning.toleranceCents}¢`}
          </span>
        </div>

        <div className="tuner-stat">
          <span className="field-label">vs 12-TET Equal</span>
          <span className="tuner-stat-val" id="tuner-cents-et">
            {readout ? formatSignedCents(readout.centsVsEt) : '—'}
          </span>
          <span className="tuner-stat-sub">
            ET target: {targetInfo.etHz.toFixed(1)} Hz
          </span>
        </div>
      </div>

      <div className="pitch-canvas-wrap">
        <canvas
          ref={canvasRef}
          id="pitch-graph-canvas"
          className="pitch-canvas"
          aria-label="Live scrolling pitch intonation graph"
        />
      </div>

      <div className="tuner-legend">
        <span className="legend-item">
          <span className="legend-swatch" style={{ background: '#2d6a4f' }} />
          Active tuning 0¢ (±{tuning.toleranceCents}¢ band)
        </span>
        {tuning.systemId !== 'equal' && (
          <span className="legend-item">
            <span
              className="legend-swatch"
              style={{ borderTop: '2px dashed #3c5c8a', background: 'transparent' }}
            />
            12-TET equal reference
          </span>
        )}
        <span className="controls-cluster" style={{ marginLeft: 'auto' }}>
          {uniqueBarIntervals.map((iv) => {
            const isSelected =
              ((targetNote.semitoneFromRoot % 12) + 12) % 12 === iv.semi;
            return (
              <button
                key={iv.semi}
                type="button"
                className="btn-step"
                style={
                  isSelected
                    ? {
                        borderColor: 'var(--tune-good)',
                        background: 'var(--tune-good-soft)',
                        color: 'var(--tune-good)',
                      }
                    : undefined
                }
                title={`Target ${iv.name} (${iv.degree}: ${iv.ratio}, ${formatSignedCents(iv.offset)} vs 12-TET)`}
                onClick={() => onSelectTargetNote?.(iv.globalIndex)}
              >
                {iv.degree} {iv.ratio} ({formatSignedCents(iv.offset)})
              </button>
            );
          })}
        </span>
      </div>
    </section>
  );
}
