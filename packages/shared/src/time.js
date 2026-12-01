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
