import { useEffect, useRef } from 'react';
import abcjs from 'abcjs';

interface ScoreSheetProps {
  abc: string;
  activeNoteIndex: number | null;
  inTuneNoteIndices?: Set<number>;
  ariaLabel?: string;
}

export function ScoreSheet({
  abc,
  activeNoteIndex,
  inTuneNoteIndices,
  ariaLabel = 'Notation score',
}: ScoreSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgNotesRef = useRef<Element[]>([]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    try {
      abcjs.renderAbc(el, abc, {
        responsive: 'resize',
        add_classes: true,
        staffwidth: 880,
        paddingtop: 4,
        paddingbottom: 4,
        paddingleft: 4,
        paddingright: 4,
      });
      svgNotesRef.current = Array.from(el.querySelectorAll('svg .abcjs-note'));
    } catch {
      el.textContent =
        'The notation could not be rendered. The key reference grid below lists every note.';
      svgNotesRef.current = [];
    }
  }, [abc]);

  useEffect(() => {
    const notes = svgNotesRef.current;
    for (let i = 0; i < notes.length; i++) {
      notes[i].classList.toggle('is-playing', activeNoteIndex === i);
      notes[i].classList.toggle(
        'is-in-tune',
        Boolean(inTuneNoteIndices && inTuneNoteIndices.has(i)),
      );
    }
  }, [activeNoteIndex, inTuneNoteIndices, abc]);

  return <div ref={containerRef} id="score" className="score-wrap" aria-label={ariaLabel} />;
}
