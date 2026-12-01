import { LAYERS } from '@rfi/shared';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clock } from '../../src/common/clock.js';
import { db } from '../../src/db/knex.js';
import { bearer } from '../helpers/auth.js';
import {
  assignUserToPackage,
  getLayer,
  makePackage,
  makeRfi,
  makeUser,
} from '../helpers/factories.js';
import { closeDb, resetDb, waitForBlockedQueries } from '../helpers/testDb.js';

const RACE_MESSAGE =
  'Another RFI on this stretch was submitted at the same time. Refresh and check.';

const app = createApp();

let pkg;
let contractor;
let engineer;

const submit = (rfi, user = contractor) =>
  request(app).post(`/api/v1/rfis/${rfi.id}/submit`).set('Authorization', bearer(user));

/** Inserts an RFI of the package under test. */
const make = (layer, from, to, status, fields) =>
  makeRfi({ pkg, raisedBy: contractor, layer, from, to, status, ...fields });

const approved = (layer, from, to) => make(layer, from, to, 'APPROVED');
const draft = (layer, from, to, fields) => make(layer, from, to, 'DRAFT', fields);

const auditRows = (id) =>
  db('audit_log')
    .where({ entity: 'rfi', entity_id: String(id) })
    .orderBy('id');
const readRfi = (id) => db('rfis').where({ id }).first();
const errorOf = ({ status, body }) => [status, body.code];
const statuses = (results) => results.map(({ status }) => status).sort();

