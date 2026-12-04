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
const LATER = '2026-12-02T04:30:00.000Z';
const MINUTE_MS = 60_000;

const app = createApp();

let pkg;
let contractor;
let ravi;
let anita;

const post = (id, action, user, body) =>
  request(app).post(`/api/v1/rfis/${id}/${action}`).set('Authorization', bearer(user)).send(body);
const get = (id, user) => request(app).get(`/api/v1/rfis/${id}`).set('Authorization', bearer(user));

/** A valid body for each action on an RFI of the given version. */
const BODIES = {
  schedule: (version) => ({ version, scheduledAt: LATER }),
  inspect: (version) => ({ version, notes: 'Levels checked' }),
  approve: (version) => ({ version }),
  reject: (version) => ({ version, reason: 'Layer too thin' }),
};
const act = (rfi, action, user, fields) =>
  post(rfi.id, action, user, { ...BODIES[action](rfi.version), ...fields });

/** Inserts an RFI of the package under test; Ravi is assigned from SCHEDULED on. */
function make(status, fields) {
  const isUnassigned = ['DRAFT', 'SUBMITTED'].includes(status);
  return makeRfi({
    pkg,
    raisedBy: contractor,
    layer: 'EMB',
    status,
    assigned_engineer_id: isUnassigned ? null : ravi.id,
    ...fields,
  });
}

const makeRejected = (fields) =>
  make('REJECTED', { rfi_no: 'PKG-1/GSB/0042', layer: 'GSB', ...fields });

const resubmit = (rfi, user = contractor, fields) =>
  post(rfi.id, 'resubmit', user, { version: rfi.version, ...fields });

const readRfi = (id) => db('rfis').where({ id }).first();
const auditRows = (id) =>
  db('audit_log')
    .where({ entity: 'rfi', entity_id: String(id) })
    .orderBy('id');
const auditChanges = async (id) =>
  (await auditRows(id)).map((row) => [row.action, row.field, row.old_value, row.new_value]);
const errorOf = ({ status, body }) => [status, body.code];
const errorFields = ({ body }) => body.details.fields.map(({ field }) => field);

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

describe('happy path', () => {
  test('submit, schedule, inspect, approve', async () => {
    const draft = await make('DRAFT');

    const submitted = await post(draft.id, 'submit', contractor);
    const scheduled = await act(submitted.body, 'schedule', ravi, { note: 'Bring level book' });
    const inspected = await act(scheduled.body, 'inspect', ravi);
    const approved = await act(inspected.body, 'approve', ravi, { remarks: 'Good work' });

    const steps = [submitted, scheduled, inspected, approved];
    expect(steps.map(({ status, body }) => [status, body.status, body.version])).toEqual([
      [200, 'SUBMITTED', 2],
      [200, 'SCHEDULED', 3],
      [200, 'INSPECTED', 4],
      [200, 'APPROVED', 5],
    ]);
    const now = NOW.toISOString();
    expect(approved.body).toMatchObject({
      submittedAt: now,
      scheduledAt: LATER,
      scheduleNote: 'Bring level book',
      inspectedAt: now,
      inspectionNotes: 'Levels checked',
      decidedAt: now,
      decisionRemarks: 'Good work',
      updatedAt: now,
      assignedEngineer: { id: ravi.id, name: 'Ravi Kumar' },
      decidedBy: { id: ravi.id, name: 'Ravi Kumar' },
      rejectReason: null,
    });
  });

  test('audits each status and every field that was set', async () => {
    const rfi = await make('SUBMITTED');
    const scheduled = await act(rfi, 'schedule', ravi);
    const inspected = await act(scheduled.body, 'inspect', ravi);
    await act(inspected.body, 'approve', ravi, { remarks: 'Good work' });

    const now = NOW.toISOString();
    expect(await auditChanges(rfi.id)).toEqual([
      ['STATUS_CHANGE', 'status', 'SUBMITTED', 'SCHEDULED'],
      ['UPDATE', 'scheduled_at', null, LATER],
      ['UPDATE', 'assigned_engineer_id', null, ravi.id],
      ['STATUS_CHANGE', 'status', 'SCHEDULED', 'INSPECTED'],
      ['UPDATE', 'inspected_at', null, now],
      ['UPDATE', 'inspection_notes', null, 'Levels checked'],
      ['STATUS_CHANGE', 'status', 'INSPECTED', 'APPROVED'],
      ['UPDATE', 'decided_at', null, now],
      ['UPDATE', 'decided_by', null, ravi.id],
      ['UPDATE', 'decision_remarks', null, 'Good work'],
    ]);
    expect((await auditRows(rfi.id)).every((row) => row.actor_id === ravi.id)).toBe(true);
  });

  test('reject stores the reason and frees the stretch', async () => {
    const rfi = await make('INSPECTED');
    const { status, body } = await act(rfi, 'reject', ravi);

    expect(status).toBe(200);
    expect(body).toMatchObject({
      status: 'REJECTED',
      rejectReason: 'Layer too thin',
      decidedAt: NOW.toISOString(),
      decidedBy: { name: 'Ravi Kumar' },
    });
    await expect(make('SUBMITTED')).resolves.toBeDefined();
  });

  test('empty notes and remarks are stored as nothing', async () => {
    const rfi = await make('SUBMITTED');
    const { body } = await act(rfi, 'schedule', ravi, { note: '   ' });
    expect(body.scheduleNote).toBeNull();
  });
});

