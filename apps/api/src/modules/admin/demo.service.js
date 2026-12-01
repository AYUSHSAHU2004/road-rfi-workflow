/**
 * DEMO ONLY. Puts the database back to the seeded state, which deletes everything, also the
 * append-only audit log. The route exists only with DEMO_MODE=true; never set it on a system whose
 * data matters.
 */
import { setTimeout as delay } from 'node:timers/promises';
import { logger } from '../../common/logger.js';
import { db } from '../../db/knex.js';
import { seedDatabase } from '../../db/seedHelpers.js';
import { removeAllFiles } from '../attachments/storage.js';

const RESET_LOCK = 160_016;
const LOCK_NOT_AVAILABLE = '55P03';
const MAX_ATTEMPTS = 100;
const RETRY_MS = 50;

/**
 * Locks every table at once. Fails when one is in use instead of waiting for it, because waiting
 * with some tables locked could block a request that needs several of them (a deadlock).
 */
async function lockAllTables(trx) {
  const tables = await trx('pg_tables').where({ schemaname: 'public' }).pluck('tablename');
  const names = tables.map((table) => `public."${table}"`).join(', ');
  await trx.raw(`LOCK TABLE ${names} IN ACCESS EXCLUSIVE MODE NOWAIT`);
}

/**
 * Drops the schema, migrates and seeds again, in one transaction: other requests wait for the new
 * tables, and if anything fails the old data stays. The triggers of audit_log refuse to delete its
 * rows, but not to drop it.
 */
function rebuildDatabase() {
  return db.transaction(async (trx) => {
    await trx.raw('SELECT pg_advisory_xact_lock(?)', [RESET_LOCK]);
    await lockAllTables(trx);
    await trx.raw('DROP SCHEMA public CASCADE');
    await trx.raw('CREATE SCHEMA public');
    await trx.migrate.latest();
    await seedDatabase(trx);
  });
}

/** Rebuilds the database as soon as no request is using a table. */
async function rebuildWhenFree(attempt = 1) {
  try {
    await rebuildDatabase();
  } catch (err) {
    if (err.code !== LOCK_NOT_AVAILABLE || attempt === MAX_ATTEMPTS) throw err;
    await delay(RETRY_MS);
    await rebuildWhenFree(attempt + 1);
  }
}

/**
 * Restores the seeded state and removes the uploaded files.
 * @param {object} user req.user
 */
export async function resetDemo(user) {
  logger.warn({ userId: user.id }, 'Demo reset: all data is replaced by the seeds');
  await rebuildWhenFree();
  await removeAllFiles();
}