beforeEach(async () => {
  await resetDb();
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  pkg = await makePackage({ code: 'PKG-1' });
  contractor = await makeUser({ company_id: pkg.contractor_company_id });
  engineer = await makeUser({ role: 'ENGINEER' });
  await assignUserToPackage(engineer, pkg);
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('submit', () => {
  test('sets status, number, time and version, and returns the RFI', async () => {
    const now = new Date('2026-03-05T09:00:00Z');
    clock.setNow(now);
    await approved('GSB', '10+000', '11+000');
    const rfi = await draft('WMM', '10+000', '11+000');

    const res = await submit(rfi);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: rfi.id,
      status: 'SUBMITTED',
      rfiNo: 'PKG-1/WMM/0001',
      displayNo: 'PKG-1/WMM/0001',
      revision: 0,
      version: 2,
      submittedAt: now.toISOString(),
      updatedAt: now.toISOString(),
      chFromLabel: '10+000',
    });
  });

  test('audits the status and the number', async () => {
    const rfi = await draft('EMB', '1+000', '2+000');
    await submit(rfi).set('X-Request-Id', 'req-9');

    const rows = await auditRows(rfi.id);
    expect(rows.map((row) => [row.action, row.field, row.old_value, row.new_value])).toEqual([
      ['STATUS_CHANGE', 'status', 'DRAFT', 'SUBMITTED'],
      ['UPDATE', 'rfi_no', null, 'PKG-1/EMB/0001'],
      ['UPDATE', 'submitted_at', null, expect.any(String)],
    ]);
    expect(rows.every((row) => row.actor_id === contractor.id)).toBe(true);
    expect(rows.every((row) => row.request_id === 'req-9')).toBe(true);
  });

  test('a refused submit changes nothing', async () => {
    const rfi = await draft('WMM', '10+000', '11+000');
    await submit(rfi);

    expect(await readRfi(rfi.id)).toEqual(rfi);
    expect(await auditRows(rfi.id)).toEqual([]);
    expect(await db('rfi_number_seq').select()).toEqual([]);
  });

  test.each(['SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'REJECTED', 'PARTLY_APPROVED'])(
    'refuses a %s RFI',
    async (status) => {
      const res = await submit(await make('EMB', '1+000', '2+000', status));
      expect(errorOf(res)).toEqual([409, 'INVALID_TRANSITION']);
      expect(res.body.message).toMatch(`Cannot move an RFI from ${status} to SUBMITTED.`);
    },
  );

  test.each(['ENGINEER', 'PM', 'ADMIN'])('%s cannot submit', async (role) => {
    const user = await makeUser({ role });
    await assignUserToPackage(user, pkg);
    const res = await submit(await draft('EMB', '1+000', '2+000'), user);
    expect(errorOf(res)).toEqual([403, 'FORBIDDEN_ROLE']);
  });

  test('another contractor gets 404, like for an unknown id', async () => {
    const other = await makeUser();
    const rfi = await draft('EMB', '1+000', '2+000');
    expect(errorOf(await submit(rfi, other))).toEqual([404, 'NOT_FOUND']);
    expect(errorOf(await submit({ id: 999999 }))).toEqual([404, 'NOT_FOUND']);
  });

  test('needs a login', async () => {
    const res = await request(app).post('/api/v1/rfis/1/submit');
    expect(errorOf(res)).toEqual([401, 'UNAUTHENTICATED']);
  });
});

describe('layer rule', () => {
  test('PANEL: refuses WMM over the hole in GSB with the exact message', async () => {
    await approved('EMB', '8+000', '12+000');
    await approved('SG', '8+000', '12+000');
    await approved('GSB', '10+000', '10+500');
    await approved('GSB', '10+700', '11+000');

    const res = await submit(await draft('WMM', '10+000', '11+000'));

    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      code: 'LAYER_NOT_READY',
      message: 'GSB not approved on 10+500 to 10+700',
      details: {
        layer: 'GSB',
        missing: [{ from: 10500, to: 10700, fromLabel: '10+500', toLabel: '10+700' }],
      },
    });
  });

  test('PANEL: allows WMM where GSB is approved', async () => {
    await approved('GSB', '10+000', '10+500');
    await approved('GSB', '10+700', '11+000');
    expect((await submit(await draft('WMM', '10+000', '10+500'))).status).toBe(200);
  });

  test('lists several gaps in order', async () => {
    await approved('GSB', '10+600', '10+800');
    await approved('GSB', '10+200', '10+400');

    const res = await submit(await draft('WMM', '10+000', '11+000'));

    expect(res.body.message).toBe(
      'GSB not approved on 10+000 to 10+200, 10+400 to 10+600, 10+800 to 11+000',
    );
    expect(res.body.details.missing).toHaveLength(3);
  });

  test('names the whole stretch when nothing below is approved', async () => {
    const res = await submit(await draft('BC', '3+000', '4+000'));
    expect(res.body.message).toBe('DBM not approved on 3+000 to 4+000');
  });

  test('accepts several touching and overlapping approved parts', async () => {
    await approved('GSB', '9+000', '10+400');
    await approved('GSB', '10+400', '10+700');
    await make('GSB', '10+700', '12+000', 'PARTLY_APPROVED');
    expect((await submit(await draft('WMM', '10+000', '11+000'))).status).toBe(200);
  });

  test('a hole of one metre is enough to refuse', async () => {
    await approved('GSB', '10+000', '10+500');
    await approved('GSB', '10+501', '11+000');
    const res = await submit(await draft('WMM', '10+000', '11+000'));
    expect(res.body.message).toBe('GSB not approved on 10+500 to 10+501');
  });

  test('counts a partly approved RFI below', async () => {
    await make('GSB', '10+000', '10+300', 'PARTLY_APPROVED');
    expect((await submit(await draft('WMM', '10+000', '10+300'))).status).toBe(200);
  });

  test('the bottom layer needs nothing below', async () => {
    expect((await submit(await draft('EMB', '10+000', '11+000'))).status).toBe(200);
  });

  test.each(['DRAFT', 'SUBMITTED', 'SCHEDULED', 'INSPECTED', 'REJECTED'])(
    '%s below does not count',
    async (status) => {
      await make('GSB', '10+000', '11+000', status);
      const res = await submit(await draft('WMM', '10+000', '11+000'));
      expect(errorOf(res)).toEqual([422, 'LAYER_NOT_READY']);
    },
  );

  test('only the layer directly below in the same package counts', async () => {
    await approved('SG', '10+000', '11+000');
    await approved('DBM', '10+000', '11+000');
    const otherPackage = await makePackage();
    await makeRfi({
      pkg: otherPackage,
      layer: 'GSB',
      from: '10+000',
      to: '11+000',
      status: 'APPROVED',
    });
    const res = await submit(await draft('WMM', '10+000', '11+000'));
    expect(res.body.message).toBe('GSB not approved on 10+000 to 11+000');
  });

  test.each(LAYERS.slice(1).map(({ code }, i) => [code, LAYERS[i].code]))(
    '%s needs %s',
    async (layer, below) => {
      const rfi = await draft(layer, '1+000', '2+000');
      expect((await submit(rfi)).body.details.layer).toBe(below);
      await approved(below, '1+000', '2+000');
      expect((await submit(rfi)).status).toBe(200);
    },
  );
});

