import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_MIXER,
  JazzAudioEngine,
  type AudioStatusEvent,
  type MixerState,
  type PlaybackVisualEvent,
} from './audio/jazzEngine';
import { startMicSession, type MicSession } from './audio/micInput';
import { DrillControls, type SpeedBuilderConfig } from './components/DrillControls';
import { IntonationTracker } from './components/IntonationTracker';
import { KeyGrid } from './components/KeyGrid';
import { MixerPanel } from './components/MixerPanel';
import { ScoreSheet } from './components/ScoreSheet';
import { ScoresPage } from './components/ScoresPage';
import { TransportBar, type LoopMode } from './components/TransportBar';
import { ZoomControl } from './components/ZoomControl';
import { generateAbcNotation } from './music/abcGenerator';
import {
  clampZoom,
  computeDrillsLayout,
  loadSavedZoom,
  saveZoom,
} from './music/scoreZoom';
import {
  DRILL_PATTERNS,
  generateDrillBars,
  getPatternById,
  KEY_ORDER_LABELS,
  type DrillBar,
  type DrillDirection,
  type DrillNote,
  type KeyOrder,
} from './music/drills';
import { buildMidiFile, buildMusicXml, triggerFileDownload } from './music/exporters';
import { INSTRUMENT_LIST, INSTRUMENTS, type InstrumentId } from './music/transposition';
import {
  getTargetPitchInfo,
  globalA4DetuneCents,
  type TuningConfig,
} from './music/tuning';

const KEY_ORDER_ENTRIES = Object.entries(KEY_ORDER_LABELS) as Array<[KeyOrder, string]>;

type AppPage = 'drills' | 'scores';

function readInitialPage(): AppPage {
  return window.location.hash === '#scores' ? 'scores' : 'drills';
}

