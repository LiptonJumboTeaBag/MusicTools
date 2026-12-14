import {
  DEFAULT_GUITAR_SOUND_CONFIG,
  GUITAR_VOICE_LIST,
  type GuitarAudioStatus,
  type GuitarEngineMode,
  type GuitarSoundConfig,
  type GuitarVoiceId,
} from '../audio/guitarSynth';

interface GuitarSoundPanelProps {
  config: GuitarSoundConfig;
  audioStatus: GuitarAudioStatus;
  onChange: (next: GuitarSoundConfig) => void;
  onAudition: () => void;
}

const CAPO_OPTIONS = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7];

function formatCapoLabel(semi: number): string {
  if (semi === 0) return 'Capo 0';
  return semi > 0 ? `Capo +${semi}` : `Tune ${semi}`;
}

export function GuitarSoundPanel({
  config,
  audioStatus,
  onChange,
  onAudition,
}: GuitarSoundPanelProps) {
  const update = (patch: Partial<GuitarSoundConfig>) => {
    onChange({ ...config, ...patch });
  };

  return (
    <section
      className="panel no-print"
      id="guitar-sound-panel"
      aria-label="Guitar sound settings"
    >
      <div className="panel-row" style={{ justifyContent: 'space-between' }}>
        <div className="controls-cluster">
          <div className="segmented" role="group" aria-label="Guitar voice">
            {GUITAR_VOICE_LIST.map((v) => (
              <button
                key={v.id}
                type="button"
                id={`guitar-voice-${v.id}`}
                aria-pressed={config.voice === v.id}
                onClick={() => update({ voice: v.id as GuitarVoiceId })}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="segmented" role="group" aria-label="Sound engine">
            {(
              [
                ['samples', 'Studio'],
                ['synth', 'Synth'],
              ] as Array<[GuitarEngineMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                id={`guitar-engine-${mode}`}
                aria-pressed={config.engine === mode}
                onClick={() => update({ engine: mode })}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            id="guitar-capo-select"
            className="select-input"
            aria-label="Capo or tuning shift"
            value={config.capo}
            onChange={(e) => update({ capo: Number(e.target.value) })}
          >
            {CAPO_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {formatCapoLabel(c)}
              </option>
            ))}
          </select>
        </div>

        <div className="controls-cluster">
          {audioStatus.loading && (
            <span className="dock-notice" style={{ paddingBottom: 0 }}>
              <span className="spinner" aria-hidden="true" />
              {audioStatus.message}
            </span>
          )}

          <button
            type="button"
            id="guitar-audition-btn"
            className="btn-secondary"
            title="Strum tonic chord to audition tone"
            onClick={onAudition}
          >
            ♪ Strum
          </button>

          <button
            type="button"
            id="guitar-reset-btn"
            className="btn-step"
            title="Reset guitar sound"
            onClick={() => onChange({ ...DEFAULT_GUITAR_SOUND_CONFIG })}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="sound-sliders-grid">
        <label className="sound-slider-card">
          <span className="sound-slider-head">
            <span className="field-label">Volume</span>
            <span className="mono-readout">{Math.round(config.volume * 100)}%</span>
          </span>
          <input
            id="guitar-volume-slider"
            type="range"
            className="slider"
            min={0}
            max={100}
            value={Math.round(config.volume * 100)}
            onChange={(e) => update({ volume: Number(e.target.value) / 100 })}
          />
        </label>

        <label className="sound-slider-card">
          <span className="sound-slider-head">
            <span className="field-label">Tone</span>
            <span className="mono-readout">{Math.round(config.tone * 100)}%</span>
          </span>
          <input
            id="guitar-tone-slider"
            type="range"
            className="slider"
            min={0}
            max={100}
            value={Math.round(config.tone * 100)}
            onChange={(e) => update({ tone: Number(e.target.value) / 100 })}
          />
        </label>

        <label className="sound-slider-card">
          <span className="sound-slider-head">
            <span className="field-label">Sustain</span>
            <span className="mono-readout">{config.sustain.toFixed(1)}×</span>
          </span>
          <input
            id="guitar-sustain-slider"
            type="range"
            className="slider"
            min={50}
            max={180}
            step={5}
            value={Math.round(config.sustain * 100)}
            onChange={(e) => update({ sustain: Number(e.target.value) / 100 })}
          />
        </label>

        <label className="sound-slider-card">
          <span className="sound-slider-head">
            <span className="field-label">Reverb</span>
            <span className="mono-readout">{Math.round(config.reverb * 100)}%</span>
          </span>
          <input
            id="guitar-reverb-slider"
            type="range"
            className="slider"
            min={0}
            max={100}
            value={Math.round(config.reverb * 100)}
            onChange={(e) => update({ reverb: Number(e.target.value) / 100 })}
          />
        </label>
      </div>
    </section>
  );
}
