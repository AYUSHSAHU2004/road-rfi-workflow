import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Fixed environment for tests, so they never depend on a developer's .env file. */
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://test:test@localhost:1/test',
  JWT_SECRET: 'test-secret',
  JWT_REFRESH_SECRET: 'test-refresh-secret',
  WEB_ORIGIN: 'http://localhost:3000',
  UPLOAD_DIR: join(tmpdir(), 'rfi-test-uploads', String(process.env.JEST_WORKER_ID)),
});
