import clsx from 'clsx';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatChainage } from '../../lib/chainage.js';
import { formatKm } from '../../lib/format.js';
import {
  contentWidth,
  labelEvery,
  lengthByStatus,
  makeScale,
  makeTicks,
  windowAt,
  ZOOM_LEVELS,
} from './stripScale.js';
import { zoomTo } from './stripFocus.js';
import { STRIP_STATUSES, styleOf } from './stripStatus.js';
import StripSvg, {
  AXIS_HEIGHT,
  describeSegment,
  ROW_GAP,
  ROW_HEIGHT,
  stripHeight,
} from './StripSvg.jsx';
import StripTooltip from './StripTooltip.jsx';

/** Width used until the box has been measured, also in tests. */
const DEFAULT_WIDTH = 960;

/** Width of the box that scrolls, kept up to date. */
function useWidth(ref) {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  useEffect(() => {
    const element = ref.current;
    const measure = () => setWidth(element.clientWidth || DEFAULT_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

function ZoomButtons({ zoom, onChange }) {
  return (
    <div role="group" aria-label="Zoom" className="flex gap-1">
      {ZOOM_LEVELS.map((level) => (
        <button
          key={level.key}
          type="button"
          aria-pressed={level === zoom}
          onClick={() => onChange(level)}
          className={clsx(
            'rounded-md px-3 py-1.5 text-sm',
            level === zoom
              ? 'bg-brand-700 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
          )}
        >
          {level.label}
        </button>
      ))}
    </div>
  );
}

/** Km per status inside the visible window, over all layers. */
function Legend({ layers, window }) {
  const totals = lengthByStatus(layers, window);
  const statuses = [...new Set([...STRIP_STATUSES, ...Object.keys(totals)])];
  return (
    <ul aria-label="Legend" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
      {statuses.map((status) => {
        const { label, swatch } = styleOf(status);
        return (
          <li key={status} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={clsx('h-3 w-3 rounded-sm', swatch)} />
            {label}: <span className="tabular-nums">{formatKm(totals[status] ?? 0)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The road as a picture: layers down (BC on top, EMB at the bottom), chainage across, every segment
 * coloured by its status. Hover shows what a segment is; click or Enter selects it.
 * @param {{
 *   layers: Array<{ layer: { code: string, seq: number }, segments: object[] }>,
 *   bounds: { from: number, to: number },
 *   highlight?: string | null,
 *   focus?: { layer: string, from: number, to: number } | null,
 *   onSelect: (layerCode: string, segment: object) => void,
 * }} props layers as GET /packages/:id/strip gives them, in build order; bounds of the package.
 *   focus starts at the closest zoom that shows that stretch, framed; give the view a new key to
 *   focus another one
 */
export default function StripView({ layers, bounds, highlight = null, focus = null, onSelect }) {
  const scrollerRef = useRef(null);
  const tooltipRef = useRef(null);
  const viewportWidth = useWidth(scrollerRef);
  const [initial] = useState(() =>
    focus ? zoomTo(focus, bounds) : { zoom: ZOOM_LEVELS[0], start: bounds.from },
  );
  const [zoom, setZoom] = useState(initial.zoom);
  const [start, setStart] = useState(initial.start);

  const rows = useMemo(() => [...layers].sort((a, b) => b.layer.seq - a.layer.seq), [layers]);
  const width = contentWidth(zoom, bounds, viewportWidth);
  const scale = useMemo(() => makeScale(bounds, width), [bounds, width]);
  const ticks = useMemo(() => makeTicks(bounds, zoom.tickM), [bounds, zoom]);
  const every = labelEvery(scale(bounds.from + zoom.tickM) - scale(bounds.from));
  const window = windowAt(zoom, bounds, start);

  // The box scrolls to the window: after the slider moved it, and when a new zoom or width changes
  // the scale. Scrolling by hand sets the same value again, which does nothing.
  useLayoutEffect(() => {
    scrollerRef.current.scrollLeft = scale(window.from);
  }, [scale, window.from]);

  const segmentOf = (target) => {
    const { row, segment } = target.dataset ?? {};
    if (row === undefined) return null;
    const { layer, segments } = rows[Number(row)];
    return { code: layer.code, segment: segments[Number(segment)] };
  };
  const handleClick = (event) => {
    const found = segmentOf(event.target);
    if (found) onSelect(found.code, found.segment);
  };
  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const found = segmentOf(event.target);
    if (!found) return;
    event.preventDefault();
    onSelect(found.code, found.segment);
  };
  const handlePointer = (event) => {
    const found = segmentOf(event.target);
    if (!found) tooltipRef.current.hide();
    else
      tooltipRef.current.show(
        describeSegment(found.code, found.segment),
        event.clientX,
        event.clientY,
      );
  };
  const handleFocus = (event) => {
    const found = segmentOf(event.target);
    if (!found) return;
    const box = event.target.getBoundingClientRect();
    tooltipRef.current.show(describeSegment(found.code, found.segment), box.left, box.bottom);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <ZoomButtons zoom={zoom} onChange={setZoom} />
        {zoom.windowM !== null && (
          <label className="flex flex-1 items-center gap-2 text-sm">
            <span className="whitespace-nowrap">Window</span>
            <input
              type="range"
              min={bounds.from}
              max={bounds.to - (window.to - window.from)}
              step={zoom.tickM}
              value={window.from}
              onChange={(event) => setStart(Number(event.target.value))}
              className="min-w-32 flex-1"
            />
          </label>
        )}
        <p className="whitespace-nowrap text-sm tabular-nums text-slate-600">
          Showing {formatChainage(window.from)} – {formatChainage(window.to)}
        </p>
      </div>
      <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div aria-hidden="true" className="w-14 shrink-0 border-r border-slate-200 bg-slate-50">
          <div style={{ height: AXIS_HEIGHT }} />
          {rows.map(({ layer }) => (
            <div
              key={layer.code}
              className="flex items-center px-2 font-mono text-xs font-semibold"
              style={{ height: ROW_HEIGHT, marginBottom: ROW_GAP }}
            >
              {layer.code}
            </div>
          ))}
        </div>
        <div
          ref={scrollerRef}
          className="min-w-0 flex-1 overflow-x-auto"
          style={{ height: stripHeight(rows.length) + 16 }}
          onScroll={(event) => setStart(Math.round(scale.invert(event.currentTarget.scrollLeft)))}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          onMouseMove={handlePointer}
          onMouseLeave={() => tooltipRef.current.hide()}
          onFocus={handleFocus}
          onBlur={() => tooltipRef.current.hide()}
        >
          <StripSvg
            rows={rows}
            scale={scale}
            width={width}
            ticks={ticks}
            every={every}
            highlight={highlight}
            focus={focus}
            interactive
          />
        </div>
      </div>
      <Legend layers={layers} window={window} />
      <StripTooltip ref={tooltipRef} />
    </div>
  );
}
