const BYTES = 16;

/**
 * A new random key for one click of a decision. The API runs a request with a key only once; a
 * retry of the same request (after a new login token) sends the same key and gets the same answer.
 * randomUUID needs https or localhost, so other addresses get random hex instead.
 * @returns {string}
 */
export function newIdempotencyKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Headers of a decision request. */
export const decisionHeaders = () => ({ 'Idempotency-Key': newIdempotencyKey() });
