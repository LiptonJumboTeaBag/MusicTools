import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GUITAR_VOICES,
  loadSavedGuitarSoundConfig,
  NylonGuitarSynth,
  saveGuitarSoundConfig,
  type GuitarAudioStatus,
  type GuitarSoundConfig,
} from '../audio/guitarSynth';
import {
  attachEngravingWheelZoom,
  computeTabLayout,
  ZOOM_DEFAULT,
} from '../music/scoreZoom';
import { SCORES_CATALOG } from '../scores/catalog';
import { matchesVoiceFocus } from '../scores/practiceHelpers';
import type {
  ChordVoicing,
  DrillStage,
  GuitarScore,
  ScoreDrill,
  ScoreSection,
  TabMeasure,
  VoiceFocus,
} from '../scores/types';
import { ChordDiagramSvg, ChordPopover, type HoveredChordState } from './ChordDiagram';
import { GuitarSoundPanel } from './GuitarSoundPanel';
import { TabStaff } from './TabStaff';

type ViewMode = 'compact' | 'full' | 'drills';

interface ScoresPageProps {
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
}

interface PlaybackStep {
  sectionId: string;
  measureNum: number;
}

const DRILL_PROGRESS_KEY = 'musictools.scoreDrills.v1';

const DRILL_STAGE_META: Array<{ stage: DrillStage; shortLabel: string; label: string }> = [
  { stage: 1, shortLabel: '1 RH', label: 'RH Autopilot' },
  { stage: 2, shortLabel: '2 LH', label: 'LH Shapes' },
  { stage: 3, shortLabel: '3 Voices', label: 'Voice-Leading' },
  { stage: 4, shortLabel: '4 Skeleton', label: 'Skeletons' },
  { stage: 5, shortLabel: '5 Seams', label: 'Full Seams' },
];

