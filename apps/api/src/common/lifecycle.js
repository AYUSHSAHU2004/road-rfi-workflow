import { setTimeout as delay } from 'node:timers/promises';

const RETRY_DELAY_MS = 2000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

/**
 * Tries to reach the database a few times at startup, logging each failed try. Gives up quietly:
 * the API keeps running and /health answers 503 until the database is back.
 * @param {{
 *   db: { raw: (sql: string) => Promise<unknown> },
 *   logger: import('pino').Logger,
 *   attempts: number,
 *   delayMs?: number,
 *   sleep?: (ms: number) => Promise<unknown>,
 * }} options
 * @returns {Promise<boolean>} true once connected
 */
export async function waitForDatabase({
  db,
  logger,
  attempts,
  delayMs = RETRY_DELAY_MS,
  sleep = delay,
}) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await db.raw('select 1');
      logger.info({ attempt }, 'Database connected');
      return true;
    } catch (err) {
      const isLast = attempt === attempts;
      logger.warn(
        { attempt, attempts, err: err.message },
        isLast
          ? 'Cannot reach the database; giving up for now. Check DATABASE_URL and that it is running.'
          : `Cannot reach the database (try ${attempt} of ${attempts}); trying again in ${delayMs / 1000} s`,
      );
      if (!isLast) await sleep(delayMs);
    }
  }
  return false;
}

/**
 * Builds the shutdown handler: stops taking new connections, lets requests in progress finish,
 * then closes the database pool and exits with 0. Exits with 1 when that takes too long.
 * @param {{
 *   server: import('node:http').Server,
 *   db: { destroy: () => Promise<unknown> },
 *   logger: import('pino').Logger,
 *   exit?: (code: number) => void,
 *   timeoutMs?: number,
 * }} options
 * @returns {(signal: string) => void}
 */
export function createShutdown({
  server,
  db,
  logger,
  exit = process.exit,
  timeoutMs = SHUTDOWN_TIMEOUT_MS,
}) {
  return (signal) => {
    logger.info({ signal }, 'Shutting down: finishing open requests');
    const timer = setTimeout(() => {
      logger.fatal('Shutdown timed out');
      exit(1);
    }, timeoutMs);
    timer.unref();
    server.close(async () => {
      await db.destroy();
      clearTimeout(timer);
      logger.info('Requests finished, database pool closed');
      exit(0);
    });
    // Keep-alive connections without a request would keep close() waiting.
    server.closeIdleConnections?.();
  };
}
