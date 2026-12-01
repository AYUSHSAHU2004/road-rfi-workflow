import { z } from 'zod';
import { AppError, badRequest, conflict } from './errors.js';
import { logger } from './logger.js';

const PG_ERRORS = {
  '23P01': () =>
    conflict(
      'OVERLAP',
      'Another RFI on this stretch was submitted at the same time. Refresh and check.',
    ),
  // A deadlock: Postgres cancelled this transaction, the other one goes on.
  '40P01': () =>
    conflict(
      'CONCURRENT_CHANGE',
      'Someone else changed the same data at the same time. Refresh and try again.',
    ),
  // A NUL character, which Postgres cannot store in text.
  22021: () => badRequest('INVALID_TEXT', 'The text contains a character that is not allowed'),
  23505: () => conflict('DUPLICATE', 'A record with the same value already exists'),
};

const BODY_ERRORS = {
  'entity.parse.failed': () => badRequest('INVALID_JSON', 'Request body is not valid JSON'),
  'entity.too.large': () => new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large'),
};

/**
 * Turns Zod issues into a validation error with one entry per invalid field.
 * @param {z.ZodError} err
 */
function fromZodError(err) {
  const fields = err.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
  return badRequest('VALIDATION_ERROR', 'Request validation failed', { fields });
}

/**
 * True for malformed requests that Express or its body parser rejected with a 4xx.
 * @param {Error & { expose?: boolean, status?: number }} err
 */
function isBadHttpRequest(err) {
  const isClientStatus = err.status >= 400 && err.status < 500;
  return isClientStatus && (err.expose === true || err instanceof URIError);
}

/**
 * Maps any thrown value to the AppError that is safe to send to the client.
 * @param {unknown} err
 * @returns {AppError}
 */
export function toAppError(err) {
  if (err instanceof AppError) return err;
  if (err instanceof z.ZodError) return fromZodError(err);
  if (Object.hasOwn(PG_ERRORS, err?.code)) return PG_ERRORS[err.code]();
  if (Object.hasOwn(BODY_ERRORS, err?.type)) return BODY_ERRORS[err.type]();
  if (err instanceof Error && isBadHttpRequest(err)) {
    return new AppError(err.status, 'BAD_REQUEST', 'The request could not be read');
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again later.');
}

/** Express error middleware: always answers with { code, message, details }. */
export function errorHandler(err, req, res, next) {
  const appError = toAppError(err);
  if (appError.status >= 500) logger.error({ err, reqId: req.id }, 'Request failed');
  if (res.headersSent) {
    next(err);
    return;
  }
  const { status, code, message, details } = appError;
  res.status(status).json({ code, message, details });
}
