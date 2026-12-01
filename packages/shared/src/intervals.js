/**
 * A stretch of road in integer metres, half-open: `from` is inside, `to` is not.
 * @typedef {{ from: number, to: number }} Range
 */

/**
 * Copies the ranges, leaving out empty and invalid ones (to <= from).
 * @param {Range[]} ranges
 * @returns {Range[]}
 * @example normalize([{ from: 0, to: 500 }, { from: 700, to: 700 }]) // [{ from: 0, to: 500 }]
 */
export function normalize(ranges) {
  return ranges.filter(({ from, to }) => from < to).map(({ from, to }) => ({ from, to }));
}

/**
 * Sorts the ranges and joins those that overlap or touch.
 * @param {Range[]} ranges
 * @returns {Range[]}
 * @example merge([{ from: 500, to: 700 }, { from: 0, to: 500 }]) // [{ from: 0, to: 700 }]
 */
export function merge(ranges) {
  const merged = [];
  for (const range of normalize(ranges).sort((a, b) => a.from - b.from)) {
    const last = merged.at(-1);
    if (last && range.from <= last.to) last.to = Math.max(last.to, range.to);
    else merged.push(range);
  }
  return merged;
}

/**
 * Cuts a range to the part inside the bounds.
 * @param {Range} range
 * @param {Range} bounds
 * @returns {Range | null} null when they share no metre
 * @example clip({ from: 0, to: 500 }, { from: 300, to: 800 }) // { from: 300, to: 500 }
 */
export function clip(range, bounds) {
  const from = Math.max(range.from, bounds.from);
  const to = Math.min(range.to, bounds.to);
  return from < to ? { from, to } : null;
}

/**
 * Finds the parts of the target that no covered range covers, in order.
 * @param {Range[]} covered
 * @param {Range} target
 * @returns {Range[]} empty when the target is fully covered
 * @example gaps([{ from: 0, to: 500 }, { from: 700, to: 900 }], { from: 0, to: 900 })
 * // [{ from: 500, to: 700 }]
 */
export function gaps(covered, target) {
  return subtract([target], covered);
}

/**
 * Finds the parts of the ranges that no removed range covers. Both lists are merged first,
 * then walked once from left to right.
 * @param {Range[]} ranges
 * @param {Range[]} removeRanges
 * @returns {Range[]}
 * @example subtract([{ from: 0, to: 900 }], [{ from: 300, to: 500 }])
 * // [{ from: 0, to: 300 }, { from: 500, to: 900 }]
 */
export function subtract(ranges, removeRanges) {
  const removals = merge(removeRanges);
  const pieces = [];
  let next = 0;

  for (const { from, to } of merge(ranges)) {
    while (next < removals.length && removals[next].to <= from) next += 1;

    let cursor = from;
    for (let i = next; i < removals.length && removals[i].from < to; i += 1) {
      pieces.push({ from: cursor, to: removals[i].from });
      cursor = removals[i].to;
    }
    pieces.push({ from: cursor, to });
  }
  return normalize(pieces);
}

/**
 * Adds up the lengths in metres, counting overlaps once.
 * @param {Range[]} ranges
 * @returns {number}
 * @example totalLength([{ from: 0, to: 500 }, { from: 300, to: 800 }]) // 800
 */
export function totalLength(ranges) {
  return merge(ranges).reduce((sum, { from, to }) => sum + to - from, 0);
}

/**
 * Checks if two ranges share any metre. Touching ranges do not.
 * @param {Range} a
 * @param {Range} b
 * @returns {boolean}
 * @example intersects({ from: 0, to: 500 }, { from: 500, to: 700 }) // false
 */
export function intersects(a, b) {
  return clip(a, b) !== null;
}

/**
 * Checks if the inner range lies fully inside the outer one. An empty inner range does not.
 * @param {Range} outer
 * @param {Range} inner
 * @returns {boolean}
 * @example contains({ from: 0, to: 500 }, { from: 100, to: 500 }) // true
 */
export function contains(outer, inner) {
  return inner.from < inner.to && outer.from <= inner.from && inner.to <= outer.to;
}

/**
 * Splits a range at every point strictly inside it. Other points are ignored.
 * @param {Range} range
 * @param {number[]} points in any order, duplicates allowed
 * @returns {Range[]}
 * @example splitAt({ from: 0, to: 900 }, [300]) // [{ from: 0, to: 300 }, { from: 300, to: 900 }]
 */
export function splitAt(range, points) {
  const inside = points.filter((point) => range.from < point && point < range.to);
  const edges = [range.from, ...inside.sort((a, b) => a - b), range.to];
  return normalize(edges.slice(1).map((to, i) => ({ from: edges[i], to })));
}
