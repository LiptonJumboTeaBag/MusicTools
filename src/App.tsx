import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_MIXER,
  JazzAudioEngine,
  type AudioStatusEvent,
  type MixerState,
  type PlaybackVisualEvent,
} from './audio/jazzEngine';
import { DrillControls, type SpeedBuilderConfig } from './components/DrillControls';
import { IntonationTracker } from './components/IntonationTracker';
import { KeyGrid } from './components/KeyGrid';
import { MixerPanel } from './components/MixerPanel';
import { ScoreSheet } from './components/ScoreSheet';
import { ScoresPage } from './components/ScoresPage';
import { TransportBar } from './components/TransportBar';
import { generateAbcNotation } from './music/abcGenerator';
import {
  generateDrillBars,
  getPatternById,
  KEY_ORDER_LABELS,
  type DrillBar,
  type DrillDirection,
  type DrillNote,
  type KeyOrder,
} from './music/drills';
import { buildMidiFile, buildMusicXml, triggerFileDownload } from './music/exporters';
import { INSTRUMENTS, type InstrumentId } from './music/transposition';
import {
  getTargetPitchInfo,
  globalA4DetuneCents,
  type TuningConfig,
} from './music/tuning';

type AppPage = 'drills' | 'scores';

function readInitialPage(): AppPage {
  return window.location.hash === '#scores' ? 'scores' : 'drills';
}

