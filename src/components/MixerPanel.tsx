import type { MixerState } from '../audio/jazzEngine';

interface MixerPanelProps {
  mixer: MixerState;
  onChangeMixer: (next: MixerState) => void;
}

type ChannelKey = keyof MixerState;

const CHANNELS: Array<{ key: ChannelKey; label: string; sub: string }> = [
  { key: 'sax', label: 'Guide Sax', sub: 'Lead melody' },
  { key: 'bass', label: 'Upright Bass', sub: 'Walking voice-led' },
  { key: 'keys', label: 'Rhodes Keys', sub: 'Rootless jazz comping' },
  { key: 'drums', label: 'Ride & Hi-Hat', sub: 'Swing ride + 2/4 chick' },
];

export function MixerPanel({ mixer, onChangeMixer }: MixerPanelProps) {
  const updateChannel = (key: ChannelKey, patch: Partial<MixerState[ChannelKey]>) => {
    onChangeMixer({
      ...mixer,
      [key]: { ...mixer[key], ...patch },
    });
  };

  const applyPreset = (preset: 'full' | 'play-along' | 'sax-drums' | 'sax-solo') => {
    const next: MixerState = {
      sax: { ...mixer.sax, muted: preset === 'play-along' },
      bass: { ...mixer.bass, muted: preset === 'sax-drums' || preset === 'sax-solo' },
      keys: { ...mixer.keys, muted: preset === 'sax-drums' || preset === 'sax-solo' },
      drums: { ...mixer.drums, muted: preset === 'sax-solo' },
    };
    onChangeMixer(next);
  };

  return (
    <section className="panel no-print" id="mixer-panel" aria-label="Band mixer">
      <div className="panel-row" style={{ justifyContent: 'space-between' }}>
        <span className="field-label">Band Mixer</span>
        <div className="controls-cluster">
          <button type="button" className="btn-secondary" onClick={() => applyPreset('full')}>
            Full Band
          </button>
          <button type="button" className="btn-secondary" onClick={() => applyPreset('play-along')}>
            Play-Along (No Sax)
          </button>
          <button type="button" className="btn-secondary" onClick={() => applyPreset('sax-drums')}>
            Sax + Time
          </button>
          <button type="button" className="btn-secondary" onClick={() => applyPreset('sax-solo')}>
            Sax Solo
          </button>
        </div>
      </div>

      <div className="mixer-grid">
        {CHANNELS.map((ch) => {
          const state = mixer[ch.key];
          return (
            <div key={ch.key} className={`mixer-channel${state.muted ? ' is-muted' : ''}`}>
              <div className="mixer-channel-top">
                <span className="mixer-channel-name">{ch.label}</span>
                <button
                  type="button"
                  className="btn-mute"
                  aria-pressed={state.muted}
                  aria-label={`Mute ${ch.label}`}
                  onClick={() => updateChannel(ch.key, { muted: !state.muted })}
                >
                  {state.muted ? 'MUTED' : 'ON'}
                </button>
              </div>
              <div className="panel-row" style={{ gap: 8 }}>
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
                <span className="mono-readout" style={{ fontSize: '0.76rem', minWidth: 34, textAlign: 'right' }}>
                  {Math.round(state.volume * 100)}%
                </span>
              </div>
              <span className="tuner-stat-sub">{ch.sub}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
