import { createApp } from './app.js';
import { logger } from './common/logger.js';
import { config } from './config.js';
import { db } from './db/knex.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

/** Logs an unrecoverable error and stops the process. */
function exitOnFatal(err, message) {
  logger.fatal({ err }, message);
  process.exit(1);
}

/** Reports a database that cannot be reached; the API keeps running and /health returns 503. */
async function checkDatabase() {
  try {
    await db.raw('select 1');
    logger.info('Database connected');
  } catch (err) {
    logger.error({ err }, 'Cannot reach the database. Check DATABASE_URL and that it is running.');
  }
}

/** Lets open requests finish, then closes the database pool and exits. */
function shutdown(server, signal) {
  logger.info({ signal }, 'Shutting down');
  setTimeout(() => exitOnFatal(undefined, 'Shutdown timed out'), SHUTDOWN_TIMEOUT_MS).unref();
  server.close(async () => {
    await db.destroy();
    process.exit(0);
  });
}

process.on('unhandledRejection', (err) => exitOnFatal(err, 'Unhandled rejection'));
process.on('uncaughtException', (err) => exitOnFatal(err, 'Uncaught exception'));

const server = createApp().listen(config.PORT, (err) => {
  if (err) {
    exitOnFatal(err, `Cannot listen on port ${config.PORT}`);
    return;
  }
  logger.info(`API listening on port ${config.PORT}`);
  checkDatabase();
});

process.once('SIGTERM', () => shutdown(server, 'SIGTERM'));
process.once('SIGINT', () => shutdown(server, 'SIGINT'));