describe('who may act', () => {
  const FROM = {
    schedule: 'SUBMITTED',
    inspect: 'SCHEDULED',
    approve: 'INSPECTED',
    reject: 'INSPECTED',
  };
  const ACTIONS = Object.keys(FROM);

  test.each(ACTIONS.flatMap((action) => ['CONTRACTOR', 'PM', 'ADMIN'].map((r) => [action, r])))(
    '%s is refused for %s',
    async (action, role) => {
      const rfi = await make(FROM[action]);
      const user = role === 'CONTRACTOR' ? contractor : await makeUser({ role });
      await assignUserToPackage(user, pkg);
      expect(errorOf(await act(rfi, action, user))).toEqual([403, 'FORBIDDEN_ROLE']);
      expect(await readRfi(rfi.id)).toEqual(rfi);
    },
  );

  test.each(ACTIONS)('%s answers 404 for an engineer of another package', async (action) => {
    const stranger = await makeUser({ role: 'ENGINEER' });
    const rfi = await make(FROM[action]);
    expect(errorOf(await act(rfi, action, stranger))).toEqual([404, 'NOT_FOUND']);
  });

  test.each(['inspect', 'approve', 'reject'])(
    '%s is refused for an engineer who is not assigned',
    async (action) => {
      const rfi = await make(FROM[action]);
      const res = await act(rfi, action, anita);
      expect(errorOf(res)).toEqual([403, 'NOT_ASSIGNED']);
      expect(res.body.message).toBe('This RFI is assigned to Ravi Kumar');
      expect(await readRfi(rfi.id)).toEqual(rfi);
      expect(await auditRows(rfi.id)).toEqual([]);
    },
  );

  test('any engineer of the package can schedule and becomes the assigned engineer', async () => {
    const rfi = await make('SUBMITTED');
    const { body } = await act(rfi, 'schedule', anita);
    expect(body.assignedEngineer).toEqual({ id: anita.id, name: 'Anita Singh' });
    expect(errorOf(await act(body, 'inspect', ravi))).toEqual([403, 'NOT_ASSIGNED']);
    expect((await act(body, 'inspect', anita)).status).toBe(200);
  });

  describe('when the assigned engineer was deactivated', () => {
    beforeEach(() => db('users').where({ id: ravi.id }).update({ active: false }));

    test.each(['inspect', 'approve', 'reject'])(
      'another engineer of the package can %s and becomes the assigned engineer',
      async (action) => {
        const rfi = await make(FROM[action]);
        const res = await act(rfi, action, anita);
        expect(res.status).toBe(200);
        expect(res.body.assignedEngineer).toEqual({ id: anita.id, name: 'Anita Singh' });
        expect(await auditRows(rfi.id)).toContainEqual(
          expect.objectContaining({
            action: 'UPDATE',
            field: 'assigned_engineer_id',
            old_value: ravi.id,
            new_value: anita.id,
          }),
        );
      },
    );

    test('the queue of the other engineer offers the actions', async () => {
      const rfi = await make('INSPECTED');
      const { body } = await get(rfi.id, anita);
      expect(body.allowedActions).toEqual(['approve', 'reject', 'partialApprove']);
    });

    test('an engineer of another package still cannot', async () => {
      const stranger = await makeUser({ role: 'ENGINEER' });
      const rfi = await make('INSPECTED');
      expect(errorOf(await act(rfi, 'approve', stranger))).toEqual([404, 'NOT_FOUND']);
    });

    test('a partial approval also takes over', async () => {
      const rfi = await make('INSPECTED', { layer: 'EMB' });
      const res = await post(rfi.id, 'partial-approve', anita, {
        version: rfi.version,
        approvedFrom: '10+000',
        approvedTo: '10+300',
        reason: 'Cracks after 10+300',
      });
      expect(res.status).toBe(200);
      expect(res.body.approved.assignedEngineer.id).toBe(anita.id);
    });
  });
});

