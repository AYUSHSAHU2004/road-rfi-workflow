import { PostgreSqlContainer } from '@testcontainers/postgresql';
import '../setupEnv.js';
import { databaseUrl, TEMPLATE_DB } from './dbNames.js';

/** Starts the one Postgres container of the test run and migrates the template database. */
export default async function globalSetup() {
  const container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase(TEMPLATE_DB)
    .start();
  globalThis.testDbContainer = container;

  process.env.TEST_SERVER_URL = container.getConnectionUri();
  process.env.DATABASE_URL = databaseUrl(TEMPLATE_DB);

  const { db } = await import('../../src/db/knex.js');
  await db.migrate.latest();
  await db.destroy();
}
