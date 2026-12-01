const METRES_PER_KM = 1000;
const METRE_DIGITS = 3;
const CHAINAGE_PATTERN = /^(\d{1,3})\+(\d{3})$/;

/** Thrown when a text is not a valid chainage. */
export class ChainageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ChainageError';
    this.code = 'INVALID_CHAINAGE';
  }
}

/** Returns the regex match of a chainage text, or null when it is not valid. */
function matchChainage(text) {
  return typeof text === 'string' ? text.trim().match(CHAINAGE_PATTERN) : null;
}

/**
 * Converts a km+m text to integer metres. Surrounding spaces are ignored.
 * @param {string} text
 * @returns {number}
 * @throws {ChainageError} when the text is not a valid chainage
 * @example parseChainage('12+030') // 12030
 */
export function parseChainage(text) {
  const match = matchChainage(text);
  if (!match) {
    throw new ChainageError(
      `Invalid chainage "${String(text ?? '')}": use km+m with exactly 3 metre digits, like 12+030`,
    );
  }
  const [, km, metres] = match;
  return Number(km) * METRES_PER_KM + Number(metres);
}

/**
 * Converts integer metres to a km+m text.
 * @param {number} metres
 * @returns {string}
 * @throws {RangeError} when metres is negative or not an integer
 * @example formatChainage(12030) // '12+030'
 */
export function formatChainage(metres) {
  if (!Number.isInteger(metres) || metres < 0) {
    throw new RangeError(`Chainage must be a non-negative integer, got ${String(metres)}`);
  }
  const km = Math.floor(metres / METRES_PER_KM);
  const rest = String(metres % METRES_PER_KM).padStart(METRE_DIGITS, '0');
  return `${km}+${rest}`;
}

/**
 * Formats a range for messages and labels.
 * @param {{ from: number, to: number }} range
 * @returns {string}
 * @example formatRange({ from: 10500, to: 10700 }) // '10+500 to 10+700'
 */
export function formatRange({ from, to }) {
  return `${formatChainage(from)} to ${formatChainage(to)}`;
}

/**
 * Checks a chainage text without throwing, for UI inputs.
 * @param {unknown} text
 * @returns {boolean}
 * @example isValidChainage('12+30') // false
 */
export function isValidChainage(text) {
  return matchChainage(text) !== null;
}
