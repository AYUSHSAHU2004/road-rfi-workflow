/** An expected error that is sent to the client as { code, message, details }. */
export class AppError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} code machine-readable code, e.g. "STALE_RFI"
   * @param {string} message human-readable message
   * @param {object} [details] extra data for the client
   */
  constructor(status, code, message, details = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Builds a helper that creates AppErrors with a fixed status.
 * @param {number} status
 * @returns {(code: string, message: string, details?: object) => AppError}
 */
const withStatus = (status) => (code, message, details) =>
  new AppError(status, code, message, details);

export const badRequest = withStatus(400);
export const unauthorized = withStatus(401);
export const forbidden = withStatus(403);
export const notFound = withStatus(404);
export const conflict = withStatus(409);
export const unprocessable = withStatus(422);

/**
 * Builds the 400 for invalid input.
 * @param {Array<{ field: string, message: string }>} fields
 */
export const validationError = (fields) =>
  badRequest('VALIDATION_ERROR', 'Request validation failed', { fields });