export default function App() {
  const [page, setPage] = useState<AppPage>(readInitialPage);

  // Drill generator configuration
  const [patternId, setPatternId] = useState<string>('minor-1345');
  const [direction, setDirection] = useState<DrillDirection>('up');
  const [keyOrder, setKeyOrder] = useState<KeyOrder>('chromatic-up');
  const [randomSeed, setRandomSeed] = useState<number>(42);
  const [instrumentId, setInstrumentId] = useState<InstrumentId>('tenor');
  const [bpm, setBpm] = useState<number>(60);
  const [swingRatio, setSwingRatio] = useState<number>(0.62);
  const [showChords, setShowChords] = useState<boolean>(true);
  const [showDegrees, setShowDegrees] = useState<boolean>(true);
  const [showNoteNames, setShowNoteNames] = useState<boolean>(false);

  // Speed builder (auto-tempo ramp)
  const [speedBuilder, setSpeedBuilder] = useState<SpeedBuilderConfig>({
    enabled: false,
    stepBpm: 4,
    targetBpm: 120,
    passCount: 1,
  });
  const speedBuilderRef = useRef(speedBuilder);
  useEffect(() => {
    speedBuilderRef.current = speedBuilder;
  }, [speedBuilder]);

  // Intonation & Tuning system
  const [showTuner, setShowTuner] = useState<boolean>(true);
  const [waitMode, setWaitMode] = useState<boolean>(false);
  const [waitNoteIndex, setWaitNoteIndex] = useState<number>(0);
  const [inTuneNoteIndices, setInTuneNoteIndices] = useState<Set<number>>(() => new Set());
  const [tuning, setTuning] = useState<TuningConfig>({
    systemId: 'just-5',
    a4Hz: 440,
    toleranceCents: 10,
    applyToPlayback: true,
  });
  const tuningRef = useRef(tuning);
  useEffect(() => {
    tuningRef.current = tuning;
  }, [tuning]);

  // Playback toggles
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [loopAll, setLoopAll] = useState<boolean>(false);
  const [loopKey, setLoopKey] = useState<boolean>(false);
  const [countIn, setCountIn] = useState<boolean>(true);
  const [callAndResponse, setCallAndResponse] = useState<boolean>(false);
  const [reverbOn, setReverbOn] = useState<boolean>(true);
  const [useSynthOnly, setUseSynthOnly] = useState<boolean>(false);
  const [showMixer, setShowMixer] = useState<boolean>(false);
  const [mixer, setMixer] = useState<MixerState>(() => structuredClone(DEFAULT_MIXER));

  // Visual sync state
  const [selectedBar, setSelectedBar] = useState<number>(0);
  const [activeBarIndex, setActiveBarIndex] = useState<number | null>(null);
  const [activeNoteIndex, setActiveNoteIndex] = useState<number | null>(null);
  const [activeBeat, setActiveBeat] = useState<number | null>(null);
  const [phase, setPhase] = useState<PlaybackVisualEvent['phase']>('play');
  const [audioStatus, setAudioStatus] = useState<AudioStatusEvent>({
    message: '',
    loading: false,
    isError: false,
  });

  const pattern = getPatternById(patternId);
  const instrument = INSTRUMENTS[instrumentId];

  const bars = useMemo(
    () =>
      generateDrillBars({
        patternId,
        direction,
        keyOrder,
        instrumentId,
        randomSeed,
      }),
    [patternId, direction, keyOrder, instrumentId, randomSeed],
  );

  const allNotes = useMemo(() => bars.flatMap((b) => b.notes), [bars]);

  const abc = useMemo(
    () =>
      generateAbcNotation(bars, {
        bpm,
        showChords,
        showDegrees,
        showNoteNames,
      }),
    [bars, bpm, showChords, showDegrees, showNoteNames],
  );

  const engineRef = useRef<JazzAudioEngine | null>(null);

  const getNoteDetuneCents = useCallback((_bar: DrillBar, note: DrillNote): number => {
    const t = tuningRef.current;
    if (!t.applyToPlayback) return globalA4DetuneCents(t.a4Hz);
    return getTargetPitchInfo(note.concertMidi, note.semitoneFromRoot, t).detuneFromA440Cents;
  }, []);

  const getGlobalDetuneCents = useCallback((): number => {
    return globalA4DetuneCents(tuningRef.current.a4Hz);
  }, []);

  const handleVisualEvent = useCallback((ev: PlaybackVisualEvent) => {
    if (ev.type === 'stop') {
      setIsPlaying(false);
      setActiveBarIndex(null);
      setActiveNoteIndex(null);
      setActiveBeat(null);
      setPhase('play');
      return;
    }
    if (ev.type === 'passComplete') {
      const sb = speedBuilderRef.current;
      if (sb.enabled) {
        setBpm((prev) => Math.min(sb.targetBpm, prev + sb.stepBpm));
        setSpeedBuilder((prev) => ({ ...prev, passCount: prev.passCount + 1 }));
      }
      return;
    }
    if (ev.type === 'countin') {
      setActiveBarIndex(null);
      setActiveNoteIndex(null);
      setActiveBeat(ev.beatNumber);
      setPhase('countin');
      return;
    }
    if (ev.type === 'note') {
      setActiveBarIndex(ev.barIndex);
      setActiveNoteIndex(ev.globalNoteIndex);
      setActiveBeat(ev.beatNumber);
      setPhase(ev.phase);
    }
  }, []);

  useEffect(() => {
    const engine = new JazzAudioEngine(
      {
        bpm,
        swingRatio,
        instrumentId,
        loopAll,
        loopKey,
        countIn,
        reverbOn,
        callAndResponse,
        useSynthOnly,
        getNoteDetuneCents,
        getGlobalDetuneCents,
      },
      handleVisualEvent,
      setAudioStatus,
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleVisualEvent, getNoteDetuneCents, getGlobalDetuneCents]);

  useEffect(() => {
    engineRef.current?.setBars(bars);
  }, [bars]);

  useEffect(() => {
    engineRef.current?.updateConfig({
      bpm,
      swingRatio,
      instrumentId,
      loopAll: loopAll || speedBuilder.enabled,
      loopKey,
      countIn,
      reverbOn,
      callAndResponse,
      useSynthOnly,
      getNoteDetuneCents,
      getGlobalDetuneCents,
    });
  }, [
    bpm,
    swingRatio,
    instrumentId,
    loopAll,
    speedBuilder.enabled,
    loopKey,
    countIn,
    reverbOn,
    callAndResponse,
    useSynthOnly,
    getNoteDetuneCents,
    getGlobalDetuneCents,
  ]);

  useEffect(() => {
    engineRef.current?.setSelectedBar(selectedBar);
  }, [selectedBar]);

  useEffect(() => {
    engineRef.current?.setMixer(mixer);
  }, [mixer]);

  const startPlayback = useCallback(async (startBar: number, withCountIn: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    setWaitMode(false);
    setIsBusy(true);
    setIsPlaying(true);
    try {
      await engine.start(startBar, withCountIn);
    } finally {
      setIsBusy(false);
    }
  }, []);

  const stopPlayback = useCallback(() => {
    engineRef.current?.stop(true);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
    } else {
      void startPlayback(loopKey ? selectedBar : 0, countIn);
    }
  }, [isPlaying, stopPlayback, startPlayback, loopKey, selectedBar, countIn]);

  useEffect(() => {
    const onHashChange = () => {
      const next = readInitialPage();
      setPage(next);
      if (next !== 'drills') {
        engineRef.current?.stop(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSwitchPage = useCallback((next: AppPage) => {
    if (next !== 'drills') {
      engineRef.current?.stop(true);
    }
    setPage(next);
    const targetHash = next === 'scores' ? '#scores' : '#drills';
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, []);

  useEffect(() => {
    if (page !== 'drills') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, page]);

  const handleChangeBpm = useCallback((next: number) => {
    setBpm(Math.max(40, Math.min(200, Math.round(next))));
  }, []);

  const handleSelectBar = useCallback(
    (barIdx: number) => {
      setSelectedBar(barIdx);
      engineRef.current?.setSelectedBar(barIdx);
      if (waitMode) {
        const firstNoteOfBar = bars[barIdx]?.notes[0]?.globalIndex ?? 0;
        setWaitNoteIndex(firstNoteOfBar);
      } else {
        void startPlayback(barIdx, false);
      }
    },
    [startPlayback, waitMode, bars],
  );

  const handleToggleWaitMode = useCallback(() => {
    setWaitMode((prev) => {
      const next = !prev;
      if (next) {
        engineRef.current?.stop(true);
        const startNote = bars[selectedBar]?.notes[0]?.globalIndex ?? 0;
        setWaitNoteIndex(startNote);
        setInTuneNoteIndices(new Set());
      }
      return next;
    });
  }, [bars, selectedBar]);

  const handleNoteInTuneHold = useCallback(
    (globalIdx: number) => {
      setInTuneNoteIndices((prev) => {
        const next = new Set(prev);
        next.add(globalIdx);
        return next;
      });
      setWaitNoteIndex((prev) => {
        const nextIdx = prev + 1;
        if (loopKey) {
          const bar = bars[selectedBar];
          if (bar) {
            const first = bar.notes[0].globalIndex;
            const last = bar.notes[bar.notes.length - 1].globalIndex;
            if (nextIdx > last) return first;
          }
        }
        return nextIdx < allNotes.length ? nextIdx : 0;
      });
    },
    [allNotes.length, bars, loopKey, selectedBar],
  );

  const handleHearTarget = useCallback((concertMidi: number, detuneCents: number) => {
    void engineRef.current?.previewNote(concertMidi, detuneCents);
  }, []);

  const handleChangeSpeedBuilder = useCallback((next: SpeedBuilderConfig) => {
    setSpeedBuilder(next);
    if (next.enabled) {
      setLoopAll(true);
      setLoopKey(false);
    }
  }, []);

  const displayedNoteIndex = waitMode ? waitNoteIndex : activeNoteIndex;
  const targetNote: DrillNote =
    allNotes[displayedNoteIndex ?? bars[selectedBar]?.notes[0]?.globalIndex ?? 0] ?? allNotes[0];
  const activeBar = bars[targetNote?.barIndex ?? activeBarIndex ?? selectedBar] ?? bars[0];

  const beatLabels = useMemo(() => {
    if (phase === 'countin') return ['1', '2', '3', '4'];
    if (activeBar.notes.length === 4) {
      return activeBar.notes.map((n) => n.degreeLabel);
    }
    return ['1', '2', '3', '4'];
  }, [activeBar, phase]);

  const handleExportMidi = useCallback(
    (includeBacking: boolean) => {
      const bytes = buildMidiFile(bars, {
        title: `${pattern.name} (${instrument.label})`,
        bpm,
        swingRatio,
        instrumentId,
        includeBacking,
      });
      const suffix = includeBacking ? 'band' : 'sax';
      const filename = `${pattern.id}-${instrumentId}-${suffix}-${bpm}bpm.mid`;
      triggerFileDownload(bytes.buffer as ArrayBuffer, 'audio/midi', filename);
    },
    [bars, pattern.id, pattern.name, instrument.label, bpm, swingRatio, instrumentId],
  );

  const handleExportMusicXml = useCallback(() => {
    const xml = buildMusicXml(bars, {
      title: `${pattern.name} (${instrument.label})`,
      bpm,
      instrumentId,
      includeDegrees: showDegrees,
    });
    const filename = `${pattern.id}-${instrumentId}-${keyOrder}.musicxml`;
    triggerFileDownload(xml, 'application/vnd.recordare.musicxml+xml', filename);
  }, [bars, pattern.id, pattern.name, instrument.label, bpm, instrumentId, showDegrees, keyOrder]);

  return (
    <main className="sheet">
      <nav className="app-nav no-print" aria-label="Primary navigation">
        <span className="app-nav-brand">MusicTools</span>
        <div className="segmented" role="tablist" aria-label="Workspace">
          <button
            type="button"
            role="tab"
            aria-selected={page === 'drills'}
            aria-pressed={page === 'drills'}
            onClick={() => handleSwitchPage('drills')}
          >
            Drills
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={page === 'scores'}
            aria-pressed={page === 'scores'}
            onClick={() => handleSwitchPage('scores')}
          >
            Scores
          </button>
        </div>
      </nav>

      {page === 'scores' ? (
        <ScoresPage />
      ) : (
        <>
          <header className="sheet-header">
        <div className="header-title-group">
          <span className="brand-eyebrow">MusicTools · Practice Studio</span>
          <h1>{pattern.name} in all 12 keys</h1>
          <p className="meta">
            {pattern.subtitle} — <b>{KEY_ORDER_LABELS[keyOrder]}</b> · Written for{' '}
            <b>{instrument.label}</b>
            {instrument.transpositionSemitones !== 0 && (
              <> (backing transposed to matching concert key)</>
            )}
          </p>
        </div>

        <div className="header-actions no-print">
          <button
            type="button"
            id="toggle-tuner-btn"
            className="toggle-chip is-green"
            aria-pressed={showTuner}
            onClick={() => setShowTuner((v) => !v)}
          >
            <span className="dot" />
            Intonation Graph
          </button>

          <button
            type="button"
            id="export-midi-band-btn"
            className="btn-secondary"
            title="Download multi-track MIDI (Sax + Bass + Rhodes + Drums)"
            onClick={() => handleExportMidi(true)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 2.5v8m0 0l-3-3m3 3l3-3M2.5 13h11" />
            </svg>
            MIDI (Band)
          </button>

          <button
            type="button"
            id="export-midi-sax-btn"
            className="btn-secondary"
            title="Download lead saxophone MIDI track only"
            onClick={() => handleExportMidi(false)}
          >
            MIDI (Sax)
          </button>

          <button
            type="button"
            id="export-xml-btn"
            className="btn-secondary"
            title="Download MusicXML 4.0 score for MuseScore, Dorico, or Sibelius"
            onClick={handleExportMusicXml}
          >
            MusicXML
          </button>

          <button
            type="button"
            id="print-sheet-btn"
            className="btn-secondary"
            title="Print or save score-only PDF"
            onClick={() => window.print()}
          >
            Print / PDF
          </button>
        </div>
      </header>

      <DrillControls
        patternId={patternId}
        direction={direction}
        keyOrder={keyOrder}
        swingRatio={swingRatio}
        showChords={showChords}
        showDegrees={showDegrees}
        showNoteNames={showNoteNames}
        speedBuilder={speedBuilder}
        onChangePattern={(id) => {
          setPatternId(id);
          setSelectedBar(0);
          setWaitNoteIndex(0);
          setInTuneNoteIndices(new Set());
          if (isPlaying) stopPlayback();
        }}
        onChangeDirection={(dir) => {
          setDirection(dir);
          setWaitNoteIndex(0);
          setInTuneNoteIndices(new Set());
          if (isPlaying) stopPlayback();
        }}
        onChangeKeyOrder={(order) => {
          setKeyOrder(order);
          setSelectedBar(0);
          setWaitNoteIndex(0);
          setInTuneNoteIndices(new Set());
          if (isPlaying) stopPlayback();
        }}
        onReshuffle={() => {
          setRandomSeed((s) => s + 1);
          setWaitNoteIndex(0);
          if (isPlaying) stopPlayback();
        }}
        onChangeSwing={setSwingRatio}
        onToggleChords={() => setShowChords((v) => !v)}
        onToggleDegrees={() => setShowDegrees((v) => !v)}
        onToggleNoteNames={() => setShowNoteNames((v) => !v)}
        onChangeSpeedBuilder={handleChangeSpeedBuilder}
      />

      <TransportBar
        isPlaying={isPlaying}
        isBusy={isBusy}
        bpm={bpm}
        instrumentId={instrumentId}
        loopAll={loopAll || speedBuilder.enabled}
        loopKey={loopKey}
        countIn={countIn}
        callAndResponse={callAndResponse}
        reverbOn={reverbOn}
        useSynthOnly={useSynthOnly}
        showMixer={showMixer}
        saxMuted={mixer.sax.muted}
        statusChord={activeBar.writtenChordLabel}
        statusConcertChord={activeBar.concertChordLabel}
        showConcertChord={instrument.transpositionSemitones !== 0}
        activeBeat={activeBeat}
        phase={phase}
        beatLabels={beatLabels}
        audioStatus={audioStatus}
        onTogglePlay={handleTogglePlay}
        onChangeBpm={handleChangeBpm}
        onChangeInstrument={setInstrumentId}
        onToggleLoopAll={() => {
          setLoopAll((v) => {
            if (!v) setLoopKey(false);
            else setSpeedBuilder((sb) => ({ ...sb, enabled: false }));
            return !v;
          });
        }}
        onToggleLoopKey={() => {
          setLoopKey((v) => {
            if (!v) {
              setLoopAll(false);
              setSpeedBuilder((sb) => ({ ...sb, enabled: false }));
            }
            return !v;
          });
        }}
        onToggleCountIn={() => setCountIn((v) => !v)}
        onToggleCallAndResponse={() => setCallAndResponse((v) => !v)}
        onToggleReverb={() => setReverbOn((v) => !v)}
        onToggleSynthOnly={() => setUseSynthOnly((v) => !v)}
        onToggleMixer={() => setShowMixer((v) => !v)}
        onTogglePlayAlong={() =>
          setMixer((m) => ({ ...m, sax: { ...m.sax, muted: !m.sax.muted } }))
        }
      />

      {showMixer && <MixerPanel mixer={mixer} onChangeMixer={setMixer} />}

      {showTuner && targetNote && (
        <IntonationTracker
          activeBar={activeBar}
          targetNote={targetNote}
          instrumentId={instrumentId}
          tuning={tuning}
          waitMode={waitMode}
          onChangeTuning={setTuning}
          onToggleWaitMode={handleToggleWaitMode}
          onHearTarget={handleHearTarget}
          onNoteInTuneHold={handleNoteInTuneHold}
          onSelectTargetNote={(idx) => {
            setWaitNoteIndex(idx);
            if (!isPlaying) setActiveNoteIndex(idx);
          }}
        />
      )}

      <ScoreSheet
        abc={abc}
        activeNoteIndex={displayedNoteIndex}
        inTuneNoteIndices={waitMode ? inTuneNoteIndices : undefined}
        ariaLabel={`${pattern.name} notation in all 12 keys`}
      />

      <KeyGrid
        bars={bars}
        activeBarIndex={waitMode ? activeBar.barIndex : activeBarIndex}
        selectedBarIndex={selectedBar}
        loopKey={loopKey}
        showConcertChord={instrument.transpositionSemitones !== 0}
        onSelectBar={handleSelectBar}
      />

      <p className="tip">{pattern.practiceTip}</p>
        </>
      )}
    </main>
  );
}