describe('input', () => {
  test.each([
    ['schedule', 'SUBMITTED', { version: undefined }, 'version'],
    ['schedule', 'SUBMITTED', { version: '1' }, 'version'],
    ['schedule', 'SUBMITTED', { scheduledAt: undefined }, 'scheduledAt'],
    ['schedule', 'SUBMITTED', { scheduledAt: '2026-12-02' }, 'scheduledAt'],
    ['schedule', 'SUBMITTED', { scheduledAt: '2026-13-45T00:00:00Z' }, 'scheduledAt'],
    ['inspect', 'SCHEDULED', { notes: ' abcd ' }, 'notes'],
    ['inspect', 'SCHEDULED', { notes: undefined }, 'notes'],
    ['approve', 'INSPECTED', { version: 0 }, 'version'],
    ['approve', 'INSPECTED', { remarks: 'x'.repeat(2001) }, 'remarks'],
    ['reject', 'INSPECTED', { reason: undefined }, 'reason'],
    ['reject', 'INSPECTED', { reason: 'bad' }, 'reason'],
  ])('%s of a %s RFI refuses %j', async (action, status, fields, field) => {
    const rfi = await make(status);
    const res = await act(rfi, action, ravi, fields);
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(errorFields(res)).toEqual([field]);
    expect(await readRfi(rfi.id)).toEqual(rfi);
  });

  test.each([
    [-5 * MINUTE_MS, 200],
    [-5 * MINUTE_MS - 1, 400],
    [0, 200],
  ])('a visit %i ms from now: %i', async (offset, status) => {
    const rfi = await make('SUBMITTED');
    const scheduledAt = new Date(NOW.getTime() + offset).toISOString();
    const res = await act(rfi, 'schedule', ravi, { scheduledAt });
    expect(res.status).toBe(status);
    if (status === 400) expect(res.body.code).toBe('SCHEDULE_IN_PAST');
  });

  test('accepts a time with an offset', async () => {
    const rfi = await make('SUBMITTED');
    const res = await act(rfi, 'schedule', ravi, { scheduledAt: '2026-12-02T10:00:00+05:30' });
    expect(res.body.scheduledAt).toBe('2026-12-02T04:30:00.000Z');
  });
});

describe('skipping steps', () => {
  test.each([
    [
      'approve',
      'SUBMITTED',
      'Cannot move an RFI from SUBMITTED to APPROVED. Allowed next: SCHEDULED.',
    ],
    [
      'inspect',
      'SUBMITTED',
      'Cannot move an RFI from SUBMITTED to INSPECTED. Allowed next: SCHEDULED.',
    ],
    [
      'reject',
      'SCHEDULED',
      'Cannot move an RFI from SCHEDULED to REJECTED. Allowed next: INSPECTED.',
    ],
    [
      'schedule',
      'SCHEDULED',
      'Cannot move an RFI from SCHEDULED to SCHEDULED. Allowed next: INSPECTED.',
    ],
    ['schedule', 'DRAFT', 'Cannot move an RFI from DRAFT to SCHEDULED. Allowed next: SUBMITTED.'],
    ['reject', 'APPROVED', 'Cannot move an RFI from APPROVED to REJECTED. Allowed next: REVOKED.'],
    ['approve', 'REJECTED', 'Cannot move an RFI from REJECTED to APPROVED. REJECTED is final.'],
  ])('%s of a %s RFI is refused', async (action, status, message) => {
    const rfi = await make(status);
    const res = await act(rfi, action, ravi);
    expect(errorOf(res)).toEqual([409, 'INVALID_TRANSITION']);
    expect(res.body.message).toBe(message);
    expect(await auditRows(rfi.id)).toEqual([]);
  });
});

