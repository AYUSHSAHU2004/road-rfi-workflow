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

const NOW = new Date('2026-12-01T08:32:00Z'); // 14:02 IST
const SUBMITTED_AT = new Date('2026-11-28T06:00:00Z');
const REASON = 'Levels out of tolerance';

const app = createApp();

let pkg;
let contractor;
let ravi;
let anita;

const post = (id, action, user, body) =>
  request(app).post(`/api/v1/rfis/${id}/${action}`).set('Authorization', bearer(user)).send(body);

/** Partly approves an RFI as Ravi; other fields replace the valid ones. */
const partial = (rfi, approvedFrom, approvedTo, fields = {}, user = ravi) =>
  post(rfi.id, 'partial-approve', user, {
    version: rfi.version,
    approvedFrom,
    approvedTo,
    reason: REASON,
    ...fields,
  });

const resubmit = (rfi) => post(rfi.id, 'resubmit', contractor, { version: rfi.version });

/** Inserts an inspected GSB RFI from 10+000 to 10+500, assigned to Ravi. */
const makeInspected = (fields) =>
  makeRfi({
    pkg,
    raisedBy: contractor,
    status: 'INSPECTED',
    rfi_no: 'PKG-1/GSB/0042',
    version: 4,
    assigned_engineer_id: ravi.id,
    submitted_at: SUBMITTED_AT,
    inspected_at: new Date('2026-11-30T06:00:00Z'),
    inspection_notes: 'Levels checked',
    ...fields,
  });

const readRfi = (id) => db('rfis').where({ id }).first();
const auditRows = (id) =>
  db('audit_log')
    .where({ entity: 'rfi', entity_id: String(id) })
    .orderBy('id');
const errorOf = ({ status, body }) => [status, body.code];
const summary = (dto) => `${dto.displayNo} ${dto.chFromLabel}-${dto.chToLabel} ${dto.status}`;

