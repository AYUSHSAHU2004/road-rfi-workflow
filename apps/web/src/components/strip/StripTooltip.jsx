import { forwardRef, useImperativeHandle, useState } from 'react';

/**
 * Tooltip near the pointer. It keeps its own state, so that hovering re-renders only this and not
 * the strip. Use the ref: `show(text, x, y)` with viewport coordinates, and `hide()`.
 */
const StripTooltip = forwardRef(function StripTooltip(_props, ref) {
  const [tip, setTip] = useState(null);

  useImperativeHandle(ref, () => ({
    show: (text, x, y) =>
      setTip((old) => (old?.text === text && old.x === x ? old : { text, x, y })),
    hide: () => setTip(null),
  }));

  if (!tip) return null;
  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-40 max-w-xs rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow"
      style={{ left: tip.x + 12, top: tip.y + 12 }}
    >
      {tip.text}
    </div>
  );
});

export default StripTooltip;