describe('overlap rule', () => {
  beforeEach(() => approved('GSB', '9+000', '12+000'));

  test('names the RFI in the way', async () => {
    const other = await make('WMM', '10+200', '10+400', 'SUBMITTED', {
      rfi_no: 'PKG-1/WMM/0007',
    });

    const res = await submit(await draft('WMM', '10+000', '11+000'));

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'OVERLAP',
      message: 'WMM already requested on 10+200 to 10+400 by PKG-1/WMM/0007 (SUBMITTED)',
      details: {
        conflicts: [
          {
            id: other.id,
            displayNo: 'PKG-1/WMM/0007',
            from: 10200,
            to: 10400,
            fromLabel: '10+200',
            toLabel: '10+400',
            status: 'SUBMITTED',
          },
        ],
      },
    });
  });

  test('names several RFIs in order, with their revisions', async () => {
    await make('WMM', '10+600', '10+700', 'APPROVED', { rfi_no: 'PKG-1/WMM/0008', revision: 1 });
    await make('WMM', '10+200', '10+400', 'INSPECTED', { rfi_no: 'PKG-1/WMM/0007' });

    const res = await submit(await draft('WMM', '10+000', '11+000'));

    expect(res.body.message).toBe(
      'WMM already requested on 10+200 to 10+400 by PKG-1/WMM/0007 (INSPECTED), ' +
        '10+600 to 10+700 by PKG-1/WMM/0008/R1 (APPROVED)',
    );
  });

  test.each(['SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'PARTLY_APPROVED'])(
    '%s blocks the stretch',
    async (status) => {
      await make('WMM', '10+000', '10+500', status);
      const res = await submit(await draft('WMM', '10+499', '11+000'));
      expect(errorOf(res)).toEqual([409, 'OVERLAP']);
    },
  );

  test.each(['DRAFT', 'REJECTED'])('%s does not block the stretch', async (status) => {
    await make('WMM', '10+000', '11+000', status);
    expect((await submit(await draft('WMM', '10+000', '11+000'))).status).toBe(200);
  });

  test('touching is allowed on both sides', async () => {
    await make('WMM', '9+500', '10+000', 'SUBMITTED');
    await make('WMM', '11+000', '11+500', 'SUBMITTED');
    expect((await submit(await draft('WMM', '10+000', '11+000'))).status).toBe(200);
  });

  test('the same stretch of another layer or package does not matter', async () => {
    await make('DBM', '10+000', '11+000', 'SUBMITTED');
    await makeRfi({ layer: 'WMM', from: '10+000', to: '11+000' });
    expect((await submit(await draft('WMM', '10+000', '11+000'))).status).toBe(200);
  });

  test('the layer rule is reported first', async () => {
    await make('WMM', '12+000', '12+500', 'SUBMITTED');
    const res = await submit(await draft('WMM', '11+500', '12+500'));
    expect(errorOf(res)).toEqual([422, 'LAYER_NOT_READY']);
  });
});

describe('numbering', () => {
  test('counts up per package and layer', async () => {
    const numbers = [];
    for (const layer of ['EMB', 'EMB', 'EMB', 'SG']) {
      const from = `${numbers.length}+000`;
      if (layer === 'SG') await approved('EMB', from, '4+000');
      const res = await submit(await draft(layer, from, `${numbers.length + 1}+000`));
      numbers.push(res.body.rfiNo);
    }
    expect(numbers).toEqual([
      'PKG-1/EMB/0001',
      'PKG-1/EMB/0002',
      'PKG-1/EMB/0003',
      'PKG-1/SG/0001',
    ]);
  });

  test('continues after an existing sequence', async () => {
    const { id: layerId } = await getLayer('EMB');
    await db('rfi_number_seq').insert({ package_id: pkg.id, layer_id: layerId, next_no: 42 });
    expect((await submit(await draft('EMB', '1+000', '2+000'))).body.rfiNo).toBe('PKG-1/EMB/0042');
    expect(await db('rfi_number_seq').first()).toMatchObject({ next_no: 43 });
  });

  test('a refused submit leaves no gap', async () => {
    await submit(await draft('EMB', '1+000', '2+000'));
    expect((await submit(await draft('EMB', '1+500', '2+500'))).status).toBe(409);
    const res = await submit(await draft('EMB', '2+000', '3+000'));
    expect(res.body.rfiNo).toBe('PKG-1/EMB/0002');
  });

  test('a revision keeps its number and uses none', async () => {
    const fields = { rfi_no: 'PKG-1/EMB/0005', revision: 1 };
    const rfi = await draft('EMB', '1+000', '2+000', fields);

    const res = await submit(rfi);

    expect(res.body).toMatchObject({ rfiNo: 'PKG-1/EMB/0005', displayNo: 'PKG-1/EMB/0005/R1' });
    expect(await db('rfi_number_seq').select()).toEqual([]);
    expect((await auditRows(rfi.id)).map((row) => row.field)).toEqual(['status', 'submitted_at']);
  });

  test('10 submits at the same time get 10 different numbers', async () => {
    const drafts = [];
    for (let km = 0; km < 10; km += 1) {
      drafts.push(await draft('EMB', `${km}+000`, `${km + 1}+000`));
    }
    const results = await Promise.all(drafts.map((rfi) => submit(rfi)));

    expect(statuses(results)).toEqual(Array(10).fill(200));
    expect(results.map(({ body }) => body.rfiNo).sort()).toEqual(
      Array.from({ length: 10 }, (_, i) => `PKG-1/EMB/${String(i + 1).padStart(4, '0')}`),
    );
  });
});

