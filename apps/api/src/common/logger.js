import { createRequire } from 'node:module';
import pino from 'pino';
import { config } from '../config.js';

const SECRET_HEADERS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
];

/** Returns the pino-pretty transport in development if it is installed, otherwise undefined. */
function prettyTransport() {
  if (config.NODE_ENV !== 'development') return undefined;
  try {
    createRequire(import.meta.url).resolve('pino-pretty');
    return { target: 'pino-pretty' };
  } catch {
    return undefined;
  }
}

/** Application logger. Silent in tests; never logs tokens or cookies. */
export const logger = pino({
  level: config.NODE_ENV === 'test' ? 'silent' : 'info',
  redact: SECRET_HEADERS,
  transport: prettyTransport(),
});
