import type { AudioStatusEvent } from '../audio/jazzEngine';
import { INSTRUMENT_LIST, type InstrumentId } from '../music/transposition';

interface TransportBarProps {
  isPlaying: boolean;
  isBusy: boolean;
  bpm: number;
  instrumentId: InstrumentId;
  loopAll: boolean;
  loopKey: boolean;
  countIn: boolean;
  callAndResponse: boolean;
  reverbOn: boolean;
  useSynthOnly: boolean;
  showMixer: boolean;
  saxMuted: boolean;
  statusChord: string;
  statusConcertChord: string;
  showConcertChord: boolean;
  activeBeat: number | null;
  phase: 'countin' | 'call' | 'response' | 'play';
  beatLabels: string[];
  audioStatus: AudioStatusEvent;
  onTogglePlay: () => void;
  onChangeBpm: (bpm: number) => void;
  onChangeInstrument: (id: InstrumentId) => void;
  onToggleLoopAll: () => void;
  onToggleLoopKey: () => void;
  onToggleCountIn: () => void;
  onToggleCallAndResponse: () => void;
  onToggleReverb: () => void;
  onToggleSynthOnly: () => void;
  onToggleMixer: () => void;
  onTogglePlayAlong: () => void;
}

export function TransportBar({
  isPlaying,
  isBusy,
  bpm,
  instrumentId,
  loopAll,
  loopKey,
  countIn,
  callAndResponse,
  reverbOn,
  useSynthOnly,
  showMixer,
  saxMuted,
  statusChord,
  statusConcertChord,
  showConcertChord,
  activeBeat,
  phase,
  beatLabels,
  audioStatus,
  onTogglePlay,
  onChangeBpm,
  onChangeInstrument,
  onToggleLoopAll,
  onToggleLoopKey,
  onToggleCountIn,
  onToggleCallAndResponse,
  onToggleReverb,
  onToggleSynthOnly,
  onToggleMixer,
  onTogglePlayAlong,
}: TransportBarProps) {
  const phaseLabel =
    phase === 'countin'
      ? 'In…'
      : phase === 'response'
        ? 'Your Turn'
        : phase === 'call' && callAndResponse && isPlaying
          ? 'Listen'
          : null;

  return (
    <section className="panel no-print" aria-label="Playback controls">
      <div className="panel-row">
        <button
          type="button"
          id="play-btn"
          className="btn-play"
          aria-pressed={isPlaying}
          disabled={isBusy}
          title="Play or Stop (Spacebar)"
          onClick={onTogglePlay}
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
            id="tempo-down"
            className="btn-step"
            aria-label="Decrease tempo by 2 BPM"
            onClick={() => onChangeBpm(bpm - 2)}
          >
            −2
          </button>
          <input
            type="range"
            id="tempo-slider"
            className="slider"
            min={40}
            max={200}
            step={2}
            value={bpm}
            aria-label="Tempo in BPM"
            onChange={(e) => onChangeBpm(Number(e.target.value))}
          />
          <button
            type="button"
            id="tempo-up"
            className="btn-step"
            aria-label="Increase tempo by 2 BPM"
            onClick={() => onChangeBpm(bpm + 2)}
          >
            +2
          </button>
          <span className="mono-readout" id="tempo-value" style={{ minWidth: 66, textAlign: 'right' }}>
            {bpm} BPM
          </span>
        </div>

        <div className="status-pill" aria-live="polite">
          <span>
            <span className="status-chord" id="status-chord">
              {phaseLabel ?? statusChord}
            </span>
            {showConcertChord && !phaseLabel && (
              <span className="status-concert" title="Sounding concert chord">
                {' '}
                ({statusConcertChord})
              </span>
            )}
          </span>
          <div className="beat-dots" id="beat-dots">
            {beatLabels.map((lbl, idx) => (
              <span
                key={idx}
                className={`beat-dot${
                  activeBeat === idx ? (phase === 'countin' ? ' countin' : ' active') : ''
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
          <label className="inline-field">
            <span className="field-label">Horn</span>
            <select
              id="instrument-select"
              className="select-input"
              value={instrumentId}
              onChange={(e) => onChangeInstrument(e.target.value as InstrumentId)}
            >
              {INSTRUMENT_LIST.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            id="play-along-toggle"
            className="toggle-chip"
            aria-pressed={saxMuted}
            title="Mute Guide Sax so you play over the rhythm section"
            onClick={onTogglePlayAlong}
          >
            <span className="dot" />
            Play-Along (No Sax)
          </button>

          <button
            type="button"
            id="call-response-toggle"
            className="toggle-chip"
            aria-pressed={callAndResponse}
            title="1 bar Guide Sax + Backing, then 1 bar Backing only for you to repeat"
            onClick={onToggleCallAndResponse}
          >
            <span className="dot" />
            Call &amp; Response
          </button>

          <button
            type="button"
            id="loop-all-toggle"
            className="toggle-chip"
            aria-pressed={loopAll}
            onClick={onToggleLoopAll}
          >
            <span className="dot" />
            Loop All
          </button>

          <button
            type="button"
            id="loop-key-toggle"
            className="toggle-chip"
            aria-pressed={loopKey}
            onClick={onToggleLoopKey}
          >
            <span className="dot" />
            Loop Key
          </button>

          <button
            type="button"
            id="countin-toggle"
            className="toggle-chip"
            aria-pressed={countIn}
            onClick={onToggleCountIn}
          >
            <span className="dot" />
            Count-in
          </button>
        </div>

        <div className="controls-cluster">
          <button
            type="button"
            id="reverb-toggle"
            className="toggle-chip"
            aria-pressed={reverbOn}
            onClick={onToggleReverb}
          >
            <span className="dot" />
            Room Reverb
          </button>

          <button
            type="button"
            id="synth-toggle"
            className="toggle-chip"
            aria-pressed={useSynthOnly}
            title="Switch between MusyngKite studio SoundFonts and instant offline Web Audio synth"
            onClick={onToggleSynthOnly}
          >
            <span className="dot" />
            Instant Synth
          </button>

          <button
            type="button"
            id="mixer-toggle"
            className="toggle-chip"
            aria-pressed={showMixer}
            onClick={onToggleMixer}
          >
            <span className="dot" />
            Mixer
          </button>
        </div>
      </div>

      {audioStatus.message && (
        <div
          id="audio-notice"
          className={`audio-notice${audioStatus.isError ? ' is-error' : ''}`}
          role="status"
          aria-live="polite"
        >
          {audioStatus.loading && <span className="spinner" aria-hidden="true" />}
          <span>{audioStatus.message}</span>
        </div>
      )}
    </section>
  );
}
