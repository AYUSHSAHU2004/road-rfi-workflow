/**
 * Zoom levels: how many metres one screen width shows, and the distance of the ticks. The whole
 * package has no window.
 */
export const ZOOM_LEVELS = [
  { key: 'package', label: 'Whole package', windowM: null, tickM: 1000 },
  { key: '5km', label: '5 km', windowM: 5000, tickM: 500 },
  { key: '1km', label: '1 km', windowM: 1000, tickM: 100 },
];

/** Space a tick label needs, in pixels. */
const LABEL_PX = 56;

const lengthOf = ({ from, to }) => to - from;

/** Metres of one window at a zoom level; never more than the package. */
export const windowLength = (zoom, bounds) =>
  Math.min(zoom.windowM ?? lengthOf(bounds), lengthOf(bounds));

/**
 * Width in pixels of the whole package, when one window fills the visible width.
 * @param {{ windowM: number | null }} zoom
 * @param {{ from: number, to: number }} bounds of the package, in metres
 * @param {number} viewportWidth visible width in pixels
 */
export function contentWidth(zoom, bounds, viewportWidth) {
  return (viewportWidth * lengthOf(bounds)) / windowLength(zoom, bounds);
}

/**
 * Scale from chainage to pixels: the start of the package is at 0, its end at `width`.
 * @param {{ from: number, to: number }} bounds
 * @param {number} width
 * @returns {((metres: number) => number) & { invert: (px: number) => number }}
 */
export function makeScale(bounds, width) {
  const length = lengthOf(bounds);
  const x = (metres) => ((metres - bounds.from) / length) * width;
  x.invert = (px) => bounds.from + (px / width) * length;
  return x;
}

/**
 * Chainages of the ticks: every multiple of the step inside the package, both ends included.
 * @param {{ from: number, to: number }} bounds
 * @param {number} stepM
 */
export function makeTicks(bounds, stepM) {
  const first = Math.ceil(bounds.from / stepM) * stepM;
  const count = Math.floor((bounds.to - first) / stepM) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, i) => first + i * stepM);
}

/** Every how many ticks a label fits, when ticks are `tickPx` pixels apart. */
export const labelEvery = (tickPx) => Math.max(1, Math.ceil(LABEL_PX / tickPx));

/**
 * The stretch a window shows, kept inside the package.
 * @returns {{ from: number, to: number }}
 */
export function windowAt(zoom, bounds, start) {
  const length = windowLength(zoom, bounds);
  const from = Math.min(Math.max(start, bounds.from), bounds.to - length);
  return { from, to: from + length };
}

/**
 * Metres per status inside a window, over all layers.
 * @param {Array<{ segments: Array<{ from: number, to: number, status: string }> }>} layers
 * @param {{ from: number, to: number }} window
 * @returns {Record<string, number>}
 */
export function lengthByStatus(layers, window) {
  const totals = {};
  layers.forEach(({ segments }) =>
    segments.forEach(({ from, to, status }) => {
      const inside = Math.min(to, window.to) - Math.max(from, window.from);
      if (inside > 0) totals[status] = (totals[status] ?? 0) + inside;
    }),
  );
  return totals;
}
