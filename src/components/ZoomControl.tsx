import { stepZoom, ZOOM_DEFAULT, ZOOM_MAX, ZOOM_MIN } from '../music/scoreZoom';

interface ZoomControlProps {
  zoom: number;
  onChange: (nextZoom: number) => void;
}

export function ZoomControl({ zoom, onChange }: ZoomControlProps) {
  const pct = Math.round(zoom * 100);
  const minPct = Math.round(ZOOM_MIN * 100);
  const maxPct = Math.round(ZOOM_MAX * 100);
  const isDefault = pct === Math.round(ZOOM_DEFAULT * 100);
  const atMin = pct <= minPct;
  const atMax = pct >= maxPct;

  return (
    <div className="zoom-control" role="group" aria-label="Score zoom">
      <button
        type="button"
        id="zoom-out-btn"
        className="zoom-btn"
        aria-label="Zoom out"
        title="Zoom out"
        disabled={atMin}
        onClick={() => onChange(stepZoom(zoom, -1))}
      >
        −
      </button>
      <button
        type="button"
        id="zoom-reset-btn"
        className={`zoom-readout${!isDefault ? ' is-modified' : ''}`}
        title="Reset zoom"
        aria-label="Reset zoom to 100%"
        onClick={() => onChange(ZOOM_DEFAULT)}
      >
        {pct}%
      </button>
      <button
        type="button"
        id="zoom-in-btn"
        className="zoom-btn"
        aria-label="Zoom in"
        title="Zoom in"
        disabled={atMax}
        onClick={() => onChange(stepZoom(zoom, 1))}
      >
        +
      </button>
    </div>
  );
}
