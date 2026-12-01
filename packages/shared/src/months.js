import { endOfDayIST } from './time.js';

const MONTHS_PER_YEAR = 12;

/** Counts months from year 0, so months can be compared and added. */
function toIndex(month) {
  const [year, number] = month.split('-').map(Number);
  return year * MONTHS_PER_YEAR + number - 1;
}

function fromIndex(index) {
  const year = String(Math.floor(index / MONTHS_PER_YEAR)).padStart(4, '0');
  const number = String((index % MONTHS_PER_YEAR) + 1).padStart(2, '0');
  return `${year}-${number}`;
}

/**
 * Returns the month of a date.
 * @param {string} date "YYYY-MM-DD"
 * @example monthOf('2026-03-05') // '2026-03'
 */
export function monthOf(date) {
  return date.slice(0, 7);
}

/**
 * Moves a month forward, or back with a negative number.
 * @param {string} month "YYYY-MM"
 * @param {number} count
 * @example addMonths('2026-11', 2) // '2027-01'
 */
export function addMonths(month, count) {
  return fromIndex(toIndex(month) + count);
}

/**
 * Lists all months from the first to the last, both included.
 * @param {string} first "YYYY-MM"
 * @param {string} last "YYYY-MM"
 * @returns {string[]} empty when last is before first
 * @example listMonths('2026-12', '2027-01') // ['2026-12', '2027-01']
 */
export function listMonths(first, last) {
  const count = Math.max(0, toIndex(last) - toIndex(first) + 1);
  return Array.from({ length: count }, (_, i) => addMonths(first, i));
}

/**
 * Returns the number of days of a month.
 * @param {string} month "YYYY-MM"
 * @example daysInMonth('2028-02') // 29
 */
export function daysInMonth(month) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}

/**
 * Returns the moment a month is over in IST, which is the start of the next one.
 * @param {string} month "YYYY-MM"
 * @returns {Date}
 * @example endOfMonthIST('2026-03').toISOString() // '2026-03-31T18:30:00.000Z'
 */
export function endOfMonthIST(month) {
  return endOfDayIST(`${month}-${daysInMonth(month)}`);
}
