/**
 * Idempotency-Key for the decision endpoints. The first request with a key runs and its answer is
 * stored; a repeat with the same key (a retry after a lost answer, a double click) gets the stored
 * answer and changes nothing. Keys belong to one user and one route; they expire after 24 hours.
 *
 * Answers with 5xx are not stored, so the request can be tried again with the same key. A row that
 * has no answer yet belongs to a request still running; after a minute it counts as abandoned (the
 * process stopped) and the next request with the key runs.
 */
import { db } from '../db/knex.js';
import { clock } from './clock.js';
import { badRequest, conflict, unprocessable } from './errors.js';
import { logger } from './logger.js';

export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
const KEY_PATTERN = /^[\w-]{8,100}$/;
const KEY_TTL_MS = 24 * 3_600_000;
const ABANDONED_MS = 60_000;

const keys = (trx = db) => trx('idempotency_keys');
const ago = (ms) => new Date(clock.now().getTime() - ms);

/** Stores the answer of the request that owns the row; a 5xx frees the key instead. */
async function storeAnswer(id, status, body) {
  if (status >= 500) {
    await keys().where({ id }).del();
    return;
  }
  await keys()
    .where({ id })
    .update({ status_code: status, response_body: JSON.stringify(body ?? null) });
}

/** Lets the response be stored before it is sent, so a quick repeat already finds it. */
function captureAnswer(res, id) {
  const send = res.json.bind(res);
  res.json = (body) => {
    storeAnswer(id, res.statusCode, body)
      .catch((err) => logger.error({ err, idempotencyKeyId: id }, 'Cannot store the answer'))
      .finally(() => send(body));
    return res;
  };
}

/** Claims the key for this request. @returns {Promise<number | null>} row id, null if taken */
async function claim(key, userId, route) {
  const [row] = await keys()
    .insert({ key, user_id: userId, route, created_at: clock.now() })
    .onConflict(['key', 'user_id'])
    .ignore()
    .returning('id');
  return row?.id ?? null;
}

/** Takes over the row of an abandoned request. @returns {Promise<number | null>} */
async function takeOverAbandoned(row) {
  const [taken] = await keys()
    .where({ id: row.id, status_code: null })
    .where('created_at', '<', ago(ABANDONED_MS))
    .update({ created_at: clock.now() })
    .returning('id');
  return taken?.id ?? null;
}

/**
 * Middleware for the decision routes, after login and validation. Without the header the request
 * runs as always.
 * @throws {import('./errors.js').AppError} 400 for a malformed key, 422 for a key used on another
 *   route, 409 while the first request with the key is still running
 */
export async function idempotent(req, res, next) {
  const key = req.get(IDEMPOTENCY_HEADER);
  if (key === undefined) {
    next();
    return;
  }
  if (!KEY_PATTERN.test(key)) {
    throw badRequest(
      'INVALID_IDEMPOTENCY_KEY',
      `${IDEMPOTENCY_HEADER} must be 8 to 100 letters, digits, - or _`,
    );
  }
  await keys().where('created_at', '<', ago(KEY_TTL_MS)).del();

  const route = `${req.method} ${req.originalUrl}`;
  const userId = req.user.id;
  let id = await claim(key, userId, route);
  if (id === null) {
    const row = await keys().where({ key, user_id: userId }).first();
    if (row.route !== route) {
      throw unprocessable(
        'IDEMPOTENCY_KEY_REUSED',
        `This ${IDEMPOTENCY_HEADER} was already used for ${row.route}`,
      );
    }
    if (row.status_code !== null) {
      res.set('Idempotent-Replayed', 'true');
      res.status(row.status_code).json(row.response_body);
      return;
    }
    id = await takeOverAbandoned(row);
    if (id === null) {
      throw conflict('REQUEST_IN_PROGRESS', 'The same request is still running. Try again soon.');
    }
  }
  captureAnswer(res, id);
  next();
}
