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
      <div className="section-head">
        <h2>Key reference</h2>
        <span className="grid-hint no-print">
          Click any key to jump &amp; play · toggle <b>Loop Key</b> to isolate one bar
        </span>
      </div>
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
              onClick={() => onSelectBar(bar.barIndex)}
            >
              <span className="key-card-head">
                <span className="name">{bar.writtenChordLabel}</span>
                {showConcertChord && (
                  <span className="concert-tag" title="Sounding concert chord">
                    ({bar.concertChordLabel})
                  </span>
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
