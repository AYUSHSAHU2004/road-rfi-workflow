import { randomUUID } from 'node:crypto';

const SAFE_REQUEST_ID = /^[\w.-]{1,128}$/;

/** Sets req.id from X-Request-Id (or a new UUID) and echoes it in the response. */
export function requestId(req, res, next) {
  const incoming = req.get('X-Request-Id') ?? '';
  req.id = SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.set('X-Request-Id', req.id);
  next();
}
