import { useEffect, useMemo, useRef, useState } from 'react';
import abcjs from 'abcjs';
import {
  attachEngravingWheelZoom,
  computeDrillsLayout,
  ZOOM_DEFAULT,
} from '../music/scoreZoom';

interface ScoreSheetProps {
  abc: string;
  activeNoteIndex: number | null;
  inTuneNoteIndices?: Set<number>;
  zoom?: number;
  staffWidth?: number;
  ariaLabel?: string;
  onSelectNote?: (globalNoteIndex: number) => void;
  onZoomChange?: (zoom: number) => void;
}

export function ScoreSheet({
  abc,
  activeNoteIndex,
  inTuneNoteIndices,
  zoom = ZOOM_DEFAULT,
  staffWidth,
  ariaLabel = 'Notation score',
  onSelectNote,
  onZoomChange,
}: ScoreSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgNotesRef = useRef<Element[]>([]);
  const onSelectRef = useRef(onSelectNote);
  const zoomRef = useRef(zoom);
  const [containerWidth, setContainerWidth] = useState<number>(920);

  useEffect(() => {
    onSelectRef.current = onSelectNote;
  }, [onSelectNote]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) setContainerWidth(next);
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? el.clientWidth);
      if (next > 0) setContainerWidth(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onZoomChange) return;
    return attachEngravingWheelZoom(
      el,
      () => zoomRef.current,
      (next) => {
        zoomRef.current = next;
        onZoomChange(next);
      },
    );
  }, [onZoomChange]);

  const layout = useMemo(
    () => computeDrillsLayout(containerWidth, zoom),
    [containerWidth, zoom],
  );
  const resolvedStaffWidth = staffWidth ?? layout.staffWidth;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    try {
      abcjs.renderAbc(el, abc, {
        responsive: 'resize',
        add_classes: true,
        staffwidth: resolvedStaffWidth,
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
  }, [abc, resolvedStaffWidth]);

  useEffect(() => {
    const notes = svgNotesRef.current;
    for (let i = 0; i < notes.length; i++) {
      notes[i].classList.toggle('is-playing', activeNoteIndex === i);
      notes[i].classList.toggle(
        'is-in-tune',
        Boolean(inTuneNoteIndices && inTuneNoteIndices.has(i)),
      );
    }
  }, [activeNoteIndex, inTuneNoteIndices, abc, resolvedStaffWidth]);

  return <div ref={containerRef} id="score" className="score-stage" aria-label={ariaLabel} />;
}