function loadMasteredDrills(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(DRILL_PROGRESS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveMasteredDrills(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(DRILL_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function isScoreDrill(sec: ScoreSection): sec is ScoreDrill {
  return 'startBpm' in sec && 'targetBpm' in sec;
}

function getSectionMeasure(
  score: GuitarScore,
  section: ScoreSection | undefined,
  measureNum: number,
): TabMeasure | undefined {
  if (section && isScoreDrill(section) && section.customMeasures) {
    const custom = section.customMeasures.find((m) => m.num === measureNum);
    if (custom) return custom;
  }
  return score.measures.get(measureNum);
}

function getChordAtSlot(measure: TabMeasure | undefined, slot: number): string {
  if (!measure) return '—';
  let current = '';
  for (const c of measure.chords) {
    if (c.slot <= slot) current = c.label;
  }
  return current || '—';
}

export function ScoresPage({ zoom = ZOOM_DEFAULT, onZoomChange }: ScoresPageProps) {
  const [scoreId, setScoreId] = useState<string>(SCORES_CATALOG[0].id);
  const [viewMode, setViewMode] = useState<ViewMode>('compact');
  const [drillStage, setDrillStage] = useState<DrillStage | 'all'>(1);
  const [showChordGrid, setShowChordGrid] = useState<boolean>(false);
  const [showSoundPanel, setShowSoundPanel] = useState<boolean>(false);
  const [soundConfig, setSoundConfig] = useState<GuitarSoundConfig>(loadSavedGuitarSoundConfig);
  const [audioStatus, setAudioStatus] = useState<GuitarAudioStatus>({ loading: false, message: '' });
  const [highlightedChord, setHighlightedChord] = useState<string | null>(null);
  const [hoveredChord, setHoveredChord] = useState<HoveredChordState | null>(null);
  const [masteredDrills, setMasteredDrills] = useState<Record<string, boolean>>(loadMasteredDrills);
  const tabSectionsRef = useRef<HTMLElement | null>(null);
  const zoomRef = useRef(zoom);
  const [containerWidth, setContainerWidth] = useState<number>(910);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    const el = tabSectionsRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) setContainerWidth(next);
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? el.clientWidth);
      if (next > 0) setContainerWidth(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = tabSectionsRef.current;
    if (!el || !onZoomChange) return;
    return attachEngravingWheelZoom(
      el,
      () => zoomRef.current,
      (next) => {
        zoomRef.current = next;
        onZoomChange(next);
      },
    );
  }, [onZoomChange]);

  const tabLayout = useMemo(
    () => computeTabLayout(containerWidth, zoom),
    [containerWidth, zoom],
  );

  const score: GuitarScore = useMemo(
    () => SCORES_CATALOG.find((s) => s.id === scoreId) ?? SCORES_CATALOG[0],
    [scoreId],
  );

  const drills = useMemo(() => score.drills ?? [], [score]);

  const drillStepLabels = useMemo(() => {
    const map = new Map<string, string>();
    const counts = new Map<DrillStage, number>();
    for (const d of drills) {
      const next = (counts.get(d.stage) ?? 0) + 1;
      counts.set(d.stage, next);
      map.set(d.id, `${d.stage}.${next}`);
    }
    return map;
  }, [drills]);

  const sections = useMemo<ScoreSection[]>(() => {
    if (viewMode === 'drills') {
      return drillStage === 'all' ? drills : drills.filter((d) => d.stage === drillStage);
    }
    return viewMode === 'compact' ? score.compactSections : score.fullSections;
  }, [drillStage, drills, score, viewMode]);

  const playSequence = useMemo<PlaybackStep[]>(() => {
    const seq: PlaybackStep[] = [];
    for (const sec of sections) {
      const reps = sec.repeats ?? 1;
      for (let r = 0; r < reps; r++) {
        for (const measureNum of sec.measures) {
          seq.push({ sectionId: sec.id, measureNum });
        }
      }
    }
    return seq;
  }, [sections]);

  // Transport state
  const [bpm, setBpm] = useState<number>(score.bpm);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loopSection, setLoopSection] = useState<boolean>(false);
  const [speedRamp, setSpeedRamp] = useState<boolean>(false);
  const [countIn, setCountIn] = useState<boolean>(false);
  const [metronome, setMetronome] = useState<boolean>(false);
  const [voiceFocus, setVoiceFocus] = useState<VoiceFocus>('all');

  // Live visual playhead state
  const [activeSectionId, setActiveSectionId] = useState<string>(sections[0]?.id ?? 'intro');
  const [activeMeasureNum, setActiveMeasureNum] = useState<number>(sections[0]?.measures[0] ?? 2);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);

  const synthRef = useRef<NylonGuitarSynth | null>(null);
  const soundConfigRef = useRef<GuitarSoundConfig>(soundConfig);
  const timerRef = useRef<number | null>(null);
  const timeoutsRef = useRef<number[]>([]);
  const seqIdxRef = useRef<number>(0);
  const slotRef = useRef<number>(0);
  const nextSlotTimeRef = useRef<number>(0);
  const countInRemRef = useRef<number>(0);

  // Live refs for scheduler
  const bpmRef = useRef(bpm);
  const loopRef = useRef(loopSection);
  const speedRampRef = useRef(speedRamp);
  const metroRef = useRef(metronome);
  const voiceFocusRef = useRef(voiceFocus);
  const seqRef = useRef(playSequence);
  const sectionsRef = useRef(sections);
  const scoreRef = useRef(score);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);
  useEffect(() => {
    loopRef.current = loopSection;
  }, [loopSection]);
  useEffect(() => {
    speedRampRef.current = speedRamp;
  }, [speedRamp]);
  useEffect(() => {
    metroRef.current = metronome;
  }, [metronome]);
  useEffect(() => {
    voiceFocusRef.current = voiceFocus;
  }, [voiceFocus]);
  useEffect(() => {
    seqRef.current = playSequence;
  }, [playSequence]);
  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);
  useEffect(() => {
    soundConfigRef.current = soundConfig;
    saveGuitarSoundConfig(soundConfig);
    synthRef.current?.updateConfig(soundConfig);
  }, [soundConfig]);
  useEffect(() => {
    saveMasteredDrills(masteredDrills);
  }, [masteredDrills]);

  const getSynth = useCallback(() => {
    if (!synthRef.current) {
      synthRef.current = new NylonGuitarSynth(soundConfigRef.current, setAudioStatus);
    }
    return synthRef.current;
  }, []);

  const stopPlayback = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    for (const id of timeoutsRef.current) {
      window.clearTimeout(id);
    }
    timeoutsRef.current = [];
    synthRef.current?.stopAll();
    setIsPlaying(false);
    setActiveSlot(null);
    setCountInBeat(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      synthRef.current?.dispose();
      synthRef.current = null;
    };
  }, [stopPlayback]);

  // Dismiss hover popover on scroll so it never drifts away from its chord
  useEffect(() => {
    const clear = () => setHoveredChord(null);
    window.addEventListener('scroll', clear, { passive: true });
    return () => window.removeEventListener('scroll', clear);
  }, []);

  const startPlayback = useCallback(
    (startIndex: number) => {
      stopPlayback();
      const seq = seqRef.current;
      if (seq.length === 0) return;

      const synth = getSynth();
      const ctx = synth.ensureContext();
      const clampedIdx = Math.max(0, Math.min(startIndex, seq.length - 1));

      seqIdxRef.current = clampedIdx;
      slotRef.current = 0;
      countInRemRef.current = countIn ? 4 : 0;
      nextSlotTimeRef.current = ctx.currentTime + 0.05;
      setIsPlaying(true);

      const schedule = () => {
        const lookahead = 0.14;

        while (nextSlotTimeRef.current < ctx.currentTime + lookahead) {
          const eighthSec = 60 / bpmRef.current / 2;

          if (countInRemRef.current > 0) {
            const beat = 4 - countInRemRef.current;
            const target = seqRef.current[seqIdxRef.current];
            const t = nextSlotTimeRef.current;
            synth.click(t, beat === 0);
            const delayMs = Math.max(0, (t - ctx.currentTime) * 1000);
            const tid = window.setTimeout(() => {
              setActiveSectionId(target.sectionId);
              setActiveMeasureNum(target.measureNum);
              setCountInBeat(beat);
              setActiveSlot(null);
            }, delayMs);
            timeoutsRef.current.push(tid);
            countInRemRef.current -= 1;
            nextSlotTimeRef.current += eighthSec * 2;
            continue;
          }

          if (seqIdxRef.current >= seqRef.current.length) {
            const endDelay = Math.max(0, (nextSlotTimeRef.current - ctx.currentTime) * 1000);
            const tid = window.setTimeout(() => stopPlayback(), endDelay);
            timeoutsRef.current.push(tid);
            if (timerRef.current !== null) {
              window.clearInterval(timerRef.current);
              timerRef.current = null;
            }
            return;
          }

          const step = seqRef.current[seqIdxRef.current];
          const secObj =
            sectionsRef.current.find((s) => s.id === step.sectionId) ??
            scoreRef.current.drills?.find((d) => d.id === step.sectionId);
          const measure = getSectionMeasure(scoreRef.current, secObj, step.measureNum);
          const slot = slotRef.current;
          const t = nextSlotTimeRef.current;

          if (metroRef.current && slot % 2 === 0) {
            synth.click(t, slot === 0);
          }

          if (measure) {
            const ev = measure.events.find((e) => e.slot === slot);
            if (ev) {
              const durSec = Math.max(0.55, ev.slots * eighthSec * 1.45);
              const ordered = ev.notes
                .filter((n) => matchesVoiceFocus(n.string, voiceFocusRef.current))
                .sort((a, b) => b.string - a.string);
              ordered.forEach((n, i) => {
                const vel = n.string >= 5 ? 0.38 : 0.3;
                synth.pluck(n.midi, t + i * 0.008, durSec, vel);
              });
            }
          }

          const delayMs = Math.max(0, (t - ctx.currentTime) * 1000);
          const tid = window.setTimeout(() => {
            setCountInBeat(null);
            setActiveSectionId(step.sectionId);
            setActiveMeasureNum(step.measureNum);
            setActiveSlot(slot);

            if (slot === 0) {
              const el = document.querySelector(`[data-measure-key="${step.sectionId}:${step.measureNum}"]`);
              if (el) {
                const rect = el.getBoundingClientRect();
                if (rect.top < 72 || rect.bottom > window.innerHeight - 40) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
              }
            }
          }, delayMs);
          timeoutsRef.current.push(tid);

          slotRef.current += 1;
          if (slotRef.current >= 8) {
            slotRef.current = 0;
            const curSec = step.sectionId;
            seqIdxRef.current += 1;
            if (loopRef.current) {
              const nextStep = seqRef.current[seqIdxRef.current];
              if (!nextStep || nextStep.sectionId !== curSec) {
                const firstInSec = seqRef.current.findIndex((s) => s.sectionId === curSec);
                if (firstInSec >= 0) {
                  seqIdxRef.current = firstInSec;
                  if (speedRampRef.current) {
                    const secObj = sectionsRef.current.find((s) => s.id === curSec);
                    const cap =
                      secObj && isScoreDrill(secObj) ? secObj.targetBpm : scoreRef.current.bpm;
                    if (bpmRef.current < cap) {
                      const nextBpm = Math.min(cap, bpmRef.current + 4);
                      bpmRef.current = nextBpm;
                      const rampDelay = Math.max(
                        0,
                        (nextSlotTimeRef.current + eighthSec - ctx.currentTime) * 1000,
                      );
                      const rTid = window.setTimeout(() => setBpm(nextBpm), rampDelay);
                      timeoutsRef.current.push(rTid);
                    }
                  }
                }
              }
            }
          }

          nextSlotTimeRef.current += eighthSec;
        }
      };

      schedule();
      timerRef.current = window.setInterval(schedule, 25);
    },
    [countIn, getSynth, stopPlayback],
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
    } else {
      const idx = Math.max(
        0,
        playSequence.findIndex(
          (s) => s.sectionId === activeSectionId && s.measureNum === activeMeasureNum,
        ),
      );
      startPlayback(idx);
    }
  }, [activeMeasureNum, activeSectionId, isPlaying, playSequence, startPlayback, stopPlayback]);

  const handleMeasureClick = useCallback(
    (sectionId: string, measureNum: number) => {
      const idx = playSequence.findIndex(
        (s) => s.sectionId === sectionId && s.measureNum === measureNum,
      );
      if (idx >= 0) startPlayback(idx);
    },
    [playSequence, startPlayback],
  );

  const handleStartDrill = useCallback(
    (drill: ScoreDrill) => {
      bpmRef.current = drill.startBpm;
      setBpm(drill.startBpm);
      loopRef.current = true;
      setLoopSection(true);
      const idx = playSequence.findIndex(
        (s) => s.sectionId === drill.id && s.measureNum === drill.measures[0],
      );
      if (idx >= 0) startPlayback(idx);
    },
    [playSequence, startPlayback],
  );

  const handleViewModeChange = useCallback(
    (nextMode: ViewMode) => {
      stopPlayback();
      setViewMode(nextMode);
      if (nextMode === 'drills') {
        setDrillStage(1);
        loopRef.current = true;
        setLoopSection(true);
        const stageOneDrills = drills.filter((d) => d.stage === 1);
        const first = stageOneDrills[0] ?? drills[0];
        if (first) {
          setActiveSectionId(first.id);
          setActiveMeasureNum(first.measures[0]);
        }
        return;
      }
      const nextSections = nextMode === 'compact' ? score.compactSections : score.fullSections;
      if (nextSections[0]) {
        setActiveSectionId(nextSections[0].id);
        setActiveMeasureNum(nextSections[0].measures[0]);
      }
    },
    [drills, score.compactSections, score.fullSections, stopPlayback],
  );

  const handleDrillStageChange = useCallback(
    (nextStage: DrillStage | 'all') => {
      stopPlayback();
      setDrillStage(nextStage);
      const nextDrills = nextStage === 'all' ? drills : drills.filter((d) => d.stage === nextStage);
      if (nextDrills[0]) {
        setActiveSectionId(nextDrills[0].id);
        setActiveMeasureNum(nextDrills[0].measures[0]);
      }
    },
    [drills, stopPlayback],
  );

  const toggleDrillMastered = useCallback(
    (drillId: string) => {
      const key = `${score.id}:${drillId}`;
      setMasteredDrills((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    [score.id],
  );

  const handleChordStrum = useCallback(
    (voicing: ChordVoicing) => {
      getSynth().strumChord(voicing);
    },
    [getSynth],
  );

  // Spacebar toggles playback
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !['INPUT', 'BUTTON', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '')
      ) {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  const masteredCount = useMemo(
    () => drills.filter((d) => Boolean(masteredDrills[`${score.id}:${d.id}`])).length,
    [drills, masteredDrills, score.id],
  );

  const activeSection =
    sections.find((s) => s.id === activeSectionId) ?? drills.find((d) => d.id === activeSectionId);
  const activeMeasure = getSectionMeasure(score, activeSection, activeMeasureNum);
  const statusChord =
    countInBeat !== null
      ? 'In…'
      : getChordAtSlot(activeMeasure, activeSlot ?? 0);
  const activeBeat =
    countInBeat !== null ? countInBeat : isPlaying && activeSlot !== null ? Math.floor(activeSlot / 2) : null;
  const activeMeasureKey = isPlaying ? `${activeSectionId}:${activeMeasureNum}` : null;

  return (
    <>
      <header className="sheet-header">
        <div className="header-title-group">
          <span className="brand-eyebrow">MusicTools · Scores</span>
          <h1>{score.title}</h1>
          <p className="meta">
            {score.artist} · <b>Key of {score.key}</b> · {score.tuning} · ♩ = {score.bpm}
          </p>
        </div>

        <div className="header-actions no-print">
          {SCORES_CATALOG.length > 1 && (
            <select
              className="select-input"
              aria-label="Select score"
              value={scoreId}
              onChange={(e) => {
                stopPlayback();
                setScoreId(e.target.value);
              }}
            >
              {SCORES_CATALOG.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          <div className="segmented" role="group" aria-label="Score view">
            <button
              type="button"
              aria-pressed={viewMode === 'compact'}
              onClick={() => handleViewModeChange('compact')}
            >
              Compact
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'full'}
              onClick={() => handleViewModeChange('full')}
            >
              Full
            </button>
            {drills.length > 0 && (
              <button
                type="button"
                id="score-drills-toggle"
                aria-pressed={viewMode === 'drills'}
                onClick={() => handleViewModeChange('drills')}
              >
                Drills{masteredCount > 0 ? ` (${masteredCount}/${drills.length})` : ''}
              </button>
            )}
          </div>

          <button
            type="button"
            id="guitar-sound-toggle"
            className="toggle-chip"
            aria-pressed={showSoundPanel}
            onClick={() => setShowSoundPanel((v) => !v)}
          >
            <span className="dot" />
            {GUITAR_VOICES[soundConfig.voice].label}
            {soundConfig.capo !== 0
              ? ` (${soundConfig.capo > 0 ? `+${soundConfig.capo}` : soundConfig.capo})`
              : ''}
          </button>

          <button
            type="button"
            className="toggle-chip"
            aria-pressed={showChordGrid}
            onClick={() => setShowChordGrid((v) => !v)}
          >
            <span className="dot" />
            Chords
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => window.print()}
          >
            Print / PDF
          </button>
        </div>
      </header>

      {/* Transport Bar */}
      <section className="panel no-print" aria-label="Score playback">
        <div className="panel-row">
          <button
            type="button"
            className="btn-play"
            aria-pressed={isPlaying}
            onClick={handleTogglePlay}
          >
            {isPlaying ? (
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <rect x="3" y="3" width="10" height="10" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 2.5v11l10-5.5z" />
              </svg>
            )}
            <span>{isPlaying ? 'Stop' : 'Play'}</span>
          </button>

          <div className="tempo-group">
            <span className="field-label">Tempo</span>
            <button
              type="button"
              className="btn-step"
              aria-label="Decrease tempo by 4 BPM"
              onClick={() => setBpm((v) => Math.max(36, v - 4))}
            >
              −4
            </button>
            <input
              type="range"
              className="slider"
              min={36}
              max={110}
              step={2}
              value={bpm}
              aria-label="Tempo in BPM"
              onChange={(e) => setBpm(Number(e.target.value))}
            />
            <button
              type="button"
              className="btn-step"
              aria-label="Increase tempo by 4 BPM"
              onClick={() => setBpm((v) => Math.min(110, v + 4))}
            >
              +4
            </button>
            <span className="mono-readout" style={{ minWidth: 64, textAlign: 'right' }}>
              {bpm} BPM
            </span>
          </div>

          <div className="status-pill" aria-live="polite">
            <span className="status-concert">m{activeMeasureNum}</span>
            <span className="status-chord">{statusChord}</span>
            <div className="beat-dots">
              {['1', '2', '3', '4'].map((lbl, idx) => (
                <span
                  key={lbl}
                  className={`beat-dot${
                    activeBeat === idx ? (countInBeat !== null ? ' countin' : ' active') : ''
                  }`}
                >
                  {lbl}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="panel-row panel-row--divider">
          <div className="controls-cluster">
            <button
              type="button"
              className="toggle-chip"
              aria-pressed={loopSection}
              onClick={() => {
                setLoopSection((prev) => {
                  const next = !prev;
                  if (!next) setSpeedRamp(false);
                  return next;
                });
              }}
            >
              <span className="dot" />
              Loop
            </button>

            <button
              type="button"
              className="toggle-chip"
              aria-pressed={speedRamp}
              onClick={() => {
                setSpeedRamp((prev) => {
                  const next = !prev;
                  if (next) setLoopSection(true);
                  return next;
                });
              }}
            >
              <span className="dot" />
              Ramp +4
            </button>

            <button
              type="button"
              className="toggle-chip"
              aria-pressed={countIn}
              onClick={() => setCountIn((v) => !v)}
            >
              <span className="dot" />
              Count-in
            </button>

            <button
              type="button"
              className="toggle-chip"
              aria-pressed={metronome}
              onClick={() => setMetronome((v) => !v)}
            >
              <span className="dot" />
              Metronome
            </button>

            <div className="segmented" role="group" aria-label="Voice focus">
              {(['all', 'bass', 'treble'] as const).map((focus) => (
                <button
                  key={focus}
                  id={`voice-focus-${focus}`}
                  type="button"
                  aria-pressed={voiceFocus === focus}
                  onClick={() => setVoiceFocus(focus)}
                >
                  {focus === 'all' ? 'All' : focus === 'bass' ? 'Bass' : 'Treble'}
                </button>
              ))}
            </div>
          </div>

          <div className="section-jump-strip">
            {sections.map((sec) => {
              const isMastered =
                viewMode === 'drills' && Boolean(masteredDrills[`${score.id}:${sec.id}`]);
              return (
                <button
                  key={sec.id}
                  type="button"
                  className={`section-jump-pill${activeSectionId === sec.id ? ' is-active' : ''}${
                    isMastered ? ' is-mastered' : ''
                  }`}
                  onClick={() => {
                    setActiveSectionId(sec.id);
                    setActiveMeasureNum(sec.measures[0]);
                    const el = document.getElementById(`score-sec-${sec.id}`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    if (isPlaying) handleMeasureClick(sec.id, sec.measures[0]);
                  }}
                >
                  {isMastered ? '✓ ' : ''}
                  {sec.title}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Drills Stage Stepper */}
      {viewMode === 'drills' && drills.length > 0 && (
        <nav className="stage-stepper no-print" aria-label="Drill stages">
          <div className="stage-stepper-pills" role="group" aria-label="Filter drills by stage">
            {DRILL_STAGE_META.map(({ stage, shortLabel }) => {
              const stageDrills = drills.filter((d) => d.stage === stage);
              if (stageDrills.length === 0) return null;
              const done = stageDrills.filter((d) =>
                Boolean(masteredDrills[`${score.id}:${d.id}`]),
              ).length;
              const allDone = done === stageDrills.length;
              return (
                <button
                  key={stage}
                  id={`drill-stage-${stage}`}
                  type="button"
                  className={`stage-pill${allDone ? ' is-mastered' : ''}`}
                  aria-pressed={drillStage === stage}
                  onClick={() => handleDrillStageChange(stage)}
                >
                  {shortLabel} ({done}/{stageDrills.length})
                </button>
              );
            })}
            <button
              id="drill-stage-all"
              type="button"
              className="stage-pill"
              aria-pressed={drillStage === 'all'}
              onClick={() => handleDrillStageChange('all')}
            >
              All
            </button>
          </div>
          {drillStage !== 'all' && (
            <span className="stage-stepper-label">
              {DRILL_STAGE_META.find((m) => m.stage === drillStage)?.label}
            </span>
          )}
        </nav>
      )}

      {/* Collapsible Guitar Sound Config */}
      {showSoundPanel && (
        <GuitarSoundPanel
          config={soundConfig}
          audioStatus={audioStatus}
          onChange={setSoundConfig}
          onAudition={() => {
            const firstChord = score.chords[0];
            if (firstChord) handleChordStrum(firstChord);
          }}
        />
      )}

      {/* Optional Chord Voicings Grid */}
      {showChordGrid && (
        <section aria-label="Chord voicings">
          <div className="chord-grid">
            {score.chords.map((voicing) => {
              const isSelected = highlightedChord === voicing.name;
              const isLive = isPlaying && countInBeat === null && statusChord === voicing.name;
              const fretStr = voicing.frets.map((f) => (f < 0 ? 'x' : String(f))).join('');
              return (
                <button
                  key={voicing.name}
                  type="button"
                  className={`chord-card${isSelected ? ' is-selected' : ''}${isLive ? ' is-playing' : ''}`}
                  onClick={() => {
                    handleChordStrum(voicing);
                    setHighlightedChord((prev) => (prev === voicing.name ? null : voicing.name));
                  }}
                >
                  <span className="chord-card-head">
                    <span className="chord-card-name">{voicing.name}</span>
                    <span className="chord-card-frets">{fretStr}</span>
                  </span>
                  <ChordDiagramSvg voicing={voicing} maxWidth={96} />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Engraved Tablature Sections / Drills */}
      <section
        ref={tabSectionsRef}
        className="tab-sections"
        aria-label={viewMode === 'drills' ? 'Song mastery drills' : 'Guitar tablature'}
      >
        {sections.map((sec) => {
          const drill = isScoreDrill(sec) ? sec : null;
          const isMastered = drill ? Boolean(masteredDrills[`${score.id}:${drill.id}`]) : false;

          const rows: TabMeasure[][] = [];
          for (let i = 0; i < sec.measures.length; i += tabLayout.barsPerRow) {
            const chunk = sec.measures
              .slice(i, i + tabLayout.barsPerRow)
              .map((num) => getSectionMeasure(score, sec, num))
              .filter((m): m is TabMeasure => Boolean(m));
            if (chunk.length > 0) rows.push(chunk);
          }

          return (
            <article
              key={sec.id}
              id={`score-sec-${sec.id}`}
              className={`tab-section${isMastered ? ' is-mastered' : ''}`}
            >
              <div className="tab-section-head">
                <div className="tab-section-title-row">
                  {drill && (
                    <span className="drill-step-num">
                      {drillStepLabels.get(drill.id) ?? `${drill.stage}.1`}
                    </span>
                  )}
                  <h2>{sec.title}</h2>
                  <span className="tab-section-badge">{sec.badge}</span>
                  {drill && <span className="drill-focus-tag">{drill.focus}</span>}
                </div>

                <div className="tab-section-actions no-print">
                  {drill ? (
                    <>
                      <span className="drill-tempo-range">
                        {drill.startBpm}→{drill.targetBpm} BPM
                      </span>
                      <button
                        type="button"
                        className="btn-step"
                        aria-label={`Loop ${drill.title} at ${drill.startBpm} BPM`}
                        onClick={() => handleStartDrill(drill)}
                      >
                        ▶ {drill.startBpm}
                      </button>
                      <button
                        type="button"
                        className="drill-check-btn"
                        aria-pressed={isMastered}
                        aria-label={`Mark ${drill.title} mastered`}
                        onClick={() => toggleDrillMastered(drill.id)}
                      >
                        ✓
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn-step"
                      aria-label={`Play ${sec.title}`}
                      onClick={() => handleMeasureClick(sec.id, sec.measures[0])}
                    >
                      ▶
                    </button>
                  )}
                </div>
              </div>

              <div className="tab-section-body">
                {drill?.chordShapes && drill.chordShapes.length > 0 && (
                  <div
                    className="drill-chord-strip"
                    role="group"
                    aria-label={`${drill.title} chord shapes`}
                  >
                    {drill.chordShapes.map((shape, sIdx) => {
                      const voicing = score.resolveChordVoicing(
                        shape.label,
                        shape.measureRef ?? drill.measures[0],
                      );
                      if (!voicing) return null;
                      const isActiveChord =
                        isPlaying &&
                        activeSectionId === drill.id &&
                        countInBeat === null &&
                        statusChord === shape.label;
                      return (
                        <div key={`${shape.label}-${sIdx}`} className="drill-chord-step">
                          {sIdx > 0 && (
                            <span className="drill-chord-arrow" aria-hidden="true">
                              →
                            </span>
                          )}
                          <button
                            type="button"
                            className={`drill-chord-mini${isActiveChord ? ' is-playing' : ''}`}
                            onClick={() => handleChordStrum(voicing)}
                            aria-label={`Strum ${shape.label}`}
                          >
                            <span className="drill-chord-mini-name">{shape.label}</span>
                            <ChordDiagramSvg
                              voicing={voicing}
                              maxWidth={74}
                              anchorStrings={shape.anchorStrings}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {rows.map((rowMeasures, idx) => (
                  <TabStaff
                    key={`${sec.id}-row-${idx}`}
                    sectionId={sec.id}
                    measures={rowMeasures}
                    viewBoxWidth={tabLayout.viewBoxWidth}
                    measureWidth={tabLayout.measureWidth}
                    activeMeasureKey={activeMeasureKey}
                    activeSlot={activeSlot}
                    highlightedChord={highlightedChord}
                    voiceFocus={voiceFocus}
                    resolveVoicing={score.resolveChordVoicing}
                    onMeasureClick={handleMeasureClick}
                    onChordHover={setHoveredChord}
                    onChordClick={handleChordStrum}
                  />
                ))}
              </div>
            </article>
          );
        })}
      </section>

      <ChordPopover hovered={hoveredChord} />
    </>
  );
}