describe('races', () => {
  const ROUNDS = 5;

  /** Submits two overlapping drafts at the same time and returns [winner, loser]. */
  async function race(km, fieldsOf = () => ({})) {
    const first = await draft('EMB', `${km}+000`, `${km}+700`, fieldsOf(1));
    const second = await draft('EMB', `${km}+300`, `${km + 1}+000`, fieldsOf(2));
    const results = await Promise.all([submit(first), submit(second)]);
    return results.sort((a, b) => a.status - b.status);
  }

  test('of two overlapping drafts exactly one is submitted', async () => {
    for (let km = 0; km < ROUNDS; km += 1) {
      const [winner, loser] = await race(km);
      expect([winner.status, ...errorOf(loser)]).toEqual([200, 409, 'OVERLAP']);
      expect(loser.body.details.conflicts[0].displayNo).toBe(winner.body.displayNo);
      expect((await readRfi(winner.body.id)).status).toBe('SUBMITTED');
    }
    const counts = await db('rfis').select('status').count().groupBy('status').orderBy('status');
    expect(counts).toEqual([
      { status: 'DRAFT', count: ROUNDS },
      { status: 'SUBMITTED', count: ROUNDS },
    ]);
  });

  test('also for revisions, which do not wait for a number', async () => {
    for (let km = 0; km < ROUNDS; km += 1) {
      const fieldsOf = (i) => ({ rfi_no: `PKG-1/EMB/${km}${i}`, revision: 1 });
      const [winner, loser] = await race(km, fieldsOf);
      expect([winner.status, ...errorOf(loser)]).toEqual([200, 409, 'OVERLAP']);
    }
  });

  test('overlapping revisions never block each other: many at once, one winner', async () => {
    for (let km = 10; km < 14; km += 1) {
      const drafts = [];
      for (let i = 0; i < 6; i += 1) {
        const fields = { rfi_no: `PKG-1/EMB/${km}${i}`, revision: 1 };
        drafts.push(await draft('EMB', `${km}+${i}00`, `${km}+900`, fields));
      }
      const results = await Promise.all(drafts.map((rfi) => submit(rfi)));
      expect(results.map(errorOf).sort()).toEqual([
        [200, undefined],
        ...Array(5).fill([409, 'OVERLAP']),
      ]);
    }
    const { rows } = await db.raw(
      'SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()',
    );
    expect(rows[0].deadlocks).toBe(0);
  });

  test('the same draft submitted twice at the same time succeeds once', async () => {
    const rfi = await draft('EMB', '1+000', '2+000');
    const results = await Promise.all([submit(rfi), submit(rfi)]);

    expect(statuses(results)).toEqual([200, 409]);
    expect(await readRfi(rfi.id)).toMatchObject({ rfi_no: 'PKG-1/EMB/0001', version: 2 });
    expect(await auditRows(rfi.id)).toHaveLength(3);
  });

  test('the database constraint answers with a clear message', async () => {
    const other = await draft('EMB', '1+000', '2+000');
    const rfi = await draft('EMB', '1+500', '2+500');

    const trx = await db.transaction();
    await trx('rfis').where({ id: other.id }).update({ status: 'SUBMITTED' });
    const pending = submit(rfi).then((res) => res);
    await waitForBlockedQueries(1);
    await trx.commit();

    const res = await pending;
    expect(errorOf(res)).toEqual([409, 'OVERLAP']);
    expect(res.body.message).toBe(RACE_MESSAGE);
  });
});
