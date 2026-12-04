import { fileURLToPath } from 'node:url';
import { logger } from './src/common/logger.js';
import { config } from './src/config.js';

const CONNECT_TIMEOUT_MS = 5000;

/** Absolute paths, so migrations run the same from any working directory. */
const dbDirectory = (name) => fileURLToPath(new URL(`./src/db/${name}`, import.meta.url));

export default {
  client: 'pg',
  connection: config.DATABASE_URL,
  pool: { min: 0, max: 10 },
  acquireConnectionTimeout: CONNECT_TIMEOUT_MS,
  // Knex's own warnings go into the JSON log instead of plain text on stderr.
  log: {
    warn: (message) => logger.warn({ source: 'knex' }, String(message)),
    error: (message) => logger.error({ source: 'knex' }, String(message)),
    deprecate: (message) => logger.warn({ source: 'knex' }, String(message)),
    debug: (message) => logger.debug({ source: 'knex' }, String(message)),
  },
  migrations: { directory: dbDirectory('migrations'), loadExtensions: ['.js'] },
  seeds: { directory: dbDirectory('seeds'), loadExtensions: ['.js'] },
};
