import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';

// The config is read once on import, so the mode must be set before the app is loaded.
process.env.DEMO_MODE = 'true';
const { createApp } = await import('../../src/app.js');
const { db } = await import('../../src/db/knex.js');
const { seedDatabase } = await import('../../src/db/seedHelpers.js');
const { UPLOAD_DIR } = await import('../../src/modules/attachments/storage.js');
const { bearer } = await import('../helpers/auth.js');
const { closeDb, resetDb } = await import('../helpers/testDb.js');

const app = createApp();

let admin;

const userOf = (login) =>
  db('users')
    .where({ email: `${login}@demo.com` })
    .first();
const reset = (user = admin, body = { confirm: 'RESET' }) =>
  request(app).post('/api/v1/admin/reset-demo').set('Authorization', bearer(user)).send(body);

/** What is seeded, without ids and times. */
async function snapshot() {
  const rfis = await db('rfis')
    .orderBy('id')
    .select('id', 'rfi_no', 'revision', 'status', 'ch_from', 'ch_to');
  const tables = ['users', 'companies', 'packages', 'layers', 'monthly_plans', 'audit_log'];
  const counts = await Promise.all(tables.map((table) => db(table).count().first()));
  return { rfis, counts };
}

beforeEach(async () => {
  await resetDb();
  await seedDatabase(db);
  admin = await userOf('admin');
});

afterAll(closeDb);

test('restores the seeded state and deletes everything else', async () => {
  const before = await snapshot();
  await db('rfis').where('ch_from', 10000).update({ status: 'REJECTED' });
  await db('companies').insert({ name: 'Added later', type: 'CLIENT' });
  await db('audit_log').insert({ entity: 'rfi', entity_id: '1', action: 'CREATE' });
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(join(UPLOAD_DIR, 'old.pdf'), 'x');

  expect((await reset()).status).toBe(204);

  expect(await snapshot()).toEqual(before);
  expect(await readdir(UPLOAD_DIR)).toEqual([]);
  const panel = await db('rfis')
    .where('rfi_no', 'like', 'PKG-1/GSB/%')
    .whereBetween('ch_from', [10000, 11000])
    .orderBy('ch_from')
    .select('ch_from', 'ch_to', 'status');
  expect(panel).toEqual([
    { ch_from: 10000, ch_to: 10500, status: 'APPROVED' },
    { ch_from: 10700, ch_to: 11000, status: 'APPROVED' },
  ]);
});

test('everything works afterwards: login, the same token, overlap rule and audit protection', async () => {
  await reset();

  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'contractor1@demo.com', password: 'demo123' });
  expect(login.status).toBe(200);
  expect((await request(app).get('/api/v1/me').set('Authorization', bearer(admin))).status).toBe(
    200,
  );
  await expect(db('audit_log').del()).rejects.toThrow('audit_log is append-only');
  const [approved] = await db('rfis').where({ status: 'APPROVED' });
  const copy = { ...approved, id: undefined, ch_range: undefined };
  await expect(db('rfis').insert({ ...copy, rfi_no: 'X/1' })).rejects.toThrow(
    'rfis_no_overlap_live',
  );
  expect(await db.migrate.currentVersion()).toBe('015');
});

test('can run again, also twice at once, while others read', async () => {
  const read = (path) => request(app).get(`/api/v1${path}`).set('Authorization', bearer(admin));
  const paths = ['/rfis', '/packages/1/stuck', '/plans', '/admin/users', '/packages', '/rfis/1'];
  // Two resets and six reads fit the pool of 10 connections; more would test the pool size.
  const reads = paths.map((path) => read(path));
  const results = await Promise.all([reset(), reset(), ...reads]);

  expect(results.map(({ status }) => status)).toEqual([204, 204, ...reads.map(() => 200)]);
  expect((await db('rfis').count().first()).count).toBe(84);
  const { rows } = await db.raw(
    'SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()',
  );
  expect(rows[0].deadlocks).toBe(0);
});

test('keeps the old data when it fails half-way', async () => {
  const before = await snapshot();
  // Makes the first migration that creates a table fail, after the schema was dropped.
  await db.raw(`
    CREATE SCHEMA keep;
    CREATE FUNCTION keep.fail() RETURNS event_trigger AS $$
    BEGIN RAISE EXCEPTION 'no new tables'; END; $$ LANGUAGE plpgsql;
    CREATE EVENT TRIGGER fail ON ddl_command_start WHEN TAG IN ('CREATE TABLE')
      EXECUTE FUNCTION keep.fail();`);

  expect((await reset()).status).toBe(500);

  await db.raw('DROP EVENT TRIGGER fail');
  expect(await snapshot()).toEqual(before);
});

test.each([[{}], [{ confirm: 'reset' }], [{ confirm: true }]])(
  'needs the confirmation: %j',
  async (body) => {
    const res = await reset(admin, body);
    expect([res.status, res.body.code]).toEqual([400, 'VALIDATION_ERROR']);
  },
);

test.each(['contractor1', 'engineer1', 'pm'])('is refused for %s', async (login) => {
  const res = await reset(await userOf(login));
  expect([res.status, res.body.code]).toEqual([403, 'FORBIDDEN_ROLE']);
});
