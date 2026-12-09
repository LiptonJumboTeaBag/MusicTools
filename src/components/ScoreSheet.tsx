import { useEffect, useRef } from 'react';
import abcjs from 'abcjs';

interface ScoreSheetProps {
  abc: string;
  activeNoteIndex: number | null;
  inTuneNoteIndices?: Set<number>;
  ariaLabel?: string;
  onSelectNote?: (globalNoteIndex: number) => void;
}

export function ScoreSheet({
  abc,
  activeNoteIndex,
  inTuneNoteIndices,
  ariaLabel = 'Notation score',
  onSelectNote,
}: ScoreSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgNotesRef = useRef<Element[]>([]);
  const onSelectRef = useRef(onSelectNote);

  useEffect(() => {
    onSelectRef.current = onSelectNote;
  }, [onSelectNote]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    try {
      abcjs.renderAbc(el, abc, {
        responsive: 'resize',
        add_classes: true,
        staffwidth: 920,
        paddingtop: 2,
        paddingbottom: 2,
        paddingleft: 2,
        paddingright: 2,
      });
      const notes = Array.from(el.querySelectorAll('svg .abcjs-note'));
      svgNotesRef.current = notes;
      notes.forEach((node, idx) => {
        node.addEventListener('click', () => {
          onSelectRef.current?.(idx);
        });
      });
    } catch {
      el.textContent = 'Notation failed to render.';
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

  return <div ref={containerRef} id="score" className="score-stage" aria-label={ariaLabel} />;
}
