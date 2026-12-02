import { formatChainage, isValidChainage, parseChainage } from '../../lib/chainage.js';
import { windowLength, ZOOM_LEVELS } from './stripScale.js';

const FOCUS_PATTERN = /^([A-Z0-9-]+):(\d+\+\d{3})-(\d+\+\d{3})$/;

/**
 * Text of a stretch for the address, for example "GSB:0+000-3+000".
 * @param {{ layer: string, from: number, to: number }} focus
 */
export const focusParam = ({ layer, from, to }) =>
  `${layer}:${formatChainage(from)}-${formatChainage(to)}`;

/**
 * Reads a stretch of the address; anything else is no stretch.
 * @param {string | null} text
 * @returns {{ layer: string, from: number, to: number } | null}
 */
export function readFocus(text) {
  const match = text?.match(FOCUS_PATTERN);
  if (!match || !isValidChainage(match[2]) || !isValidChainage(match[3])) return null;
  const [from, to] = [parseChainage(match[2]), parseChainage(match[3])];
  return from < to ? { layer: match[1], from, to } : null;
}

/**
 * The closest zoom that shows the whole stretch, and the start of a window with it in the middle,
 * kept inside the package.
 * @param {{ from: number, to: number }} focus
 * @param {{ from: number, to: number }} bounds
 * @returns {{ zoom: object, start: number }}
 */
export function zoomTo(focus, bounds) {
  const fitting = [...ZOOM_LEVELS]
    .reverse()
    .find((zoom) => windowLength(zoom, bounds) >= focus.to - focus.from);
  const zoom = fitting ?? ZOOM_LEVELS[0];
  const middle = (focus.from + focus.to) / 2;
  const length = windowLength(zoom, bounds);
  const start = Math.round(middle - length / 2);
  return { zoom, start: Math.min(Math.max(start, bounds.from), bounds.to - length) };
}
