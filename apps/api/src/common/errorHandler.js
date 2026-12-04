import { z } from 'zod';
import { AppError, badRequest, conflict, validationError } from './errors.js';
import { logger } from './logger.js';

/** What is already taken, by the constraint that refuses it. */
const UNIQUE_MESSAGES = {
  companies_name_unique: 'A company with this name already exists',
  packages_code_unique: 'A package with this code already exists',
  layers_code_unique: 'A layer with this code already exists',
  users_email_unique: 'A user with this email already exists',
};

const concurrentChange = () =>
  conflict(
    'CONCURRENT_CHANGE',
    'Someone else changed the same data at the same time. Refresh and try again.',
  );

const PG_ERRORS = {
  '23P01': () =>
    conflict(
      'OVERLAP',
      'Another RFI on this stretch was submitted at the same time. Refresh and check.',
    ),
  // A deadlock: Postgres cancelled this transaction, the other one goes on.
  '40P01': concurrentChange,
  // A table that stays in use, so it cannot be locked.
  '55P03': concurrentChange,
  // A NUL character, which Postgres cannot store in text.
  22021: () => badRequest('INVALID_TEXT', 'The text contains a character that is not allowed'),
  23505: ({ constraint }) =>
    conflict(
      'DUPLICATE',
      UNIQUE_MESSAGES[constraint] ?? 'A record with the same value already exists',
    ),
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
  const fields = err.issues.flatMap((issue) => {
    const parent = issue.path.join('.');
    if (issue.code !== 'unrecognized_keys') return [{ field: parent, message: issue.message }];
    return issue.keys.map((key) => ({
      field: parent ? `${parent}.${key}` : key,
      message: 'is not a known field',
    }));
  });
  return validationError(fields);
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
  if (Object.hasOwn(PG_ERRORS, err?.code)) return PG_ERRORS[err.code](err);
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