export default function App() {
  const [page, setPage] = useState<AppPage>(readInitialPage);
  const [zoom, setZoom] = useState<number>(loadSavedZoom);
  // Core drill settings (inline in minimal 1-row top bar)
  const [patternId, setPatternId] = useState<string>('minor-1345');
  const [direction, setDirection] = useState<DrillDirection>('up');
  const [keyOrder, setKeyOrder] = useState<KeyOrder>('chromatic-up');
  const [randomSeed, setRandomSeed] = useState<number>(42);
  const [instrumentId, setInstrumentId] = useState<InstrumentId>('tenor');

  // Secondary options (tucked behind ⚙)
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const [bpm, setBpm] = useState<number>(60);
  const [swingRatio, setSwingRatio] = useState<number>(0.62);
  const [showChords, setShowChords] = useState<boolean>(true);
  const [showDegrees, setShowDegrees] = useState<boolean>(true);
  const [showNoteNames, setShowNoteNames] = useState<boolean>(false);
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

  // Dock drawers (closed by default so music is the hero; 1-click toggle from bottom dock)
  const [showTuner, setShowTuner] = useState<boolean>(false);
  const [showMixer, setShowMixer] = useState<boolean>(false);
  const [micSession, setMicSession] = useState<MicSession | null>(null);
  const [micStarting, setMicStarting] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);
  const micSessionRef = useRef<MicSession | null>(null);
  const micReqIdRef = useRef<number>(0);

  // Intonation & Tuning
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

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [loopMode, setLoopMode] = useState<LoopMode>('off');
  const [countIn, setCountIn] = useState<boolean>(true);
  const [callAndResponse, setCallAndResponse] = useState<boolean>(false);
  const [reverbOn, setReverbOn] = useState<boolean>(true);
  const [useSynthOnly, setUseSynthOnly] = useState<boolean>(false);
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

  const handleZoomChange = useCallback((nextZoom: number) => {
    const clamped = clampZoom(nextZoom);
    setZoom(clamped);
    saveZoom(clamped);
  }, []);

  const pattern = getPatternById(patternId);
  const instrument = INSTRUMENTS[instrumentId];
  const effectiveLoopMode: LoopMode = speedBuilder.enabled ? 'all' : loopMode;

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
  const drillsLayout = useMemo(() => computeDrillsLayout(920, zoom), [zoom]);

  const abc = useMemo(
    () =>
      generateAbcNotation(bars, {
        bpm,
        showChords,
        showDegrees,
        showNoteNames,
        barsPerLine: drillsLayout.barsPerLine,
      }),
    [bars, bpm, showChords, showDegrees, showNoteNames, drillsLayout.barsPerLine],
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
        loopAll: effectiveLoopMode === 'all',
        loopKey: effectiveLoopMode === 'key',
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
      loopAll: effectiveLoopMode === 'all',
      loopKey: effectiveLoopMode === 'key',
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
    effectiveLoopMode,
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
      void startPlayback(effectiveLoopMode === 'key' ? selectedBar : 0, countIn);
    }
  }, [isPlaying, stopPlayback, startPlayback, effectiveLoopMode, selectedBar, countIn]);

  useEffect(() => {
    if (page !== 'drills') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) {
        e.preventDefault();
        handleTogglePlay();
      }
      if (e.code === 'Escape') {
        setShowExportMenu(false);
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
        setWaitNoteIndex(bars[barIdx]?.notes[0]?.globalIndex ?? 0);
      } else {
        void startPlayback(barIdx, false);
      }
    },
    [startPlayback, waitMode, bars],
  );

  const handleSelectScoreNote = useCallback(
    (globalIdx: number) => {
      const n = allNotes[globalIdx];
      if (!n) return;
      setSelectedBar(n.barIndex);
      setWaitNoteIndex(globalIdx);
      if (!isPlaying) setActiveNoteIndex(globalIdx);
    },
    [allNotes, isPlaying],
  );

  const handleCycleLoop = useCallback(() => {
    setSpeedBuilder((sb) => (sb.enabled ? { ...sb, enabled: false } : sb));
    setLoopMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'key' : 'off'));
  }, []);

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
        if (effectiveLoopMode === 'key') {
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
    [allNotes.length, bars, effectiveLoopMode, selectedBar],
  );

  const handleHearTarget = useCallback((concertMidi: number, detuneCents: number) => {
    void engineRef.current?.previewNote(concertMidi, detuneCents);
  }, []);

  const handleChangeSpeedBuilder = useCallback((next: SpeedBuilderConfig) => {
    setSpeedBuilder(next);
    if (next.enabled) setLoopMode('all');
  }, []);

  const handleExportMidi = useCallback(
    (includeBacking: boolean) => {
      setShowExportMenu(false);
      const bytes = buildMidiFile(bars, {
        title: `${pattern.name} (${instrument.label})`,
        bpm,
        swingRatio,
        instrumentId,
        includeBacking,
      });
      const suffix = includeBacking ? 'band' : 'sax';
      triggerFileDownload(
        bytes.buffer as ArrayBuffer,
        'audio/midi',
        `${pattern.id}-${instrumentId}-${suffix}-${bpm}bpm.mid`,
      );
    },
    [bars, pattern.id, pattern.name, instrument.label, bpm, swingRatio, instrumentId],
  );

  const handleExportMusicXml = useCallback(() => {
    setShowExportMenu(false);
    const xml = buildMusicXml(bars, {
      title: `${pattern.name} (${instrument.label})`,
      bpm,
      instrumentId,
      includeDegrees: showDegrees,
    });
    triggerFileDownload(
      xml,
      'application/vnd.recordare.musicxml+xml',
      `${pattern.id}-${instrumentId}-${keyOrder}.musicxml`,
    );
  }, [bars, pattern.id, pattern.name, instrument.label, bpm, instrumentId, showDegrees, keyOrder]);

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

  const stopMic = useCallback(() => {
    micReqIdRef.current += 1;
    if (micSessionRef.current) {
      micSessionRef.current.stop();
      micSessionRef.current = null;
    }
    setMicSession(null);
    setMicStarting(false);
  }, []);

  const beginMic = useCallback(() => {
    stopMic();
    const reqId = ++micReqIdRef.current;
    setMicError(null);
    setMicStarting(true);

    // Called synchronously inside the click gesture so Safari/iOS unlocks AudioContext immediately
    startMicSession()
      .then((session) => {
        if (micReqIdRef.current !== reqId) {
          session.stop();
          return;
        }
        micSessionRef.current = session;
        setMicSession(session);
        setMicStarting(false);
      })
      .catch((err: unknown) => {
        if (micReqIdRef.current !== reqId) return;
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Mic permission blocked in browser settings.'
            : 'Mic unavailable — click Demo or check browser mic permissions.';
        setMicError(msg);
        setMicStarting(false);
      });
  }, [stopMic]);

  useEffect(() => {
    return () => {
      if (micSessionRef.current) {
        micSessionRef.current.stop();
        micSessionRef.current = null;
      }
    };
  }, []);

  const handleToggleTuner = useCallback(() => {
    if (showTuner) {
      stopMic();
      setShowTuner(false);
    } else {
      setShowTuner(true);
      beginMic();
    }
  }, [showTuner, stopMic, beginMic]);

  useEffect(() => {
    const onHashChange = () => {
      const next = readInitialPage();
      setPage(next);
      if (next !== 'drills') {
        engineRef.current?.stop(true);
        stopMic();
        setShowTuner(false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [stopMic]);

  const handleSwitchPage = useCallback(
    (next: AppPage) => {
      if (next !== 'drills') {
        engineRef.current?.stop(true);
        stopMic();
        setShowTuner(false);
      }
      setPage(next);
      const targetHash = next === 'scores' ? '#scores' : '#drills';
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    },
    [stopMic],
  );

  return (
    <>
      <main
        className={`studio-page${
          page === 'drills' && showTuner ? ' has-tuner-open' : ''
        }${page === 'scores' ? ' is-scores-page' : ''}`}
      >
        <nav className="app-nav no-print" aria-label="Primary navigation">
          <span className="app-nav-brand">MusicTools</span>
          <div className="app-nav-controls">
            <ZoomControl zoom={zoom} onChange={handleZoomChange} />
            <div className="segmented" role="tablist" aria-label="Workspace">
              <button
                type="button"
                id="nav-drills-tab"
                role="tab"
                aria-selected={page === 'drills'}
                aria-pressed={page === 'drills'}
                onClick={() => handleSwitchPage('drills')}
              >
                Drills
              </button>
              <button
                type="button"
                id="nav-scores-tab"
                role="tab"
                aria-selected={page === 'scores'}
                aria-pressed={page === 'scores'}
                onClick={() => handleSwitchPage('scores')}
              >
                Scores
              </button>
            </div>
          </div>
        </nav>

        {page === 'scores' ? (
          <ScoresPage zoom={zoom} onZoomChange={handleZoomChange} />
        ) : (
          <>
            {/* 1. Minimal Single-Row Header (Title IS the Pattern Picker) */}
            <header className="top-bar">
          <div className="top-bar-left">
            <div className="title-select-wrap">
              <h1 style={{ margin: 0, display: 'inline' }}>
                <select
                  id="pattern-select"
                  className="title-select"
                  aria-label="Drill pattern"
                  value={patternId}
                  onChange={(e) => {
                    setPatternId(e.target.value);
                    setSelectedBar(0);
                    setWaitNoteIndex(0);
                    setInTuneNoteIndices(new Set());
                    if (isPlaying) stopPlayback();
                  }}
                >
                  {DRILL_PATTERNS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.shortName}
                    </option>
                  ))}
                </select>
              </h1>
            </div>

            <div className="segmented no-print" role="group" aria-label="Pattern direction">
              {(
                [
                  ['up', '↑', 'Ascending'],
                  ['down', '↓', 'Descending'],
                  ['up-down', '↕', 'Up & Down'],
                ] as const
              ).map(([dir, glyph, label]) => (
                <button
                  key={dir}
                  type="button"
                  id={`dir-${dir}`}
                  title={label}
                  aria-label={label}
                  aria-pressed={direction === dir}
                  onClick={() => {
                    setDirection(dir);
                    setWaitNoteIndex(0);
                    setInTuneNoteIndices(new Set());
                    if (isPlaying) stopPlayback();
                  }}
                >
                  {glyph}
                </button>
              ))}
            </div>

            <select
              id="key-order-select"
              className="pill-select no-print"
              aria-label="Key cycle"
              value={keyOrder}
              onChange={(e) => {
                setKeyOrder(e.target.value as KeyOrder);
                setSelectedBar(0);
                setWaitNoteIndex(0);
                setInTuneNoteIndices(new Set());
                if (isPlaying) stopPlayback();
              }}
            >
              {KEY_ORDER_ENTRIES.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>

            {keyOrder === 'random' && (
              <button
                type="button"
                id="reshuffle-btn"
                className="icon-btn no-print"
                title="Shuffle keys"
                onClick={() => {
                  setRandomSeed((s) => s + 1);
                  setWaitNoteIndex(0);
                  if (isPlaying) stopPlayback();
                }}
              >
                ↻
              </button>
            )}

            <select
              id="instrument-select"
              className="pill-select no-print"
              aria-label="Horn transposition and guide sax"
              value={mixer.sax.muted ? `${instrumentId}:nosax` : instrumentId}
              onChange={(e) => {
                const raw = e.target.value;
                const isNoSax = raw.endsWith(':nosax');
                const nextInst = (isNoSax ? raw.replace(':nosax', '') : raw) as InstrumentId;
                setInstrumentId(nextInst);
                setMixer((m) => ({ ...m, sax: { ...m.sax, muted: isNoSax } }));
              }}
            >
              <optgroup label="With Guide Sax">
                {INSTRUMENT_LIST.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.shortLabel}
                  </option>
                ))}
              </optgroup>
              <optgroup label="No Sax (Backing Only)">
                {INSTRUMENT_LIST.map((inst) => (
                  <option key={`${inst.id}:nosax`} value={`${inst.id}:nosax`}>
                    No Sax · {inst.shortLabel}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="top-bar-right no-print">
            <button
              type="button"
              id="options-toggle-btn"
              className="icon-btn"
              aria-pressed={showOptions}
              title="Practice & score options"
              onClick={() => {
                setShowOptions((v) => !v);
                setShowExportMenu(false);
              }}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="2.3" />
                <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4" />
              </svg>
              Options
            </button>

            <button
              type="button"
              id="export-menu-btn"
              className="icon-btn"
              aria-expanded={showExportMenu}
              title="Export MIDI, MusicXML, or Print"
              onClick={() => setShowExportMenu((v) => !v)}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 2.5v8m0 0l-3-3m3 3l3-3M2.5 13h11" />
              </svg>
              Export
            </button>

            {showExportMenu && (
              <div className="popover-menu" role="menu">
                <button type="button" id="export-midi-band-btn" onClick={() => handleExportMidi(true)}>
                  MIDI — Full Band
                </button>
                <button type="button" id="export-midi-sax-btn" onClick={() => handleExportMidi(false)}>
                  MIDI — Sax Only
                </button>
                <button type="button" id="export-xml-btn" onClick={handleExportMusicXml}>
                  MusicXML 4.0
                </button>
                <button
                  type="button"
                  id="print-sheet-btn"
                  onClick={() => {
                    setShowExportMenu(false);
                    window.print();
                  }}
                >
                  Print / Save PDF
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Collapsible Secondary Options Tray (hidden by default) */}
        {showOptions && (
          <DrillControls
            swingRatio={swingRatio}
            countIn={countIn}
            callAndResponse={callAndResponse}
            reverbOn={reverbOn}
            useSynthOnly={useSynthOnly}
            showChords={showChords}
            showDegrees={showDegrees}
            showNoteNames={showNoteNames}
            speedBuilder={speedBuilder}
            onChangeSwing={setSwingRatio}
            onToggleCountIn={() => setCountIn((v) => !v)}
            onToggleCallAndResponse={() => setCallAndResponse((v) => !v)}
            onToggleReverb={() => setReverbOn((v) => !v)}
            onToggleSynthOnly={() => setUseSynthOnly((v) => !v)}
            onToggleChords={() => setShowChords((v) => !v)}
            onToggleDegrees={() => setShowDegrees((v) => !v)}
            onToggleNoteNames={() => setShowNoteNames((v) => !v)}
            onChangeSpeedBuilder={handleChangeSpeedBuilder}
          />
        )}

        {/* 2. HERO: Sheet Music Score Immediately Front & Center */}
        <ScoreSheet
          abc={abc}
          zoom={zoom}
          onZoomChange={handleZoomChange}
          activeNoteIndex={displayedNoteIndex}
          inTuneNoteIndices={waitMode ? inTuneNoteIndices : undefined}
          ariaLabel={`${pattern.name} notation in all 12 keys`}
          onSelectNote={handleSelectScoreNote}
        />

        {/* 3. Compact 6x2 Key Reference Strip Directly Under the Music */}
        <KeyGrid
          bars={bars}
          activeBarIndex={waitMode ? activeBar.barIndex : activeBarIndex}
          selectedBarIndex={selectedBar}
          loopKey={effectiveLoopMode === 'key'}
          showConcertChord={instrument.transpositionSemitones !== 0}
          onSelectBar={handleSelectBar}
        />
          </>
        )}
      </main>

      {/* 4. Sticky Bottom Practice Dock (Drills page only) */}
      {page === 'drills' && (
        <footer className="practice-dock no-print">
          <div className="dock-inner">
            {showTuner && targetNote && (
              <IntonationTracker
                activeBar={activeBar}
                targetNote={targetNote}
                instrumentId={instrumentId}
                tuning={tuning}
                isPlaying={isPlaying}
                waitMode={waitMode}
                micSession={micSession}
                micStarting={micStarting}
                micError={micError}
                onRetryMic={beginMic}
                onStopMic={stopMic}
                onChangeTuning={setTuning}
                onToggleWaitMode={handleToggleWaitMode}
                onHearTarget={handleHearTarget}
                onNoteInTuneHold={handleNoteInTuneHold}
                onSelectTargetNote={handleSelectScoreNote}
              />
            )}

            {showMixer && <MixerPanel mixer={mixer} onChangeMixer={setMixer} />}

            <TransportBar
              isPlaying={isPlaying}
              isBusy={isBusy}
              bpm={bpm}
              loopMode={effectiveLoopMode}
              showTuner={showTuner}
              showMixer={showMixer}
              statusChord={activeBar.writtenChordLabel}
              activeBeat={activeBeat}
              phase={phase}
              beatLabels={beatLabels}
              audioStatus={audioStatus}
              onTogglePlay={handleTogglePlay}
              onChangeBpm={handleChangeBpm}
              onCycleLoop={handleCycleLoop}
              onToggleTuner={handleToggleTuner}
              onToggleMixer={() => setShowMixer((v) => !v)}
            />
          </div>
        </footer>
      )}
    </>
  );
}
