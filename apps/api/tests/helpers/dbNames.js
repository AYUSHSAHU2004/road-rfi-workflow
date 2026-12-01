/** Migrated once by globalSetup, then only copied. Nothing may stay connected to it. */
export const TEMPLATE_DB = 'rfi_template';

/** Each Jest worker has its own database, so test files can run in parallel. */
export const workerDb = () => `rfi_test_${process.env.JEST_WORKER_ID}`;

/** Returns the connection URL of one database on the test server. */
export function databaseUrl(name) {
  const url = new URL(process.env.TEST_SERVER_URL);
  url.pathname = `/${name}`;
  return url.href;
}
