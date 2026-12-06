import { useMemo, useState } from 'react';
import { KeyGrid } from './components/KeyGrid';
import { ScoreSheet } from './components/ScoreSheet';
import { generateAbcNotation } from './music/abcGenerator';
import {
  generateDrillBars,
  getPatternById,
  KEY_ORDER_LABELS,
  type DrillDirection,
  type KeyOrder,
} from './music/drills';
import { INSTRUMENTS, type InstrumentId } from './music/transposition';

export default function App() {
  const [patternId] = useState<string>('minor-1345');
  const [direction] = useState<DrillDirection>('up');
  const [keyOrder] = useState<KeyOrder>('chromatic-up');
  const [instrumentId] = useState<InstrumentId>('tenor');
  const [bpm] = useState<number>(60);
  const [selectedBar, setSelectedBar] = useState<number>(0);

  const pattern = getPatternById(patternId);
  const instrument = INSTRUMENTS[instrumentId];

  const bars = useMemo(
    () =>
      generateDrillBars({
        patternId,
        direction,
        keyOrder,
        instrumentId,
      }),
    [patternId, direction, keyOrder, instrumentId],
  );

  const abc = useMemo(
    () =>
      generateAbcNotation(bars, {
        bpm,
        showChords: true,
        showDegrees: true,
        showNoteNames: false,
      }),
    [bars, bpm],
  );

  return (
    <main className="sheet">
      <header className="sheet-header">
        <div className="header-title-group">
          <span className="brand-eyebrow">MusicTools · Practice Studio</span>
          <h1>{pattern.name} in all 12 keys</h1>
          <p className="meta">
            {pattern.subtitle} — <b>{KEY_ORDER_LABELS[keyOrder]}</b> · Written for{' '}
            <b>{instrument.label}</b>
          </p>
        </div>
      </header>

      <ScoreSheet
        abc={abc}
        activeNoteIndex={null}
        ariaLabel={`${pattern.name} notation in all 12 keys`}
      />

      <KeyGrid
        bars={bars}
        activeBarIndex={null}
        selectedBarIndex={selectedBar}
        loopKey={false}
        showConcertChord={instrument.transpositionSemitones !== 0}
        onSelectBar={setSelectedBar}
      />

      <p className="tip">{pattern.practiceTip}</p>
    </main>
  );
}
