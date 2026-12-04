import { LIVE_STATUSES, RFI_STATUS, ROLES } from '@rfi/shared';
import { db } from '../../src/db/knex.js';
import {
  assignUserToPackage,
  getLayer,
  makeCompany,
  makePackage,
  makeRfi,
  makeUser,
} from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const PG = { CHECK: '23514', OVERLAP: '23P01', UNIQUE: '23505', FOREIGN_KEY: '23503' };

const TABLES = [
  'audit_log',
  'companies',
  'idempotency_keys',
  'layers',
  'monthly_plans',
  'packages',
  'revoked_refresh_tokens',
  'rfi_attachments',
  'rfi_number_seq',
  'rfis',
  'user_packages',
  'users',
  'variant_settings',
];

/** Matches a Postgres error by code and, if given, by constraint name. */
const pgError = (code, constraint) =>
  expect.objectContaining(constraint ? { code, constraint } : { code });

/** Lists the tables of the app, without Knex's own. */
async function listTables() {
  const { rows } = await db.raw(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name NOT LIKE 'knex_%' ORDER BY table_name`,
  );
  return rows.map((row) => row.table_name);
}

beforeAll(resetDb);
afterAll(closeDb);

describe('rfis: overlap', () => {
  let pkg;

  beforeEach(async () => {
    pkg = await makePackage();
  });

  test('refuses two overlapping SUBMITTED RFIs of the same package and layer', async () => {
    await makeRfi({ pkg, from: '10+000', to: '10+500' });
    await expect(makeRfi({ pkg, from: '10+400', to: '11+000' })).rejects.toThrow(
      pgError(PG.OVERLAP, 'rfis_no_overlap_live'),
    );
  });

  test.each(LIVE_STATUSES)('%s blocks its range', async (status) => {
    await makeRfi({ pkg, status });
    await expect(makeRfi({ pkg })).rejects.toThrow(pgError(PG.OVERLAP));
  });

  test.each(['REJECTED', 'DRAFT'])('%s does not block its range', async (status) => {
    await makeRfi({ pkg, status });
    await expect(makeRfi({ pkg })).resolves.toMatchObject({ status: 'SUBMITTED' });
  });

  test('allows touching ranges', async () => {
    await makeRfi({ pkg, from: '10+000', to: '10+500' });
    await expect(makeRfi({ pkg, from: '10+500', to: '11+000' })).resolves.toMatchObject({
      ch_range: '[10500,11000)',
    });
  });

  test('allows the same range in another package', async () => {
    await makeRfi({ pkg });
    await expect(makeRfi({ pkg: await makePackage() })).resolves.toBeDefined();
  });

  test('allows the same range on another layer', async () => {
    await makeRfi({ pkg, layer: 'GSB' });
    await expect(makeRfi({ pkg, layer: 'WMM' })).resolves.toBeDefined();
  });

  test('refuses a draft that becomes SUBMITTED on an occupied range', async () => {
    await makeRfi({ pkg });
    const draft = await makeRfi({ pkg, status: 'DRAFT' });
    await expect(
      db('rfis').where({ id: draft.id }).update({ status: 'SUBMITTED' }),
    ).rejects.toThrow(pgError(PG.OVERLAP));
  });

  test('frees the range when an RFI is rejected', async () => {
    const rfi = await makeRfi({ pkg, status: 'INSPECTED' });
    await db('rfis').where({ id: rfi.id }).update({ status: 'REJECTED' });
    await expect(makeRfi({ pkg })).resolves.toBeDefined();
  });

  test('lets exactly one of two simultaneous overlapping inserts succeed', async () => {
    const raisedBy = await makeUser();
    await getLayer('GSB');
    const results = await Promise.allSettled([
      makeRfi({ pkg, raisedBy, from: '1+000', to: '2+000' }),
      makeRfi({ pkg, raisedBy, from: '1+500', to: '2+500' }),
    ]);
    const failures = results.filter(({ status }) => status === 'rejected');
    expect(failures).toHaveLength(1);
    expect(failures[0].reason).toEqual(pgError(PG.OVERLAP));
  });
});

describe('rfis: columns', () => {
  test.each([
    ['equal', 10000, 10000],
    ['reversed', 10500, 10000],
  ])('refuses %s ends', async (_name, from, to) => {
    await expect(makeRfi({ from, to })).rejects.toThrow(pgError(PG.CHECK, 'rfis_range_check'));
  });

  test.each(Object.values(RFI_STATUS))('accepts status %s', async (status) => {
    await expect(makeRfi({ status })).resolves.toMatchObject({ status });
  });

  test('refuses an unknown status', async () => {
    await expect(makeRfi({ status: 'CANCELLED' })).rejects.toThrow(
      pgError(PG.CHECK, 'rfis_status_check'),
    );
  });

  test('refuses the same number and revision twice, but allows a new revision', async () => {
    const pkg = await makePackage();
    const first = await makeRfi({ pkg, status: 'REJECTED', rfi_no: 'PKG-1/GSB/0001' });
    const again = { pkg, status: 'REJECTED', rfi_no: first.rfi_no };

    await expect(makeRfi(again)).rejects.toThrow(pgError(PG.UNIQUE));
    await expect(makeRfi({ ...again, revision: 1 })).resolves.toMatchObject({ revision: 1 });
  });

  test('allows many drafts without a number', async () => {
    await makeRfi({ status: 'DRAFT' });
    await expect(makeRfi({ status: 'DRAFT' })).resolves.toMatchObject({ rfi_no: null });
  });

  test('fills in the defaults', async () => {
    const rfi = await makeRfi();
    expect(rfi).toMatchObject({ revision: 0, version: 1, parent_rfi_id: null });
    expect(rfi.created_at).toBeInstanceOf(Date);
  });

  test('refuses an unknown package', async () => {
    const raisedBy = await makeUser();
    await expect(makeRfi({ pkg: { id: 999999, code: 'X' }, raisedBy })).rejects.toThrow(
      pgError(PG.FOREIGN_KEY),
    );
  });
});

describe('audit_log', () => {
  beforeEach(() => db('audit_log').insert({ entity: 'rfi', entity_id: '1', action: 'CREATE' }));

  test.each([
    ['UPDATE', () => db('audit_log').update({ action: 'CHANGED' })],
    ['DELETE', () => db('audit_log').del()],
    ['TRUNCATE', () => db.raw('TRUNCATE audit_log')],
    ['TRUNCATE CASCADE of a referenced table', () => db.raw('TRUNCATE users CASCADE')],
  ])('refuses %s', async (_name, change) => {
    const before = await db('audit_log').select();
    await expect(change()).rejects.toThrow('audit_log is append-only');
    expect(await db('audit_log').select()).toEqual(before);
  });

  test('refuses changes in a session that turns normal triggers off', async () => {
    const change = db.transaction(async (trx) => {
      await trx.raw('SET LOCAL session_replication_role = replica');
      await trx('audit_log').del();
    });
    await expect(change).rejects.toThrow('audit_log is append-only');
  });

  test('keeps any JSON value and sets the time', async () => {
    const [row] = await db('audit_log')
      .insert({
        entity: 'rfi',
        entity_id: '7',
        action: 'UPDATE',
        field: 'status',
        old_value: JSON.stringify('DRAFT'),
        new_value: JSON.stringify({ from: 10000 }),
      })
      .returning('*');
    expect(row).toMatchObject({ old_value: 'DRAFT', new_value: { from: 10000 } });
    expect(row.at).toBeInstanceOf(Date);
  });
});

describe('monthly_plans', () => {
  /** Inserts a plan for a new package. */
  async function makePlan(fields) {
    const [pkg, layer, user] = await Promise.all([
      makePackage(),
      getLayer('GSB'),
      makeUser({ role: ROLES.PM }),
    ]);
    const plan = { package_id: pkg.id, layer_id: layer.id, uploaded_by: user.id, planned_km: 1.25 };
    const [row] = await db('monthly_plans')
      .insert({ ...plan, month: '2026-03-01', ...fields })
      .returning('*');
    return row;
  }

  test('accepts the first of a month and returns plain values', async () => {
    await expect(makePlan()).resolves.toMatchObject({ month: '2026-03-01', planned_km: 1.25 });
  });

  test.each(['2026-03-02', '2026-03-31'])('refuses %s', async (month) => {
    await expect(makePlan({ month })).rejects.toThrow(
      pgError(PG.CHECK, 'monthly_plans_month_check'),
    );
  });

  test('refuses a negative plan', async () => {
    await expect(makePlan({ planned_km: -0.001 })).rejects.toThrow(
      pgError(PG.CHECK, 'monthly_plans_planned_km_check'),
    );
  });

  test('refuses a second plan for the same package, layer and month', async () => {
    const plan = await makePlan();
    await expect(
      makePlan({ package_id: plan.package_id, layer_id: plan.layer_id }),
    ).rejects.toThrow(pgError(PG.UNIQUE));
  });
});

describe('other tables', () => {
  test.each(Object.values(ROLES))('users accept role %s', async (role) => {
    await expect(makeUser({ role })).resolves.toMatchObject({ role, active: true });
  });

  test.each([
    ['an unknown role', { role: 'GUEST' }, pgError(PG.CHECK, 'users_role_check')],
    ['an uppercase email', { email: 'A@b.com' }, pgError(PG.CHECK, 'users_email_lowercase_check')],
  ])('users refuse %s', async (_name, fields, error) => {
    await expect(makeUser(fields)).rejects.toThrow(error);
  });

  test('users refuse an email that is taken', async () => {
    const { email } = await makeUser();
    await expect(makeUser({ email })).rejects.toThrow(pgError(PG.UNIQUE));
  });

  test('companies refuse an unknown type', async () => {
    await expect(makeCompany({ type: 'OTHER' })).rejects.toThrow(
      pgError(PG.CHECK, 'companies_type_check'),
    );
  });

  test('packages default to 0+000 to 20+000 and refuse reversed ends', async () => {
    await expect(makePackage()).resolves.toMatchObject({ start_ch: 0, end_ch: 20000 });
    await expect(makePackage({ start: '5+000', end: '5+000' })).rejects.toThrow(
      pgError(PG.CHECK, 'packages_range_check'),
    );
  });

  test('a user is assigned to a package only once', async () => {
    const [user, pkg] = await Promise.all([makeUser(), makePackage()]);
    await assignUserToPackage(user, pkg);
    await expect(assignUserToPackage(user, pkg)).rejects.toThrow(pgError(PG.UNIQUE));
  });
});

describe('resetDb', () => {
  test('removes every row, including the audit log', async () => {
    await makeRfi();
    await db('audit_log').insert({ entity: 'rfi', entity_id: '1', action: 'CREATE' });

    await resetDb();

    const counts = await Promise.all(TABLES.map((table) => db(table).count().first()));
    // Only the switches of the variants, which the migration fills: B on and D off.
    const expected = TABLES.map((table) => ({ count: table === 'variant_settings' ? 2 : 0 }));
    expect(counts).toEqual(expected);
  });
});

describe('migrations', () => {
  test('go down to zero and back up', async () => {
    await resetDb();
    expect(await listTables()).toEqual(TABLES);

    await db.migrate.rollback(undefined, true);
    expect(await listTables()).toEqual([]);

    await db.migrate.latest();
    expect(await listTables()).toEqual(TABLES);
  });
});