describe('stale version', () => {
  test('names who decided and when', async () => {
    const rfi = await make('INSPECTED', { version: 4 });
    await act(rfi, 'approve', ravi);

    const res = await act(rfi, 'reject', ravi);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'STALE_RFI',
      message:
        'This RFI was already approved by Ravi Kumar at 01 Dec 2026, 14:02 IST. ' +
        'Refresh to see the latest.',
      details: { currentStatus: 'APPROVED', currentVersion: 5 },
    });
  });

  test.each([
    ['SUBMITTED', 'schedule', 'changed by someone else'],
    ['SCHEDULED', 'schedule', 'scheduled by Ravi Kumar'],
    ['INSPECTED', 'approve', 'inspected by Ravi Kumar'],
    ['REJECTED', 'approve', 'rejected by Anita Singh'],
    ['PARTLY_APPROVED', 'approve', 'partly approved by Anita Singh'],
  ])('a %s RFI: %s answers "%s"', async (status, action, change) => {
    const rfi = await make(status, { version: 7, decided_by: anita.id, updated_at: NOW });
    const res = await act({ ...rfi, version: 6 }, action, ravi);
    expect(errorOf(res)).toEqual([409, 'STALE_RFI']);
    expect(res.body.message).toBe(
      `This RFI was already ${change} at 01 Dec 2026, 14:02 IST. Refresh to see the latest.`,
    );
  });

  test('changes nothing', async () => {
    const rfi = await make('INSPECTED', { version: 4 });
    await act({ ...rfi, version: 3 }, 'approve', ravi);
    expect(await readRfi(rfi.id)).toEqual(rfi);
    expect(await auditRows(rfi.id)).toEqual([]);
  });

  test('is refused also for a version from the future', async () => {
    const rfi = await make('INSPECTED', { version: 4 });
    const res = await act({ ...rfi, version: 5 }, 'approve', ravi);
    expect(errorOf(res)).toEqual([409, 'STALE_RFI']);
  });
});

describe('two actions at once', () => {
  /** Checks that one result succeeded, the other is stale, and only one change was audited. */
  async function expectOneWinner(rfi, results) {
    const [winner, loser] = [...results].sort((a, b) => a.status - b.status);
    expect([winner.status, ...errorOf(loser)]).toEqual([200, 409, 'STALE_RFI']);
    expect(loser.body.details).toEqual({
      currentStatus: winner.body.status,
      currentVersion: rfi.version + 1,
    });
    expect(await readRfi(rfi.id)).toMatchObject({
      status: winner.body.status,
      version: rfi.version + 1,
    });
    const statusChanges = (await auditRows(rfi.id)).filter((r) => r.action === 'STATUS_CHANGE');
    expect(statusChanges.map((row) => [row.old_value, row.new_value])).toEqual([
      [rfi.status, winner.body.status],
    ]);
    return { winner, loser };
  }

  test('approve and reject from two sessions: exactly one wins', async () => {
    for (let km = 0; km < 10; km += 1) {
      const rfi = await make('INSPECTED', { from: `${km}+000`, to: `${km}+500`, version: 4 });
      const results = await Promise.all([act(rfi, 'approve', ravi), act(rfi, 'reject', ravi)]);
      const { winner, loser } = await expectOneWinner(rfi, results);
      const verb = winner.body.status.toLowerCase();
      expect(loser.body.message).toMatch(`already ${verb} by Ravi Kumar at 01 Dec 2026, 14:02 IST`);
    }
  });

  test('two engineers schedule the same RFI: exactly one is assigned', async () => {
    const rfi = await make('SUBMITTED');
    const results = await Promise.all([act(rfi, 'schedule', ravi), act(rfi, 'schedule', anita)]);
    const { winner, loser } = await expectOneWinner(rfi, results);
    expect(loser.body.message).toMatch(`scheduled by ${winner.body.assignedEngineer.name}`);
  });

  test('both pass the checks before either writes: still exactly one wins', async () => {
    const rfi = await make('INSPECTED', { version: 4 });
    const trx = await db.transaction();
    await trx('rfis').where({ id: rfi.id }).forUpdate().first();

    const pending = ['approve', 'reject'].map((action) => act(rfi, action, ravi).then((r) => r));
    await waitForBlockedQueries(2);
    await trx.commit();

    await expectOneWinner(rfi, await Promise.all(pending));
  });
});

