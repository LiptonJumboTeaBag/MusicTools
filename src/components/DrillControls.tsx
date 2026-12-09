export interface SpeedBuilderConfig {
  enabled: boolean;
  stepBpm: number;
  targetBpm: number;
  passCount: number;
}

interface DrillControlsProps {
  swingRatio: number;
  countIn: boolean;
  callAndResponse: boolean;
  reverbOn: boolean;
  useSynthOnly: boolean;
  showChords: boolean;
  showDegrees: boolean;
  showNoteNames: boolean;
  speedBuilder: SpeedBuilderConfig;
  onChangeSwing: (ratio: number) => void;
  onToggleCountIn: () => void;
  onToggleCallAndResponse: () => void;
  onToggleReverb: () => void;
  onToggleSynthOnly: () => void;
  onToggleChords: () => void;
  onToggleDegrees: () => void;
  onToggleNoteNames: () => void;
  onChangeSpeedBuilder: (next: SpeedBuilderConfig) => void;
}

/** Secondary practice & notation options tucked cleanly behind the top ⚙ button. */
export function DrillControls({
  swingRatio,
  countIn,
  callAndResponse,
  reverbOn,
  useSynthOnly,
  showChords,
  showDegrees,
  showNoteNames,
  speedBuilder,
  onChangeSwing,
  onToggleCountIn,
  onToggleCallAndResponse,
  onToggleReverb,
  onToggleSynthOnly,
  onToggleChords,
  onToggleDegrees,
  onToggleNoteNames,
  onChangeSpeedBuilder,
}: DrillControlsProps) {
  const swingPct = Math.round(swingRatio * 100);

  return (
    <section className="options-tray no-print" id="drill-controls" aria-label="Practice options">
      <div className="inline-field">
        <span className="field-label">Swing</span>
        <input
          type="range"
          id="swing-slider"
          className="slider"
          style={{ width: 88 }}
          min={50}
          max={67}
          step={1}
          value={swingPct}
          aria-label="Swing percentage"
          onChange={(e) => onChangeSwing(Number(e.target.value) / 100)}
        />
        <span className="mono-readout" style={{ minWidth: 50 }}>
          {swingPct === 50 ? 'Straight' : `${swingPct}%`}
        </span>
      </div>

      <button
        type="button"
        id="speed-builder-toggle"
        className="toggle-chip"
        aria-pressed={speedBuilder.enabled}
        onClick={() =>
          onChangeSpeedBuilder({
            ...speedBuilder,
            enabled: !speedBuilder.enabled,
            passCount: 1,
          })
        }
      >
        <span className="dot" />
        Speed +{speedBuilder.stepBpm}
      </button>

      {speedBuilder.enabled && (
        <div className="inline-field">
          <select
            id="ramp-step-select"
            className="pill-select"
            aria-label="Tempo ramp step"
            value={speedBuilder.stepBpm}
            onChange={(e) =>
              onChangeSpeedBuilder({ ...speedBuilder, stepBpm: Number(e.target.value) })
            }
          >
            <option value={2}>+2 BPM</option>
            <option value={4}>+4 BPM</option>
            <option value={6}>+6 BPM</option>
          </select>
          <select
            id="ramp-target-select"
            className="pill-select"
            aria-label="Target BPM"
            value={speedBuilder.targetBpm}
            onChange={(e) =>
              onChangeSpeedBuilder({ ...speedBuilder, targetBpm: Number(e.target.value) })
            }
          >
            {[96, 108, 120, 140, 160, 180].map((t) => (
              <option key={t} value={t}>
                → {t}
              </option>
            ))}
          </select>
        </div>
      )}

      <button
        type="button"
        id="call-response-toggle"
        className="toggle-chip"
        aria-pressed={callAndResponse}
        onClick={onToggleCallAndResponse}
      >
        <span className="dot" />
        Call &amp; Response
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

      <button
        type="button"
        id="reverb-toggle"
        className="toggle-chip"
        aria-pressed={reverbOn}
        onClick={onToggleReverb}
      >
        <span className="dot" />
        Reverb
      </button>

      <button
        type="button"
        id="synth-toggle"
        className="toggle-chip"
        aria-pressed={useSynthOnly}
        onClick={onToggleSynthOnly}
      >
        <span className="dot" />
        Instant Synth
      </button>

      <div className="inline-field" style={{ marginLeft: 'auto' }}>
        <span className="field-label">Labels</span>
        <button
          type="button"
          id="show-chords-toggle"
          className="toggle-chip"
          aria-pressed={showChords}
          onClick={onToggleChords}
        >
          Chords
        </button>
        <button
          type="button"
          id="show-degrees-toggle"
          className="toggle-chip"
          aria-pressed={showDegrees}
          onClick={onToggleDegrees}
        >
          Degrees
        </button>
        <button
          type="button"
          id="show-notes-toggle"
          className="toggle-chip"
          aria-pressed={showNoteNames}
          onClick={onToggleNoteNames}
        >
          Notes
        </button>
      </div>
    </section>
  );
}
