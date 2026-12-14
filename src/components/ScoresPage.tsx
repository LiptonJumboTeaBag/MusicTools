import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GUITAR_VOICES,
  loadSavedGuitarSoundConfig,
  NylonGuitarSynth,
  saveGuitarSoundConfig,
  type GuitarAudioStatus,
  type GuitarSoundConfig,
} from '../audio/guitarSynth';
import { SCORES_CATALOG } from '../scores/catalog';
import type { ChordVoicing, GuitarScore, TabMeasure } from '../scores/types';
import { ChordDiagramSvg, ChordPopover, type HoveredChordState } from './ChordDiagram';
import { GuitarSoundPanel } from './GuitarSoundPanel';
import { TabStaff } from './TabStaff';

type ViewMode = 'compact' | 'full';

interface PlaybackStep {
  sectionId: string;
  measureNum: number;
}

function getChordAtSlot(measure: TabMeasure | undefined, slot: number): string {
  if (!measure) return '—';
  let current = '';
  for (const c of measure.chords) {
    if (c.slot <= slot) current = c.label;
  }
  return current || '—';
}

export function ScoresPage() {
  const [scoreId, setScoreId] = useState<string>(SCORES_CATALOG[0].id);
  const [viewMode, setViewMode] = useState<ViewMode>('compact');
  const [showChordGrid, setShowChordGrid] = useState<boolean>(false);
  const [showSoundPanel, setShowSoundPanel] = useState<boolean>(false);
  const [soundConfig, setSoundConfig] = useState<GuitarSoundConfig>(loadSavedGuitarSoundConfig);
  const [audioStatus, setAudioStatus] = useState<GuitarAudioStatus>({ loading: false, message: '' });
  const [highlightedChord, setHighlightedChord] = useState<string | null>(null);
  const [hoveredChord, setHoveredChord] = useState<HoveredChordState | null>(null);

  const score: GuitarScore = useMemo(
    () => SCORES_CATALOG.find((s) => s.id === scoreId) ?? SCORES_CATALOG[0],
    [scoreId],
  );

  const sections = useMemo(
    () => (viewMode === 'compact' ? score.compactSections : score.fullSections),
    [score, viewMode],
  );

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
  const [countIn, setCountIn] = useState<boolean>(false);
  const [metronome, setMetronome] = useState<boolean>(false);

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
  const metroRef = useRef(metronome);
  const seqRef = useRef(playSequence);
  const scoreRef = useRef(score);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);
  useEffect(() => {
    loopRef.current = loopSection;
  }, [loopSection]);
  useEffect(() => {
    metroRef.current = metronome;
  }, [metronome]);
  useEffect(() => {
    seqRef.current = playSequence;
  }, [playSequence]);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);
  useEffect(() => {
    soundConfigRef.current = soundConfig;
    saveGuitarSoundConfig(soundConfig);
    synthRef.current?.updateConfig(soundConfig);
  }, [soundConfig]);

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
        const eighthSec = 60 / bpmRef.current / 2;

        while (nextSlotTimeRef.current < ctx.currentTime + lookahead) {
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
          const measure = scoreRef.current.measures.get(step.measureNum);
          const slot = slotRef.current;
          const t = nextSlotTimeRef.current;

          if (metroRef.current && slot % 2 === 0) {
            synth.click(t, slot === 0);
          }

          if (measure) {
            const ev = measure.events.find((e) => e.slot === slot);
            if (ev) {
              const durSec = Math.max(0.55, ev.slots * eighthSec * 1.45);
              const ordered = [...ev.notes].sort((a, b) => b.string - a.string);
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
                if (firstInSec >= 0) seqIdxRef.current = firstInSec;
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

  const activeMeasure = score.measures.get(activeMeasureNum);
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
              onClick={() => {
                stopPlayback();
                setViewMode('compact');
              }}
            >
              Compact
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'full'}
              onClick={() => {
                stopPlayback();
                setViewMode('full');
              }}
            >
              Full (85)
            </button>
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
              onClick={() => setLoopSection((v) => !v)}
            >
              <span className="dot" />
              Loop Section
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
          </div>

          <div className="section-jump-strip">
            {sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={`section-jump-pill${activeSectionId === sec.id ? ' is-active' : ''}`}
                onClick={() => {
                  setActiveSectionId(sec.id);
                  setActiveMeasureNum(sec.measures[0]);
                  const el = document.getElementById(`score-sec-${sec.id}`);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  if (isPlaying) handleMeasureClick(sec.id, sec.measures[0]);
                }}
              >
                {sec.title}
              </button>
            ))}
          </div>
        </div>
      </section>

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

      {/* Engraved Tablature Sections */}
      <section className="tab-sections" aria-label="Guitar tablature">
        {sections.map((sec) => {
          const pairs: TabMeasure[][] = [];
          for (let i = 0; i < sec.measures.length; i += 2) {
            const chunk = sec.measures
              .slice(i, i + 2)
              .map((num) => score.measures.get(num))
              .filter((m): m is TabMeasure => Boolean(m));
            if (chunk.length > 0) pairs.push(chunk);
          }

          return (
            <article key={sec.id} id={`score-sec-${sec.id}`} className="tab-section">
              <div className="tab-section-head">
                <div className="tab-section-title-row">
                  <h2>{sec.title}</h2>
                  <span className="tab-section-badge">{sec.badge}</span>
                </div>
                <button
                  type="button"
                  className="btn-step no-print"
                  aria-label={`Play ${sec.title}`}
                  onClick={() => handleMeasureClick(sec.id, sec.measures[0])}
                >
                  ▶
                </button>
              </div>

              <div className="tab-section-body">
                {pairs.map((pair, idx) => (
                  <TabStaff
                    key={`${sec.id}-row-${idx}`}
                    sectionId={sec.id}
                    measures={pair}
                    activeMeasureKey={activeMeasureKey}
                    activeSlot={activeSlot}
                    highlightedChord={highlightedChord}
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
