import { fileURLToPath } from 'node:url';
import { config } from './src/config.js';

const CONNECT_TIMEOUT_MS = 5000;

/** Absolute paths, so migrations run the same from any working directory. */
const dbDirectory = (name) => fileURLToPath(new URL(`./src/db/${name}`, import.meta.url));

export default {
  client: 'pg',
  connection: config.DATABASE_URL,
  pool: { min: 0, max: 10 },
  acquireConnectionTimeout: CONNECT_TIMEOUT_MS,
  migrations: { directory: dbDirectory('migrations'), loadExtensions: ['.js'] },
  seeds: { directory: dbDirectory('seeds'), loadExtensions: ['.js'] },
};