test('numbers follow the assignment: PKG-1/WMM/0001, then PKG-1/WMM/0001/R1', async () => {
  await make('APPROVED', { layer: 'GSB', from: '10+000', to: '11+000' });
  const draft = await make('DRAFT', { layer: 'WMM', from: '10+000', to: '11+000' });

  const { body: submitted } = await post(draft.id, 'submit', contractor);
  const { body: scheduled } = await act(submitted, 'schedule', ravi);
  const { body: inspected } = await act(scheduled, 'inspect', ravi);
  const { body: rejected } = await act(inspected, 'reject', ravi);
  const { body: revision } = await resubmit(rejected);
  const { body: resubmitted } = await post(revision.id, 'submit', contractor);

  expect([submitted, rejected].map((rfi) => [rfi.rfiNo, rfi.displayNo])).toEqual(
    Array(2).fill(['PKG-1/WMM/0001', 'PKG-1/WMM/0001']),
  );
  expect([revision, resubmitted].map((rfi) => [rfi.rfiNo, rfi.displayNo])).toEqual(
    Array(2).fill(['PKG-1/WMM/0001', 'PKG-1/WMM/0001/R1']),
  );
});

describe('resubmit', () => {
  test('creates the next revision as a draft and leaves the source as it is', async () => {
    const source = await makeRejected({ description: 'Both sides', version: 5 });

    const { status, body } = await resubmit(source);

    expect(status).toBe(201);
    expect(body).toMatchObject({
      rfiNo: 'PKG-1/GSB/0042',
      revision: 1,
      displayNo: 'PKG-1/GSB/0042/R1',
      status: 'DRAFT',
      parentRfiId: source.id,
      version: 1,
      layer: { code: 'GSB' },
      chFrom: source.ch_from,
      chTo: source.ch_to,
      description: 'Both sides',
      raisedBy: { name: 'Suresh' },
      createdAt: NOW.toISOString(),
      submittedAt: null,
      rejectReason: null,
      assignedEngineer: null,
      decidedBy: null,
    });
    expect(await readRfi(source.id)).toEqual(source);
  });

  test('writes one RESUBMIT audit row that links the source', async () => {
    const source = await makeRejected();
    const { body } = await resubmit(source);

    const rows = await auditRows(body.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'RESUBMIT',
      old_value: null,
      actor_id: contractor.id,
      new_value: { id: body.id, parent_rfi_id: source.id, revision: 1, status: 'DRAFT' },
    });
    expect(await auditRows(source.id)).toEqual([]);
  });

  test('refuses a second resubmit of the same source and names the first', async () => {
    const source = await makeRejected();
    await resubmit(source);
    const res = await resubmit(source);
    expect(errorOf(res)).toEqual([409, 'ALREADY_RESUBMITTED']);
    expect(res.body.message).toBe('Already resubmitted as PKG-1/GSB/0042/R1');
  });

  test('a rejected R1 is resubmitted as R2, while the first stays used', async () => {
    const source = await makeRejected();
    const { body: first } = await resubmit(source);
    await db('rfis').where({ id: first.id }).update({ status: 'REJECTED' });

    const second = await resubmit(first);

    expect(second.body).toMatchObject({
      displayNo: 'PKG-1/GSB/0042/R2',
      parentRfiId: first.id,
    });
    expect(errorOf(await resubmit(source))).toEqual([409, 'ALREADY_RESUBMITTED']);
  });

  test('two rejected leftovers of one RFI can both be resubmitted', async () => {
    const approvedPart = await makeRejected({ status: 'PARTLY_APPROVED', to: '10+200' });
    const leftover = { parent_rfi_id: approvedPart.id };
    const r1 = await makeRejected({ ...leftover, revision: 1, from: '10+200', to: '10+300' });
    const r2 = await makeRejected({ ...leftover, revision: 2, from: '10+300', to: '10+500' });

    const results = await Promise.all([resubmit(r1), resubmit(r2)]);

    expect(results.map(({ status }) => status)).toEqual([201, 201]);
    expect(results.map(({ body }) => body.revision).sort()).toEqual([3, 4]);
    expect(results.map(({ body }) => body.parentRfiId)).toEqual([r1.id, r2.id]);
  });

  test('two resubmits at the same time create one revision', async () => {
    const source = await makeRejected();
    const results = await Promise.all([resubmit(source), resubmit(source)]);
    expect(results.map(errorOf).sort()).toEqual([
      [201, undefined],
      [409, 'ALREADY_RESUBMITTED'],
    ]);
    expect(await db('rfis').where({ parent_rfi_id: source.id })).toHaveLength(1);
  });

  test('is possible again after the draft was deleted', async () => {
    const source = await makeRejected();
    const { body: draft } = await resubmit(source);
    await request(app).delete(`/api/v1/rfis/${draft.id}`).set('Authorization', bearer(contractor));
    expect((await resubmit(source)).body.displayNo).toBe('PKG-1/GSB/0042/R1');
  });

  test.each(['DRAFT', 'SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'PARTLY_APPROVED'])(
    'refuses a %s RFI',
    async (status) => {
      const res = await resubmit(await make(status));
      expect(errorOf(res)).toEqual([409, 'NOT_REJECTED']);
      expect(res.body.message).toBe('Only rejected RFIs can be resubmitted');
    },
  );

  test('refuses engineers, other contractors, a stale and a missing version', async () => {
    const source = await makeRejected({ version: 5 });
    const results = [
      await resubmit(source, ravi),
      await resubmit(source, await makeUser()),
      await resubmit(source, contractor, { version: 4 }),
      await resubmit(source, contractor, { version: undefined }),
    ];
    expect(results.map(errorOf)).toEqual([
      [403, 'FORBIDDEN_ROLE'],
      [404, 'NOT_FOUND'],
      [409, 'STALE_RFI'],
      [400, 'VALIDATION_ERROR'],
    ]);
  });

  test('the new draft can be edited and submitted; submit checks the rules again', async () => {
    const source = await makeRejected({ from: '10+000', to: '10+500' });
    const { body: draft } = await resubmit(source);

    expect((await post(draft.id, 'submit', contractor)).body.message).toBe(
      'SG not approved on 10+000 to 10+500',
    );

    await make('APPROVED', { layer: 'SG', from: '10+000', to: '10+400' });
    const edited = await request(app)
      .put(`/api/v1/rfis/${draft.id}`)
      .set('Authorization', bearer(contractor))
      .send({ chTo: '10+400' });
    expect(edited.status).toBe(200);
    expect((await post(draft.id, 'submit', contractor)).body).toMatchObject({
      displayNo: 'PKG-1/GSB/0042/R1',
      status: 'SUBMITTED',
    });
  });

  test('a revision cannot move to another layer or package', async () => {
    const otherPackage = await makePackage({
      contractor_company_id: contractor.company_id,
    });
    const { body: draft } = await resubmit(await makeRejected());
    for (const body of [{ layerCode: 'WMM' }, { packageId: otherPackage.id }]) {
      const res = await request(app)
        .put(`/api/v1/rfis/${draft.id}`)
        .set('Authorization', bearer(contractor))
        .send(body);
      expect(errorOf(res)).toEqual([422, 'REVISION_TARGET_FIXED']);
      expect(res.body.message).toBe('PKG-1/GSB/0042/R1 must keep its package and layer');
    }
  });
});

