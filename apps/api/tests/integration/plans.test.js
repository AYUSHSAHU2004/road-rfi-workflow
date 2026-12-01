import { LAYERS } from '@rfi/shared';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clock } from '../../src/common/clock.js';
import { db } from '../../src/db/knex.js';
import { bearer } from '../helpers/auth.js';
import { assignUserToPackage, getLayer, makePackage, makeUser } from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const NOW = new Date('2026-09-10T06:00:00Z');
const HEADER = 'package,layer,month,planned_km';

const app = createApp();

let pkg;
let otherPkg;
let pm;

const csv = (...lines) => [HEADER, ...lines].join('\n');

/** Uploads a CSV text as a file. */
const uploadCsv = (text, user = pm, field = 'file') =>
  request(app)
    .post('/api/v1/plans/upload')
    .set('Authorization', bearer(user))
    .attach(field, Buffer.from(text), { filename: 'plan.csv', contentType: 'text/csv' });

const uploadJson = (body, user = pm) =>
  request(app).post('/api/v1/plans/upload').set('Authorization', bearer(user)).send(body);

const list = (query = {}, user = pm) =>
  request(app).get('/api/v1/plans').query(query).set('Authorization', bearer(user));

/** Plan values as "layer month km", in a fixed order. */
async function storedPlans() {
  const rows = await db('monthly_plans')
    .join('layers', 'layers.id', 'monthly_plans.layer_id')
    .orderBy(['layers.seq', 'month'])
    .select('code', 'month', 'planned_km');
  return rows.map((row) => `${row.code} ${row.month} ${row.planned_km}`);
}

const auditRows = () => db('audit_log').where({ entity: 'plan' }).orderBy('id');
const errorOf = ({ status, body }) => [status, body.code];

