import { createApp } from './app.js';
import { createShutdown, waitForDatabase } from './common/lifecycle.js';
import { logger } from './common/logger.js';
import { config } from './config.js';
import { db } from './db/knex.js';

/** Logs an unrecoverable error and stops the process. */
function exitOnFatal(err, message) {
  logger.fatal({ err }, message);
  process.exit(1);
}

process.on('unhandledRejection', (err) => exitOnFatal(err, 'Unhandled rejection'));
process.on('uncaughtException', (err) => exitOnFatal(err, 'Uncaught exception'));

const server = createApp().listen(config.PORT, (err) => {
  if (err) {
    exitOnFatal(err, `Cannot listen on port ${config.PORT}`);
    return;
  }
  logger.info(`API listening on port ${config.PORT}`);
  waitForDatabase({ db, logger, attempts: config.DB_CONNECT_ATTEMPTS });
});

const shutdown = createShutdown({ server, db, logger });
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
