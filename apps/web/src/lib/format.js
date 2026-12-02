export { formatDateIST, formatDateTimeIST } from '@rfi/shared';

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const METRES_PER_KM = 1000;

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
 * Formats kilometres with three decimals, for example "3.250 km".
 * @param {number} km
 */
export const formatKmValue = (km) => formatKm(Math.round(km * METRES_PER_KM));

/**
 * Formats metres as kilometres, for example "0.300 km".
 * @param {number} metres
 */
export function formatKm(metres) {
  return `${(metres / METRES_PER_KM).toFixed(3)} km`;
}