beforeEach(async () => {
  await resetDb();
  clock.setNow(NOW);
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  pkg = await makePackage({ code: 'PKG-1' });
  otherPkg = await makePackage({ code: 'PKG-2' });
  pm = await makeUser({ name: 'Priya Menon', role: 'PM' });
  await assignUserToPackage(pm, pkg);
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('upload a CSV', () => {
  test('inserts the rows', async () => {
    const res = await uploadCsv(
      csv('PKG-1,GSB,2026-09,1.5', 'PKG-1,GSB,2026-10,2', 'PKG-1,EMB,2026-09,0'),
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ inserted: 3, updated: 0, unchanged: 0 });
    expect(await storedPlans()).toEqual([
      'EMB 2026-09-01 0',
      'GSB 2026-09-01 1.5',
      'GSB 2026-10-01 2',
    ]);
    expect(await db('monthly_plans').first()).toMatchObject({
      package_id: pkg.id,
      uploaded_by: pm.id,
      uploaded_at: NOW,
    });
  });

  test('audits each new value', async () => {
    await uploadCsv(csv('PKG-1,GSB,2026-09,1.5')).set('X-Request-Id', 'req-3');
    const { id } = await db('monthly_plans').first();
    const rows = await auditRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entity_id: String(id),
      action: 'CREATE',
      old_value: null,
      new_value: { package: 'PKG-1', layer: 'GSB', month: '2026-09', plannedKm: 1.5 },
      actor_id: pm.id,
      request_id: 'req-3',
    });
  });

  test('a second upload updates, inserts and leaves alone, and audits only changes', async () => {
    await uploadCsv(csv('PKG-1,GSB,2026-09,1.5', 'PKG-1,GSB,2026-10,2'));
    const admin = await makeUser({ role: 'ADMIN' });

    const res = await uploadCsv(
      csv('PKG-1,GSB,2026-09,1.75', 'PKG-1,GSB,2026-10,2.0', 'PKG-1,GSB,2026-11,3'),
      admin,
    );

    expect(res.body).toEqual({ inserted: 1, updated: 1, unchanged: 1 });
    expect(await storedPlans()).toEqual([
      'GSB 2026-09-01 1.75',
      'GSB 2026-10-01 2',
      'GSB 2026-11-01 3',
    ]);
    const changes = (await auditRows()).slice(2);
    expect(changes.map((row) => [row.action, row.field, row.old_value]).sort()).toEqual([
      ['CREATE', null, null],
      ['UPDATE', 'planned_km', 1.5],
    ]);
    expect(changes.find((row) => row.action === 'UPDATE').new_value).toBe(1.75);
    expect(changes.every((row) => row.actor_id === admin.id)).toBe(true);
    const uploaders = await db('monthly_plans').orderBy('month').pluck('uploaded_by');
    expect(uploaders).toEqual([admin.id, pm.id, admin.id]);
  });

  test('the same file again changes nothing', async () => {
    const text = csv('PKG-1,GSB,2026-09,1.5');
    await uploadCsv(text);
    expect((await uploadCsv(text)).body).toEqual({ inserted: 0, updated: 0, unchanged: 1 });
    expect(await auditRows()).toHaveLength(1);
  });

  test('one bad row refuses the whole file, with line numbers', async () => {
    const res = await uploadCsv(
      csv(
        'PKG-1,GSB,2026-09,1.5',
        'PKG-1,XYZ,2026-09,1',
        '',
        'PKG-9,GSB,2026-13,-1',
        'PKG-1,SG,2026-09',
      ),
    );

    expect(errorOf(res)).toEqual([422, 'PLAN_INVALID']);
    expect(res.body.message).toBe('3 rows have errors. Nothing was saved.');
    expect(res.body.details.rows).toEqual([
      { line: 3, errors: ["layer 'XYZ' does not exist"] },
      {
        line: 5,
        errors: [
          "package 'PKG-9' does not exist",
          "month '2026-13' is not a month like 2026-09",
          "planned_km '-1' is not a number from 0 to 99999.999 with at most 3 decimals",
        ],
      },
      { line: 6, errors: ['expected 4 columns, found 3'] },
    ]);
    expect(await storedPlans()).toEqual([]);
    expect(await auditRows()).toEqual([]);
  });

  test('a bad row also keeps existing values as they are', async () => {
    await uploadCsv(csv('PKG-1,GSB,2026-09,1.5'));
    await uploadCsv(csv('PKG-1,GSB,2026-09,9', 'PKG-1,XYZ,2026-09,1'));
    expect(await storedPlans()).toEqual(['GSB 2026-09-01 1.5']);
  });

  test('duplicate rows are refused', async () => {
    const res = await uploadCsv(
      csv('PKG-1,GSB,2026-09,1.5', 'PKG-1,SG,2026-09,1', 'PKG-1,GSB,2026-09,2'),
    );
    expect(errorOf(res)).toEqual([422, 'PLAN_INVALID']);
    expect(res.body.message).toBe('1 row has errors. Nothing was saved.');
    expect(res.body.details.rows).toEqual([
      { line: 4, errors: ['same package, layer and month as line 2'] },
    ]);
    expect(await storedPlans()).toEqual([]);
  });

  test.each([
    ['a wrong header', 'a,b,c\n', [`the first line must be ${HEADER}`]],
    ['an empty file', '', [`the first line must be ${HEADER}`]],
    ['no rows', HEADER, ['the plan has no rows']],
    ['a binary file', '\u0000\u0001\u0002', [`the first line must be ${HEADER}`]],
  ])('refuses %s', async (_name, text, errors) => {
    const res = await uploadCsv(text);
    expect(errorOf(res)).toEqual([422, 'PLAN_INVALID']);
    expect(res.body.details.rows).toEqual([{ line: 1, errors }]);
  });

  test('refuses too many rows', async () => {
    const months = Array.from({ length: 5001 }, (_, i) => {
      const year = 2000 + (Math.floor(i / 12) % 100);
      const layer = LAYERS[Math.floor(i / 1200)].code;
      return `PKG-1,${layer},${year}-${String((i % 12) + 1).padStart(2, '0')},1`;
    });
    const res = await uploadCsv(csv(...months));
    expect(res.body.details.rows).toEqual([
      { line: 1, errors: ['the plan has more than 5000 rows'] },
    ]);
    expect((await uploadCsv(csv(...months.slice(0, 5000)))).body.inserted).toBe(5000);
  });

  test('refuses a file over 1 MB, another field and a missing file', async () => {
    const results = [
      await uploadCsv('x'.repeat(1024 * 1024 + 1)),
      await uploadCsv(HEADER, pm, 'files'),
      await uploadJson({}),
      await request(app).post('/api/v1/plans/upload').set('Authorization', bearer(pm)),
    ];
    expect(results.map(errorOf)).toEqual([
      [413, 'FILE_TOO_LARGE'],
      [400, 'INVALID_UPLOAD'],
      [400, 'VALIDATION_ERROR'],
      [400, 'VALIDATION_ERROR'],
    ]);
  });
});

describe('upload rows of the grid', () => {
  const row = (fields) => ({
    package: 'PKG-1',
    layer: 'GSB',
    month: '2026-09',
    plannedKm: 1.5,
    ...fields,
  });

  test('saves numbers and texts', async () => {
    const res = await uploadJson({ rows: [row(), row({ month: '2026-10', plannedKm: '2.25' })] });
    expect(res.body).toEqual({ inserted: 2, updated: 0, unchanged: 0 });
    expect(await storedPlans()).toEqual(['GSB 2026-09-01 1.5', 'GSB 2026-10-01 2.25']);
  });

  test('checks rows like a file and counts them from 1', async () => {
    const res = await uploadJson({ rows: [row(), row({ plannedKm: -1 }), row({ layer: 'XYZ' })] });
    expect(errorOf(res)).toEqual([422, 'PLAN_INVALID']);
    expect(res.body.details.rows).toEqual([
      {
        line: 2,
        errors: [
          "planned_km '-1' is not a number from 0 to 99999.999 with at most 3 decimals",
          'same package, layer and month as line 1',
        ],
      },
      { line: 3, errors: ["layer 'XYZ' does not exist"] },
    ]);
    expect(await storedPlans()).toEqual([]);
  });

  test.each([
    [{ rows: [] }, 422],
    [{ rows: 'x' }, 400],
    [{ rows: [{ package: 'PKG-1' }] }, 400],
    [{ rows: [row({ plannedKm: null })] }, 400],
  ])('refuses %j', async (body, status) => {
    expect((await uploadJson(body)).status).toBe(status);
  });
});

