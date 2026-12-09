import type { MixerState } from '../audio/jazzEngine';

interface MixerPanelProps {
  mixer: MixerState;
  onChangeMixer: (next: MixerState) => void;
}

type ChannelKey = keyof MixerState;

const CHANNELS: Array<{ key: ChannelKey; label: string }> = [
  { key: 'sax', label: 'Sax' },
  { key: 'bass', label: 'Bass' },
  { key: 'keys', label: 'Rhodes' },
  { key: 'drums', label: 'Drums' },
];

export function MixerPanel({ mixer, onChangeMixer }: MixerPanelProps) {
  const updateChannel = (key: ChannelKey, patch: Partial<MixerState[ChannelKey]>) => {
    onChangeMixer({
      ...mixer,
      [key]: { ...mixer[key], ...patch },
    });
  };

  return (
    <div className="dock-drawer" id="mixer-panel" aria-label="Band mixer">
      <div className="mixer-row">
        {CHANNELS.map((ch) => {
          const state = mixer[ch.key];
          return (
            <div key={ch.key} className={`mixer-ch${state.muted ? ' is-muted' : ''}`}>
              <div className="mixer-ch-head">
                <span>{ch.label}</span>
                <button
                  type="button"
                  className="btn-mute"
                  aria-pressed={state.muted}
                  aria-label={`Mute ${ch.label}`}
                  onClick={() => updateChannel(ch.key, { muted: !state.muted })}
                >
                  {state.muted ? 'MUTE' : `${Math.round(state.volume * 100)}%`}
                </button>
              </div>
              <input
                type="range"
                className="slider"
                min={0}
                max={100}
                value={Math.round(state.volume * 100)}
                aria-label={`${ch.label} volume`}
                onChange={(e) =>
                  updateChannel(ch.key, {
                    volume: Number(e.target.value) / 100,
                    muted: Number(e.target.value) === 0 ? true : state.muted,
                  })
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
