const DAY_MS = 24 * 3_600_000;
const IST_OFFSET_MS = 5.5 * 3_600_000;

const IST_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Splits a time into its IST parts: { day, month, year, hour, minute }. */
function istParts(time) {
  const parts = IST_FORMAT.formatToParts(new Date(time));
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

/**
 * Formats a time as an IST date.
 * @param {string | Date} time
 * @example formatDateIST('2026-03-05T09:00:00Z') // '05 Mar 2026'
 */
export function formatDateIST(time) {
  const { day, month, year } = istParts(time);
  return `${day} ${month} ${year}`;
}

/**
 * Formats a time as IST date and time.
 * @param {string | Date} time
 * @example formatDateTimeIST('2026-03-05T09:00:00Z') // '05 Mar 2026, 14:30 IST'
 */
export function formatDateTimeIST(time) {
  const { hour, minute } = istParts(time);
  return `${formatDateIST(time)}, ${hour}:${minute} IST`;
}

/**
 * Returns the moment an IST day is over, which is the start of the next one.
 * @param {string} date "YYYY-MM-DD"
 * @returns {Date}
 * @example endOfDayIST('2026-03-05').toISOString() // '2026-03-05T18:30:00.000Z'
 */
export function endOfDayIST(date) {
  return new Date(new Date(`${date}T00:00:00+05:30`).getTime() + DAY_MS);
}

/**
 * Returns the IST day of a time.
 * @param {string | Date} time
 * @returns {string} "YYYY-MM-DD"
 * @example toDateIST('2026-03-05T18:30:00Z') // '2026-03-06'
 */
export function toDateIST(time) {
  return new Date(new Date(time).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Returns the moment an IST day begins.
 * @param {string} date "YYYY-MM-DD"
 * @returns {Date}
 * @example startOfDayIST('2026-03-05').toISOString() // '2026-03-04T18:30:00.000Z'
 */
export function startOfDayIST(date) {
  return new Date(endOfDayIST(date).getTime() - DAY_MS);
}

/**
 * Returns the moment the IST week of a time began, which is Monday 00:00.
 * @param {string | Date} time
 * @returns {Date}
 * @example startOfWeekIST('2026-03-05T09:00:00Z').toISOString() // '2026-03-01T18:30:00.000Z'
 */
export function startOfWeekIST(time) {
  const today = toDateIST(time);
  const daysSinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  return new Date(startOfDayIST(today).getTime() - daysSinceMonday * DAY_MS);
}