describe('access', () => {
  test.each(['CONTRACTOR', 'ENGINEER'])('%s cannot upload', async (role) => {
    const user = await makeUser({ role });
    await assignUserToPackage(user, pkg);
    const res = await uploadCsv(csv('PKG-1,GSB,2026-09,1.5'), user);
    expect(errorOf(res)).toEqual([403, 'FORBIDDEN_ROLE']);
  });

  test('a package that is not visible looks like one that does not exist', async () => {
    const res = await uploadCsv(csv('PKG-2,GSB,2026-09,1.5'));
    expect(res.body.details.rows).toEqual([
      { line: 2, errors: ["package 'PKG-2' does not exist"] },
    ]);
    const admin = await makeUser({ role: 'ADMIN' });
    expect((await uploadCsv(csv('PKG-2,GSB,2026-09,1.5'), admin)).body.inserted).toBe(1);
  });

  test('needs a login', async () => {
    expect(errorOf(await request(app).post('/api/v1/plans/upload'))[0]).toBe(401);
    expect(errorOf(await request(app).get('/api/v1/plans'))[0]).toBe(401);
  });
});

test('nothing is saved when the audit fails', async () => {
  await db.raw(`
    CREATE FUNCTION fail() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'audit is down'; END; $$ LANGUAGE plpgsql;
    CREATE TRIGGER fail BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail();`);
  expect((await uploadCsv(csv('PKG-1,GSB,2026-09,1.5'))).status).toBe(500);
  expect(await storedPlans()).toEqual([]);
});

test('no audit rows are written when the commit fails', async () => {
  await db.raw(`
    CREATE FUNCTION fail() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'commit failed'; END; $$ LANGUAGE plpgsql;
    CREATE CONSTRAINT TRIGGER fail AFTER INSERT OR UPDATE ON monthly_plans
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail();`);
  expect((await uploadCsv(csv('PKG-1,GSB,2026-09,1.5'))).status).toBe(500);
  expect(await auditRows()).toEqual([]);
  expect(await storedPlans()).toEqual([]);
});

test('two uploads of the same rows at once insert them once', async () => {
  const results = await Promise.all([
    uploadCsv(csv('PKG-1,GSB,2026-09,1')),
    uploadCsv(csv('PKG-1,GSB,2026-09,2')),
  ]);
  expect(results.map(({ body }) => body.inserted).sort()).toEqual([0, 1]);
  expect(results.map(({ body }) => body.updated).sort()).toEqual([0, 1]);
  const [created, updated] = await auditRows();
  expect(created.action).toBe('CREATE');
  expect(updated).toMatchObject({ action: 'UPDATE', old_value: created.new_value.plannedKm });
});

describe('GET /plans', () => {
  beforeEach(async () => {
    const admin = await makeUser({ role: 'ADMIN' });
    await uploadCsv(
      csv(
        'PKG-1,GSB,2026-10,2',
        'PKG-1,GSB,2026-09,1.5',
        'PKG-1,EMB,2026-09,3',
        'PKG-2,EMB,2026-09,4',
      ),
      admin,
    );
  });

  test('lists the visible plans by package, layer and month', async () => {
    const { body } = await list();
    const show = (plan) =>
      `${plan.package.code} ${plan.layer.code} ${plan.month} ${plan.plannedKm}`;
    expect(body.items.map(show)).toEqual([
      'PKG-1 EMB 2026-09 3',
      'PKG-1 GSB 2026-09 1.5',
      'PKG-1 GSB 2026-10 2',
    ]);
    expect(body.items[0]).toEqual({
      id: expect.any(Number),
      package: { id: pkg.id, code: 'PKG-1' },
      layer: { code: 'EMB', name: 'Embankment', seq: 1 },
      month: '2026-09',
      plannedKm: 3,
      uploadedBy: { id: expect.any(Number), name: expect.any(String) },
      uploadedAt: NOW.toISOString(),
    });
  });

  test('filters by package and month without widening the scope', async () => {
    const count = async (query) => (await list(query)).body.items.length;
    expect(await count({ month: '2026-09' })).toBe(2);
    expect(await count({ packageId: pkg.id, month: '2026-10' })).toBe(1);
    expect(await count({ packageId: otherPkg.id })).toBe(0);
    expect(await count({ month: '2030-01' })).toBe(0);
  });

  test.each([{ month: '2026-13' }, { month: '2026-09-01' }, { packageId: 'x' }])(
    'refuses %j',
    async (query) => {
      expect(errorOf(await list(query))).toEqual([400, 'VALIDATION_ERROR']);
    },
  );

  test('is closed to contractors', async () => {
    const contractor = await makeUser({ company_id: pkg.contractor_company_id });
    expect(errorOf(await list({}, contractor))).toEqual([403, 'FORBIDDEN_ROLE']);
  });
});