beforeEach(async () => {
  await resetDb();
  clock.setNow(NOW);
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  pkg = await makePackage({ code: 'PKG-1' });
  contractor = await makeUser({ name: 'Suresh', company_id: pkg.contractor_company_id });
  ravi = await makeUser({ name: 'Ravi Kumar', role: 'ENGINEER' });
  anita = await makeUser({ name: 'Anita Singh', role: 'ENGINEER' });
  await Promise.all([ravi, anita].map((user) => assignUserToPackage(user, pkg)));
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('split', () => {
  test.each([
    ['at the start', ['10+000', '10+300'], ['PKG-1/GSB/0042/R1 10+300-10+500 REJECTED']],
    ['at the end', ['10+200', '10+500'], ['PKG-1/GSB/0042/R1 10+000-10+200 REJECTED']],
    [
      'in the middle',
      ['10+100', '10+400'],
      ['PKG-1/GSB/0042/R1 10+000-10+100 REJECTED', 'PKG-1/GSB/0042/R2 10+400-10+500 REJECTED'],
    ],
    ['one metre at the start', ['10+000', '10+001'], ['PKG-1/GSB/0042/R1 10+001-10+500 REJECTED']],
    ['all but one metre', ['10+001', '10+500'], ['PKG-1/GSB/0042/R1 10+000-10+001 REJECTED']],
  ])('%s', async (_name, [from, to], remainders) => {
    const rfi = await makeInspected();
    const res = await partial(rfi, from, to);

    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(['approved', 'remainders']);
    expect(summary(res.body.approved)).toBe(`PKG-1/GSB/0042 ${from}-${to} PARTLY_APPROVED`);
    expect(res.body.remainders.map(summary)).toEqual(remainders);
  });

  test('the original keeps its identity and records the decision', async () => {
    const rfi = await makeInspected();
    const { body } = await partial(rfi, '10+000', '10+300');

    expect(body.approved).toMatchObject({
      id: rfi.id,
      revision: 0,
      lengthM: 300,
      version: 5,
      decidedAt: NOW.toISOString(),
      decidedBy: { name: 'Ravi Kumar' },
      rejectReason: null,
    });
  });

  test('a remainder inherits from the original and has the reason', async () => {
    const rfi = await makeInspected({ description: 'Both sides' });
    const { body } = await partial(rfi, '10+000', '10+300');

    expect(body.remainders[0]).toMatchObject({
      rfiNo: 'PKG-1/GSB/0042',
      revision: 1,
      parentRfiId: rfi.id,
      package: { code: 'PKG-1' },
      layer: { code: 'GSB' },
      description: 'Both sides',
      rejectReason: REASON,
      raisedBy: { name: 'Suresh' },
      assignedEngineer: { name: 'Ravi Kumar' },
      submittedAt: SUBMITTED_AT.toISOString(),
      inspectedAt: '2026-11-30T06:00:00.000Z',
      inspectionNotes: 'Levels checked',
      decidedAt: NOW.toISOString(),
      decidedBy: { name: 'Ravi Kumar' },
      createdAt: NOW.toISOString(),
      version: 1,
    });
  });

  test('continues after the highest revision of the number', async () => {
    const first = await makeInspected({ status: 'REJECTED' });
    const second = await makeInspected({ revision: 1, parent_rfi_id: first.id });
    const { body } = await partial(second, '10+100', '10+400');
    expect(body.approved.displayNo).toBe('PKG-1/GSB/0042/R1');
    expect(body.remainders.map((dto) => dto.displayNo)).toEqual([
      'PKG-1/GSB/0042/R2',
      'PKG-1/GSB/0042/R3',
    ]);
  });

  test('approved part and remainders together are exactly the old range', async () => {
    const rfi = await makeInspected();
    await partial(rfi, '10+123', '10+321');
    const rows = await db('rfis').where({ rfi_no: rfi.rfi_no }).orderBy('ch_from');
    expect(rows.map((row) => [row.ch_from, row.ch_to])).toEqual([
      [10000, 10123],
      [10123, 10321],
      [10321, 10500],
    ]);
  });

  test('frees the remainder for another RFI', async () => {
    await partial(await makeInspected(), '10+000', '10+300');
    await expect(makeRfi({ pkg, from: '10+300', to: '10+500' })).resolves.toBeDefined();
    await expect(makeRfi({ pkg, from: '10+299', to: '10+300' })).rejects.toThrow(
      'rfis_no_overlap_live',
    );
  });
});

describe('audit', () => {
  test('records status, range, decision and split on the original', async () => {
    const rfi = await makeInspected();
    const { body } = await partial(rfi, '10+100', '10+400');

    const rows = await auditRows(rfi.id);
    expect(rows.map((row) => [row.action, row.field, row.old_value, row.new_value])).toEqual([
      ['STATUS_CHANGE', 'status', 'INSPECTED', 'PARTLY_APPROVED'],
      ['UPDATE', 'ch_from', 10000, 10100],
      ['UPDATE', 'ch_to', 10500, 10400],
      ['UPDATE', 'decided_at', null, NOW.toISOString()],
      ['UPDATE', 'decided_by', null, ravi.id],
      [
        'SPLIT',
        null,
        { chFrom: '10+000', chTo: '10+500' },
        {
          approved: { chFrom: '10+100', chTo: '10+400' },
          remainders: [
            { id: body.remainders[0].id, revision: 1, chFrom: '10+000', chTo: '10+100' },
            { id: body.remainders[1].id, revision: 2, chFrom: '10+400', chTo: '10+500' },
          ],
        },
      ],
    ]);
    expect(rows.every((row) => row.actor_id === ravi.id)).toBe(true);
  });

  test('records one SPLIT_REMAINDER on each remainder', async () => {
    const { body } = await partial(await makeInspected(), '10+100', '10+400');
    for (const remainder of body.remainders) {
      const rows = await auditRows(remainder.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        action: 'SPLIT_REMAINDER',
        old_value: null,
        new_value: { id: remainder.id, status: 'REJECTED', reject_reason: REASON },
      });
    }
  });
});

describe('refusals', () => {
  test.each([
    ['10+000', '10+600', '10+000 to 10+600 is outside this RFI (10+000 to 10+500)'],
    ['9+999', '10+300', '9+999 to 10+300 is outside this RFI (10+000 to 10+500)'],
    ['11+000', '12+000', '11+000 to 12+000 is outside this RFI (10+000 to 10+500)'],
    ['9+000', '12+000', '9+000 to 12+000 is outside this RFI (10+000 to 10+500)'],
    ['10+000', '10+500', "That's the whole range — use Approve instead"],
    ['10+300', '10+300', 'The approved part must end after it starts'],
    ['10+300', '10+100', 'The approved part must end after it starts'],
  ])('%s to %s: %s', async (from, to, message) => {
    const rfi = await makeInspected();
    const res = await partial(rfi, from, to);
    expect(errorOf(res)).toEqual([422, 'INVALID_PARTIAL']);
    expect(res.body.message).toBe(message);
    expect(await db('rfis').select()).toEqual([rfi]);
    expect(await auditRows(rfi.id)).toEqual([]);
  });

  test.each([
    [{ approvedFrom: '10+0' }, 'approvedFrom'],
    [{ approvedTo: undefined }, 'approvedTo'],
    [{ reason: 'bad' }, 'reason'],
    [{ version: undefined }, 'version'],
  ])('%j is a validation error', async (fields, field) => {
    const res = await partial(await makeInspected(), '10+000', '10+300', fields);
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(res.body.details.fields.map((issue) => issue.field)).toEqual([field]);
  });

  test('a stale version', async () => {
    const rfi = await makeInspected();
    const res = await partial(rfi, '10+000', '10+300', { version: 3 });
    expect(errorOf(res)).toEqual([409, 'STALE_RFI']);
    expect(await db('rfis').select()).toEqual([rfi]);
  });

  test('other users', async () => {
    const rfi = await makeInspected();
    const results = [
      await partial(rfi, '10+000', '10+300', {}, anita),
      await partial(rfi, '10+000', '10+300', {}, contractor),
      await partial(rfi, '10+000', '10+300', {}, await makeUser({ role: 'ENGINEER' })),
    ];
    expect(results.map(errorOf)).toEqual([
      [403, 'NOT_ASSIGNED'],
      [403, 'FORBIDDEN_ROLE'],
      [404, 'NOT_FOUND'],
    ]);
  });

  test.each(['DRAFT', 'SUBMITTED', 'SCHEDULED', 'APPROVED', 'REJECTED', 'PARTLY_APPROVED'])(
    'a %s RFI',
    async (status) => {
      const rfi = await makeInspected({ status, rfi_no: status === 'DRAFT' ? null : 'X/1' });
      const res = await partial(rfi, '10+000', '10+300');
      expect(errorOf(res)).toEqual([409, 'INVALID_TRANSITION']);
    },
  );
});

describe('afterwards', () => {
  test('PANEL: the layer above is allowed on the approved part only', async () => {
    await partial(await makeInspected(), '10+000', '10+300');
    const submitWmm = async (from, to) => {
      const draft = await makeRfi({
        pkg,
        raisedBy: contractor,
        layer: 'WMM',
        from,
        to,
        status: 'DRAFT',
      });
      return post(draft.id, 'submit', contractor);
    };

    expect((await submitWmm('10+000', '10+300')).status).toBe(200);
    const refused = await submitWmm('10+300', '10+500');
    expect(errorOf(refused)).toEqual([422, 'LAYER_NOT_READY']);
    expect(refused.body.message).toBe('GSB not approved on 10+300 to 10+500');
  });

  test('a remainder is resubmitted once, as the next revision', async () => {
    const { body } = await partial(await makeInspected(), '10+100', '10+400');
    const [first, second] = body.remainders;

    const results = [await resubmit(first), await resubmit(second), await resubmit(first)];

    expect(results.slice(0, 2).map((res) => [res.status, summary(res.body)])).toEqual([
      [201, 'PKG-1/GSB/0042/R3 10+000-10+100 DRAFT'],
      [201, 'PKG-1/GSB/0042/R4 10+400-10+500 DRAFT'],
    ]);
    expect(results[0].body.parentRfiId).toBe(first.id);
    expect(errorOf(results[2])).toEqual([409, 'ALREADY_RESUBMITTED']);
    expect(results[2].body.message).toBe('Already resubmitted as PKG-1/GSB/0042/R3');
  });

  test('a resubmitted remainder can be approved, and then the whole stretch is approved', async () => {
    const { body } = await partial(await makeInspected(), '10+000', '10+300');
    await makeRfi({ pkg, layer: 'SG', from: '10+000', to: '11+000', status: 'APPROVED' });

    const { body: draft } = await resubmit(body.remainders[0]);
    const { body: submitted } = await post(draft.id, 'submit', contractor);
    const { body: scheduled } = await post(draft.id, 'schedule', anita, {
      version: submitted.version,
      scheduledAt: NOW.toISOString(),
    });
    const { body: inspected } = await post(draft.id, 'inspect', anita, {
      version: scheduled.version,
      notes: 'Fixed well',
    });
    const approved = await post(draft.id, 'approve', anita, { version: inspected.version });
    expect(summary(approved.body)).toBe('PKG-1/GSB/0042/R2 10+300-10+500 APPROVED');
  });

  test('the original cannot be resubmitted', async () => {
    const { body } = await partial(await makeInspected(), '10+000', '10+300');
    expect(errorOf(await resubmit(body.approved))).toEqual([409, 'NOT_REJECTED']);
  });
});

describe('races', () => {
  test('partial approval and approval at once: exactly one wins', async () => {
    for (let i = 0; i < 5; i += 1) {
      const fields = { from: `${i}+000`, to: `${i}+500`, rfi_no: `PKG-1/GSB/${i}` };
      const rfi = await makeInspected(fields);
      const results = await Promise.all([
        partial(rfi, `${i}+000`, `${i}+300`),
        post(rfi.id, 'approve', ravi, { version: rfi.version }),
      ]);
      const [winner, loser] = [...results].sort((a, b) => a.status - b.status);
      expect([winner.status, ...errorOf(loser)]).toEqual([200, 409, 'STALE_RFI']);

      const { status } = await readRfi(rfi.id);
      const revisions = await db('rfis').where({ rfi_no: rfi.rfi_no });
      expect(revisions).toHaveLength(status === 'PARTLY_APPROVED' ? 2 : 1);
    }
  });

  test('two partial approvals at once: exactly one splits', async () => {
    const rfi = await makeInspected();
    const results = await Promise.all([
      partial(rfi, '10+000', '10+300'),
      partial(rfi, '10+200', '10+500'),
    ]);
    expect(results.map(errorOf).sort()).toEqual([
      [200, undefined],
      [409, 'STALE_RFI'],
    ]);
    expect(await db('rfis').where({ rfi_no: rfi.rfi_no })).toHaveLength(2);
  });

  test('two revisions of one number split at once get different revisions', async () => {
    for (let i = 0; i < 5; i += 1) {
      const no = { rfi_no: `PKG-1/GSB/${i}` };
      const first = await makeInspected({ ...no, revision: 1, from: `${i}+000`, to: `${i}+400` });
      const second = await makeInspected({ ...no, revision: 2, from: `${i}+500`, to: `${i}+900` });

      const results = await Promise.all([
        partial(first, `${i}+100`, `${i}+200`),
        partial(second, `${i}+600`, `${i}+700`),
      ]);

      expect(results.map(({ status }) => status)).toEqual([200, 200]);
      const revisions = await db('rfis').where(no).orderBy('revision').pluck('revision');
      expect(revisions).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  test('a split and a resubmit of the same number at once get different revisions', async () => {
    const rejected = await makeInspected({ status: 'REJECTED', from: '11+000', to: '11+500' });
    const rfi = await makeInspected({ revision: 1 });
    const trx = await db.transaction();
    await trx('rfis').where({ rfi_no: rfi.rfi_no }).forUpdate();

    const pending = [partial(rfi, '10+000', '10+300'), resubmit(rejected)].map((req) =>
      req.then((res) => res),
    );
    await waitForBlockedQueries(2);
    await trx.commit();

    const results = await Promise.all(pending);
    expect(results.map(({ status }) => status)).toEqual([200, 201]);
    const revisions = await db('rfis').where({ rfi_no: rfi.rfi_no }).pluck('revision');
    expect(revisions.sort()).toEqual([0, 1, 2, 3]);
  });
});

test('nothing is saved when the split fails half-way', async () => {
  const rfi = await makeInspected();
  await db.raw(`
    CREATE FUNCTION fail() RETURNS trigger AS $$
    BEGIN
      IF NEW.action = 'SPLIT_REMAINDER' THEN RAISE EXCEPTION 'audit is down'; END IF;
      RETURN NEW;
    END; $$ LANGUAGE plpgsql;
    CREATE TRIGGER fail BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail();`);

  expect((await partial(rfi, '10+100', '10+400')).status).toBe(500);

  expect(await db('rfis').select()).toEqual([rfi]);
  expect(await auditRows(rfi.id)).toEqual([]);
});
