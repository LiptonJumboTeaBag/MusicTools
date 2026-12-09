import type { AudioStatusEvent } from '../audio/jazzEngine';

export type LoopMode = 'off' | 'all' | 'key';

interface TransportBarProps {
  isPlaying: boolean;
  isBusy: boolean;
  bpm: number;
  loopMode: LoopMode;
  saxMuted: boolean;
  showTuner: boolean;
  showMixer: boolean;
  statusChord: string;
  activeBeat: number | null;
  phase: 'countin' | 'call' | 'response' | 'play';
  beatLabels: string[];
  audioStatus: AudioStatusEvent;
  onTogglePlay: () => void;
  onChangeBpm: (bpm: number) => void;
  onCycleLoop: () => void;
  onTogglePlayAlong: () => void;
  onToggleTuner: () => void;
  onToggleMixer: () => void;
}

export function TransportBar({
  isPlaying,
  isBusy,
  bpm,
  loopMode,
  saxMuted,
  showTuner,
  showMixer,
  statusChord,
  activeBeat,
  phase,
  beatLabels,
  audioStatus,
  onTogglePlay,
  onChangeBpm,
  onCycleLoop,
  onTogglePlayAlong,
  onToggleTuner,
  onToggleMixer,
}: TransportBarProps) {
  const phaseLabel =
    phase === 'countin'
      ? 'In…'
      : phase === 'response'
        ? 'You'
        : null;

  const loopLabel =
    loopMode === 'key' ? 'Loop Key' : loopMode === 'all' ? 'Loop All' : 'Loop';

  return (
    <>
      {audioStatus.message && (
        <div
          id="audio-notice"
          className={`dock-notice${audioStatus.isError ? ' is-error' : ''}`}
          role="status"
          aria-live="polite"
        >
          {audioStatus.loading && <span className="spinner" aria-hidden="true" />}
          <span>{audioStatus.message}</span>
        </div>
      )}

      <div className="dock-bar" aria-label="Playback controls">
        <button
          type="button"
          id="play-btn"
          className="btn-play"
          aria-pressed={isPlaying}
          disabled={isBusy}
          title="Play / Stop (Spacebar)"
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

        <div className="tempo-cluster">
          <button
            type="button"
            id="tempo-down"
            className="btn-step"
            aria-label="Decrease tempo by 2 BPM"
            onClick={() => onChangeBpm(bpm - 2)}
          >
            −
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
            +
          </button>
          <span className="mono-readout" id="tempo-value" style={{ minWidth: 58, textAlign: 'right' }}>
            {bpm} BPM
          </span>
        </div>

        <div className="beat-strip" aria-live="polite">
          <span className="beat-chord" id="status-chord">
            {phaseLabel ?? statusChord}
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

        <div className="dock-actions">
          <button
            type="button"
            id="loop-cycle-btn"
            className="toggle-chip"
            aria-pressed={loopMode !== 'off'}
            title="Cycle Loop: Off → Loop All → Loop Key"
            onClick={onCycleLoop}
          >
            <span className="dot" />
            {loopLabel}
          </button>

          <button
            type="button"
            id="play-along-toggle"
            className="toggle-chip"
            aria-pressed={saxMuted}
            title="Mute Guide Sax (Play-Along)"
            onClick={onTogglePlayAlong}
          >
            <span className="dot" />
            No Sax
          </button>

          <button
            type="button"
            id="toggle-tuner-btn"
            className="toggle-chip is-green"
            aria-pressed={showTuner}
            title="Toggle Live Pitch & Intonation Graph"
            onClick={onToggleTuner}
          >
            <span className="dot" />
            Mic
          </button>

          <button
            type="button"
            id="mixer-toggle"
            className="toggle-chip"
            aria-pressed={showMixer}
            title="Band Mixer"
            onClick={onToggleMixer}
          >
            <span className="dot" />
            Mixer
          </button>
        </div>
      </div>
    </>
  );
}
