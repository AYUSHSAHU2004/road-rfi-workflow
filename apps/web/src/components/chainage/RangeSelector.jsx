import { useRef } from 'react';
import { formatChainage } from '../../lib/chainage.js';

const WIDTH = 1000;
const HEIGHT = 24;

const KEY_STEPS = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Bar of a stretch with two handles for a part of it. Dragging and the arrow keys move a handle by
 * `step` metres, onto multiples of it, and never past the other handle.
 * @param {{
 *   whole: { from: number, to: number },
 *   value: { from: number | null, to: number | null },
 *   onChange: (value: { from: number, to: number }) => void,
 *   step?: number,
 *   label: string,
 * }} props value may be empty or outside while it is typed; the handles then stay at the ends
 */
export default function RangeSelector({ whole, value, onChange, step = 10, label }) {
  const barRef = useRef(null);
  // The end that is being dragged, from pointer down to pointer up.
  const dragging = useRef(null);
  const length = whole.to - whole.from;
  const shown = {
    from: clamp(value.from ?? whole.from, whole.from, whole.to),
    to: clamp(value.to ?? whole.to, whole.from, whole.to),
  };
  const toShare = (metres) => (metres - whole.from) / length;

  /** Moves one end; the other one stays at least one step away. */
  const move = (end, metres) => {
    const snapped = clamp(Math.round(metres / step) * step, whole.from, whole.to);
    const next =
      end === 'from'
        ? { ...shown, from: Math.min(snapped, shown.to - step) }
        : { ...shown, to: Math.max(snapped, shown.from + step) };
    onChange({ from: Math.max(next.from, whole.from), to: Math.min(next.to, whole.to) });
  };

  const handleProps = (end, name) => ({
    role: 'slider',
    tabIndex: 0,
    'aria-label': name,
    'aria-valuemin': whole.from,
    'aria-valuemax': whole.to,
    'aria-valuenow': shown[end],
    'aria-valuetext': formatChainage(shown[end]),
    style: { left: `${toShare(shown[end]) * 100}%` },
    className:
      'absolute top-1/2 h-8 w-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none rounded border-2 border-white bg-brand-700 shadow focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2',
    onPointerDown: (event) => {
      event.preventDefault();
      dragging.current = end;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      event.currentTarget.focus();
    },
    onPointerMove: (event) => {
      if (dragging.current !== end) return;
      const { left, width } = barRef.current.getBoundingClientRect();
      move(end, whole.from + ((event.clientX - left) / width) * length);
    },
    onPointerUp: () => {
      dragging.current = null;
    },
    onPointerCancel: () => {
      dragging.current = null;
    },
    onKeyDown: (event) => {
      const direction = KEY_STEPS[event.key];
      if (!direction) return;
      event.preventDefault();
      move(end, shown[end] + direction * step);
    },
  });

  return (
    <div role="group" aria-label={label}>
      <div ref={barRef} className="relative mx-2 h-10">
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-1/2 h-6 w-full -translate-y-1/2 rounded"
        >
          <rect width={WIDTH} height={HEIGHT} className="fill-amber-300" />
          <rect
            data-part="approved"
            x={toShare(shown.from) * WIDTH}
            width={((shown.to - shown.from) / length) * WIDTH}
            height={HEIGHT}
            className="fill-status-approved"
          />
        </svg>
        <div {...handleProps('from', 'Start of the approved part')} />
        <div {...handleProps('to', 'End of the approved part')} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-600">
        <span>{formatChainage(whole.from)}</span>
        <span>{formatChainage(whole.to)}</span>
      </div>
      <p className="mt-1 flex gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-status-approved" />
          approved
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-amber-300" />
          back to the contractor
        </span>
      </p>
    </div>
  );
}
