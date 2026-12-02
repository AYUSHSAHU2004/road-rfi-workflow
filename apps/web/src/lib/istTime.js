import { toDateIST } from '@rfi/shared';

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 24 * 3_600_000;
const INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * Text for an input of type datetime-local that shows a moment in IST, whatever the time zone of
 * the browser is.
 * @param {Date | string} time
 * @example toIstInput('2026-03-05T04:30:00Z') // '2026-03-05T10:00'
 */
export function toIstInput(time) {
  return new Date(new Date(time).getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/**
 * Reads the text of a datetime-local input as an IST time.
 * @param {string} text "YYYY-MM-DDTHH:mm"
 * @returns {Date | null} null when empty or not valid
 */
export function fromIstInput(text) {
  if (!INPUT_PATTERN.test(text)) return null;
  const time = new Date(`${text}:00+05:30`);
  return Number.isNaN(time.getTime()) ? null : time;
}

/** Tomorrow at a full hour, in IST, as text for a datetime-local input. */
export function tomorrowAtIST(hour, now = new Date()) {
  const tomorrow = toDateIST(new Date(now.getTime() + DAY_MS));
  return `${tomorrow}T${String(hour).padStart(2, '0')}:00`;
}