describe('allowedActions', () => {
  const EXPECTED = [
    ['DRAFT', ['submit', 'edit', 'delete'], [], []],
    ['SUBMITTED', [], ['schedule'], ['schedule']],
    ['SCHEDULED', [], ['inspect'], []],
    ['INSPECTED', [], ['approve', 'reject', 'partialApprove'], []],
    // Variant B: any engineer of the package may revoke an approval.
    ['APPROVED', [], ['revoke'], ['revoke']],
    ['REJECTED', ['resubmit'], [], []],
    ['PARTLY_APPROVED', [], ['revoke'], ['revoke']],
  ];

  test.each(EXPECTED)('%s', async (status, forContractor, forAssigned, forOtherEngineer) => {
    const rfi = await make(status);
    const actionsOf = async (user) => (await get(rfi.id, user)).body.allowedActions;

    expect(await actionsOf(contractor)).toEqual(forContractor);
    expect(await actionsOf(ravi)).toEqual(forAssigned);
    expect(await actionsOf(anita)).toEqual(forOtherEngineer);
    expect(await actionsOf(await makeUser({ role: 'ADMIN' }))).toEqual([]);
  });

  test('a rejected RFI that was resubmitted cannot be resubmitted again', async () => {
    const source = await makeRejected();
    const { body: draft } = await resubmit(source);
    const { body } = await get(source.id, contractor);
    expect(body.allowedActions).toEqual([]);
    expect(body.revisionChain.map((rfi) => rfi.id)).toEqual([source.id, draft.id]);
  });
});
