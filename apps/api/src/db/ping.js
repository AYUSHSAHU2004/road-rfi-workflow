import { db } from './knex.js';

/** Used by docker-entrypoint.sh: exits with 0 when the database answers, otherwise 1. */
try {
  await db.raw('select 1');
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
