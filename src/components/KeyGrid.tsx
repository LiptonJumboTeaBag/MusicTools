import type { DrillBar } from '../music/drills';

interface KeyGridProps {
  bars: DrillBar[];
  activeBarIndex: number | null;
  selectedBarIndex: number;
  loopKey: boolean;
  showConcertChord: boolean;
  onSelectBar: (barIndex: number) => void;
}

export function KeyGrid({
  bars,
  activeBarIndex,
  selectedBarIndex,
  loopKey,
  showConcertChord,
  onSelectBar,
}: KeyGridProps) {
  return (
    <section aria-label="12-key reference grid">
      <div className="key-grid" id="key-grid">
        {bars.map((bar) => {
          const isPlaying = activeBarIndex === bar.barIndex;
          const isLocked = loopKey && selectedBarIndex === bar.barIndex;
          return (
            <button
              key={`${bar.barIndex}-${bar.writtenChordLabel}`}
              type="button"
              className={`key-card${isPlaying ? ' is-playing' : ''}${isLocked ? ' is-locked' : ''}`}
              data-bar={bar.barIndex}
              title={
                showConcertChord
                  ? `${bar.writtenChordLabel} (concert ${bar.concertChordLabel})`
                  : bar.writtenChordLabel
              }
              onClick={() => onSelectBar(bar.barIndex)}
            >
              <span className="key-card-head">
                <span className="name">{bar.writtenChordLabel}</span>
                {showConcertChord && (
                  <span className="concert-tag">{bar.concertChordLabel}</span>
                )}
              </span>
              <span className="notes">{bar.notesSummary}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
