import {
  DRILL_PATTERNS,
  KEY_ORDER_LABELS,
  type DrillDirection,
  type KeyOrder,
} from '../music/drills';

export interface SpeedBuilderConfig {
  enabled: boolean;
  stepBpm: number;
  targetBpm: number;
  passCount: number;
}

interface DrillControlsProps {
  patternId: string;
  direction: DrillDirection;
  keyOrder: KeyOrder;
  swingRatio: number;
  showChords: boolean;
  showDegrees: boolean;
  showNoteNames: boolean;
  speedBuilder: SpeedBuilderConfig;
  onChangePattern: (id: string) => void;
  onChangeDirection: (dir: DrillDirection) => void;
  onChangeKeyOrder: (order: KeyOrder) => void;
  onReshuffle: () => void;
  onChangeSwing: (ratio: number) => void;
  onToggleChords: () => void;
  onToggleDegrees: () => void;
  onToggleNoteNames: () => void;
  onChangeSpeedBuilder: (next: SpeedBuilderConfig) => void;
}

const KEY_ORDER_ENTRIES = Object.entries(KEY_ORDER_LABELS) as Array<[KeyOrder, string]>;

export function DrillControls({
  patternId,
  direction,
  keyOrder,
  swingRatio,
  showChords,
  showDegrees,
  showNoteNames,
  speedBuilder,
  onChangePattern,
  onChangeDirection,
  onChangeKeyOrder,
  onReshuffle,
  onChangeSwing,
  onToggleChords,
  onToggleDegrees,
  onToggleNoteNames,
  onChangeSpeedBuilder,
}: DrillControlsProps) {
  const swingPct = Math.round(swingRatio * 100);

  return (
    <section className="panel no-print" id="drill-controls" aria-label="Drill generator controls">
      <div className="panel-row">
        <label className="inline-field">
          <span className="field-label">Pattern</span>
          <select
            id="pattern-select"
            className="select-input"
            value={patternId}
            onChange={(e) => onChangePattern(e.target.value)}
          >
            {DRILL_PATTERNS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortName}
              </option>
            ))}
          </select>
        </label>

        <div className="inline-field">
          <span className="field-label">Direction</span>
          <div className="segmented" role="group" aria-label="Pattern direction">
            {(['up', 'down', 'up-down'] as DrillDirection[]).map((dir) => (
              <button
                key={dir}
                type="button"
                id={`dir-${dir}`}
                aria-pressed={direction === dir}
                onClick={() => onChangeDirection(dir)}
              >
                {dir === 'up' ? 'Up' : dir === 'down' ? 'Down' : 'Up & Down'}
              </button>
            ))}
          </div>
        </div>

        <label className="inline-field">
          <span className="field-label">Key Cycle</span>
          <select
            id="key-order-select"
            className="select-input"
            value={keyOrder}
            onChange={(e) => onChangeKeyOrder(e.target.value as KeyOrder)}
          >
            {KEY_ORDER_ENTRIES.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </label>

        {keyOrder === 'random' && (
          <button type="button" id="reshuffle-btn" className="btn-secondary" onClick={onReshuffle}>
            Shuffle
          </button>
        )}
      </div>

      <div className="panel-row panel-row--divider">
        <div className="controls-cluster">
          <div className="inline-field" style={{ minWidth: 185 }}>
            <span className="field-label">Swing</span>
            <input
              type="range"
              id="swing-slider"
              className="slider"
              min={50}
              max={67}
              step={1}
              value={swingPct}
              aria-label="Swing percentage"
              onChange={(e) => onChangeSwing(Number(e.target.value) / 100)}
            />
            <span className="mono-readout" style={{ fontSize: '0.78rem', minWidth: 62 }}>
              {swingPct === 50 ? 'Straight' : `${swingPct}%`}
            </span>
          </div>

          <button
            type="button"
            id="speed-builder-toggle"
            className="toggle-chip"
            aria-pressed={speedBuilder.enabled}
            title="Automatically bump tempo after each full 12-key pass"
            onClick={() =>
              onChangeSpeedBuilder({
                ...speedBuilder,
                enabled: !speedBuilder.enabled,
                passCount: 1,
              })
            }
          >
            <span className="dot" />
            Speed Builder
          </button>

          {speedBuilder.enabled && (
            <>
              <label className="inline-field">
                <span className="field-label">+Step</span>
                <select
                  id="ramp-step-select"
                  className="select-input"
                  value={speedBuilder.stepBpm}
                  onChange={(e) =>
                    onChangeSpeedBuilder({
                      ...speedBuilder,
                      stepBpm: Number(e.target.value),
                    })
                  }
                >
                  <option value={2}>+2 BPM</option>
                  <option value={4}>+4 BPM</option>
                  <option value={6}>+6 BPM</option>
                  <option value={8}>+8 BPM</option>
                </select>
              </label>
              <label className="inline-field">
                <span className="field-label">Goal</span>
                <select
                  id="ramp-target-select"
                  className="select-input"
                  value={speedBuilder.targetBpm}
                  onChange={(e) =>
                    onChangeSpeedBuilder({
                      ...speedBuilder,
                      targetBpm: Number(e.target.value),
                    })
                  }
                >
                  {[80, 96, 108, 120, 140, 160, 180].map((t) => (
                    <option key={t} value={t}>
                      {t} BPM
                    </option>
                  ))}
                </select>
              </label>
              <span className="mono-readout" style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>
                Pass {speedBuilder.passCount}
              </span>
            </>
          )}
        </div>

        <div className="controls-cluster">
          <span className="field-label">Show</span>
          <button
            type="button"
            id="show-chords-toggle"
            className="toggle-chip"
            aria-pressed={showChords}
            onClick={onToggleChords}
          >
            <span className="dot" />
            Chords
          </button>
          <button
            type="button"
            id="show-degrees-toggle"
            className="toggle-chip"
            aria-pressed={showDegrees}
            onClick={onToggleDegrees}
          >
            <span className="dot" />
            Degrees
          </button>
          <button
            type="button"
            id="show-notes-toggle"
            className="toggle-chip"
            aria-pressed={showNoteNames}
            onClick={onToggleNoteNames}
          >
            <span className="dot" />
            Notes
          </button>
        </div>
      </div>
    </section>
  );
}
