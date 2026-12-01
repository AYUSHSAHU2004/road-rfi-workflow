/**
 * Clean databases for integration tests.
 *
 * audit_log cannot be emptied (its triggers also refuse TRUNCATE), so tests never clean tables.
 * Instead globalSetup migrates one template database, and resetDb() replaces the worker's database
 * with a fresh copy of it. A copy takes well under a second and is always exactly the migrated
 * schema, without rows. Transactions that are rolled back were not chosen, because tests of
 * concurrent requests need several real connections.
 *
 * Every integration test file starts with:
 *   beforeAll(resetDb);   // or beforeEach(resetDb) when tests must not see each other's rows
 *   afterAll(closeDb);
 */
import pg from 'pg';
import { db } from '../../src/db/knex.js';
import { databaseUrl, TEMPLATE_DB, workerDb } from './dbNames.js';

/** Runs statements on the server outside the worker's database. */
async function runOnServer(statements) {
  const client = new pg.Client({ connectionString: databaseUrl('postgres') });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
}

/** Closes the app's database connections. */
export async function closeDb() {
  await db.destroy();
}

/** Gives this worker a fresh, migrated database without rows. */
export async function resetDb() {
  await db.destroy();
  await runOnServer([
    `DROP DATABASE IF EXISTS ${workerDb()} WITH (FORCE)`,
    `CREATE DATABASE ${workerDb()} TEMPLATE ${TEMPLATE_DB}`,
  ]);
  db.initialize();
}
