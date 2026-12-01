const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const METRES_PER_KM = 1000;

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
function istParts(iso) {
  const parts = IST_FORMAT.formatToParts(new Date(iso));
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

/**
 * Formats a UTC time as an IST date, for example "05 Mar 2026".
 * @param {string} iso
 */
export function formatDateIST(iso) {
  const { day, month, year } = istParts(iso);
  return `${day} ${month} ${year}`;
}

/**
 * Formats a UTC time as IST date and time, for example "05 Mar 2026, 14:30 IST".
 * @param {string} iso
 */
export function formatDateTimeIST(iso) {
  const { hour, minute } = istParts(iso);
  return `${formatDateIST(iso)}, ${hour}:${minute} IST`;
}

/**
 * Formats how long ago a time was: "2 d 4 h", "4 h 10 min" or "10 min".
 * A time in the future (clock difference) counts as "0 min".
 * @param {string} iso
 * @param {Date} [now]
 */
export function formatAge(iso, now = new Date()) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso)) / MINUTE_MS));
  const days = Math.floor(minutes / MINUTES_PER_DAY);
  const hours = Math.floor((minutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR);

  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes % MINUTES_PER_HOUR} min`;
  return `${minutes} min`;
}

/**
 * Formats metres as kilometres, for example "0.300 km".
 * @param {number} metres
 */
export function formatKm(metres) {
  return `${(metres / METRES_PER_KM).toFixed(3)} km`;
}
