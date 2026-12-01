import { databaseUrl, workerDb } from './dbNames.js';

/** Points the app at this worker's database. Runs after setupEnv.js, before any test file. */
process.env.DATABASE_URL = databaseUrl(workerDb());
