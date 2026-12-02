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
import { closeDb, resetDb } from '../helpers/testDb.js';

const NOW = new Date('2026-06-15T06:00:00Z');
const DAY_MS = 24 * 3_600_000;
const daysAgo = (days) => new Date(NOW.getTime() - days * DAY_MS);

const app = createApp();

let pkg;
let contractor;
let engineer;
let otherEngineer;

const send = (method, path, user, body) => {
  const req = request(app)[method](`/api/v1${path}`).set('Authorization', bearer(user));
  return body ? req.send(body) : req;
};
const errorOf = ({ status, body }) => [status, body.code];

const make = (layer, from, to, status, fields = {}) =>
  makeRfi({ pkg, layer, from, to, status, raisedBy: contractor, ...fields });
const approved = (layer, from, to, days = 20, fields = {}) =>
  make(layer, from, to, 'APPROVED', {
    decided_at: daysAgo(days),
    decided_by: engineer.id,
    assigned_engineer_id: engineer.id,
    ...fields,
  });

const revoke = (rfi, body = {}, user = engineer) =>
  send('post', `/rfis/${rfi.id}/revoke`, user, {
    version: rfi.version,
    labTestRef: 'LT-45',
    reason: 'Density 91%, below 95%',
    ...body,
  });
const getRfi = async (rfi, user = engineer) => (await send('get', `/rfis/${rfi.id}`, user)).body;
const progressOf = async (code, asOn) => {
  const query = asOn ? `?asOn=${asOn}` : '';
  const { body } = await send('get', `/packages/${pkg.id}/progress${query}`, engineer);
  return body.layers.find(({ layer }) => layer.code === code);
};
const auditOf = (rfi) =>
  db('audit_log')
    .where({ entity: 'rfi', entity_id: String(rfi.id) })
    .orderBy('id');

/** EMB and SG approved on the whole test stretch, so GSB and WMM may be built on it. */
async function prepareBase() {
  await approved('EMB', '0+000', '20+000', 60);
  await approved('SG', '0+000', '20+000', 50);
}

beforeEach(async () => {
  await resetDb();
  clock.setNow(NOW);
  await Promise.all(['EMB', 'SG', 'GSB', 'WMM', 'DBM', 'BC'].map(getLayer));
  pkg = await makePackage();
  contractor = await makeUser({ name: 'Suresh', company_id: pkg.contractor_company_id });
  engineer = await makeUser({ name: 'Ravi', role: 'ENGINEER' });
  otherEngineer = await makeUser({ name: 'Anita', role: 'ENGINEER' });
  await assignUserToPackage(engineer, pkg);
  await assignUserToPackage(otherEngineer, pkg);
  await prepareBase();
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('revoke', () => {
  test('takes the whole approval back, and progress drops by it', async () => {
    const gsb = await approved('GSB', '4+000', '5+000', 16);
    expect((await progressOf('GSB')).doneKm).toBe(1);

    const res = await revoke(gsb, {}, otherEngineer);

    expect(res.status).toBe(200);
    expect(res.body.revoked).toMatchObject({
      status: 'REVOKED',
      chFromLabel: '4+000',
      chToLabel: '5+000',
      labTestRef: 'LT-45',
      revokeReason: 'Density 91%, below 95%',
      revokedBy: { id: otherEngineer.id, name: 'Anita' },
      revokedAt: NOW.toISOString(),
    });
    expect(res.body.approved).toEqual([]);
    expect((await progressOf('GSB')).doneKm).toBe(0);
  });

  test('flags live work above, and progress of the layer above drops too', async () => {
    const gsb = await approved('GSB', '4+000', '5+000', 16);
    const wmmApproved = await approved('WMM', '4+000', '4+500', 5);
    const wmmSubmitted = await make('WMM', '4+500', '5+000', 'SUBMITTED');
    const dbm = await make('DBM', '4+000', '4+300', 'SUBMITTED');
    const wmmDraft = await make('WMM', '4+600', '4+900', 'DRAFT');
    const wmmElsewhere = await approved('WMM', '5+000', '5+500', 5);
    expect((await progressOf('WMM')).doneKm).toBe(1);

    const res = await revoke(gsb);

    const reason = 'GSB approval revoked on 4+000 to 5+000 (lab test LT-45)';
    expect(res.body.atRisk.map(({ id }) => id).sort()).toEqual(
      [wmmApproved.id, wmmSubmitted.id, dbm.id].sort(),
    );
    for (const rfi of [wmmApproved, wmmSubmitted, dbm]) {
      expect(await getRfi(rfi)).toMatchObject({
        atRisk: true,
        atRiskReason: reason,
        atRiskSince: NOW.toISOString(),
      });
      const flags = (await auditOf(rfi)).filter(({ action }) => action === 'FLAG_AT_RISK');
      expect(flags).toHaveLength(1);
      expect(flags[0]).toMatchObject({ field: 'at_risk', new_value: reason });
    }
    expect((await getRfi(wmmDraft)).atRisk).toBe(false);
    expect((await getRfi(wmmElsewhere)).atRisk).toBe(false);

    // GSB drops by 1.0 km; WMM by the 0.5 km at risk, which is shown apart.
    expect(await progressOf('GSB')).toMatchObject({ doneKm: 0, atRiskKm: 0 });
    expect(await progressOf('WMM')).toMatchObject({ doneKm: 0.5, atRiskKm: 0.5 });

    const summary = (await send('get', `/packages/${pkg.id}/summary`, engineer)).body;
    expect(summary.atRiskCount).toBe(3);
  });

  test('"as on" a day before the revoke shows the figures of then', async () => {
    const gsb = await approved('GSB', '4+000', '5+000', 16);
    await approved('WMM', '4+000', '4+500', 5);
    await revoke(gsb);

    expect(await progressOf('GSB', '2026-06-14')).toMatchObject({ doneKm: 1, atRiskKm: 0 });
    expect(await progressOf('WMM', '2026-06-14')).toMatchObject({ doneKm: 0.5, atRiskKm: 0 });
    const { body } = await send(
      'get',
      `/packages/${pkg.id}/planned-vs-actual?asOn=2026-06-14`,
      engineer,
    );
    expect(body.layers.find(({ layer }) => layer.code === 'GSB').todayActualKm).toBe(1);
  });

  test('a part in the middle: the rest stays approved as new revisions', async () => {
    const gsb = await approved('GSB', '4+000', '5+000', 16, { rfi_no: 'P/GSB/0042' });

    const res = await revoke(gsb, { revokedFrom: '4+200', revokedTo: '4+600' });

    expect(res.status).toBe(200);
    const show = (rfi) => `${rfi.displayNo} ${rfi.chFromLabel}-${rfi.chToLabel} ${rfi.status}`;
    expect([res.body.revoked, ...res.body.approved].map(show)).toEqual([
      'P/GSB/0042 4+200-4+600 REVOKED',
      'P/GSB/0042/R1 4+000-4+200 APPROVED',
      'P/GSB/0042/R2 4+600-5+000 APPROVED',
    ]);
    for (const part of res.body.approved) {
      expect(part).toMatchObject({ decidedAt: daysAgo(16).toISOString(), parentRfiId: gsb.id });
    }
    expect((await progressOf('GSB')).doneKm).toBe(0.6);
    expect((await progressOf('GSB', '2026-06-14')).doneKm).toBe(1);

    const split = (await auditOf(gsb)).find(({ action }) => action === 'REVOKE_SPLIT');
    expect(split.new_value).toEqual({
      revoked: { chFrom: '4+200', chTo: '4+600' },
      kept: [
        { id: res.body.approved[0].id, revision: 1, chFrom: '4+000', chTo: '4+200' },
        { id: res.body.approved[1].id, revision: 2, chFrom: '4+600', chTo: '5+000' },
      ],
    });
  });

  test('only flags work above the revoked part', async () => {
    const gsb = await approved('GSB', '4+000', '5+000', 16);
    const inside = await make('WMM', '4+300', '4+500', 'SUBMITTED');
    const outside = await make('WMM', '4+600', '4+800', 'SUBMITTED');

    await revoke(gsb, { revokedFrom: '4+200', revokedTo: '4+400' });

    expect((await getRfi(inside)).atRisk).toBe(true);
    expect((await getRfi(outside)).atRisk).toBe(false);
  });

  test.each([
    ['a contractor', async (gsb) => revoke(gsb, {}, contractor), 403, 'FORBIDDEN_ROLE'],
    [
      'an engineer of another package',
      async (gsb) => revoke(gsb, {}, await makeUser({ role: 'ENGINEER' })),
      404,
      'NOT_FOUND',
    ],
    ['a missing reason', (gsb) => revoke(gsb, { reason: '' }), 400, 'VALIDATION_ERROR'],
    ['a missing lab test', (gsb) => revoke(gsb, { labTestRef: ' ' }), 400, 'VALIDATION_ERROR'],
    ['an old version', (gsb) => revoke(gsb, { version: gsb.version + 1 }), 409, 'STALE_RFI'],
    [
      'a part outside',
      (gsb) => revoke(gsb, { revokedFrom: '3+900', revokedTo: '4+100' }),
      422,
      'INVALID_REVOKE',
    ],
    ['one end only', (gsb) => revoke(gsb, { revokedFrom: '4+100' }), 400, 'VALIDATION_ERROR'],
  ])('%s is refused', async (_name, call, status, code) => {
    const gsb = await approved('GSB', '4+000', '5+000');
    expect(errorOf(await call(gsb))).toEqual([status, code]);
    expect((await getRfi(gsb)).status).toBe('APPROVED');
  });

  test('only approved and partly approved RFIs can be revoked', async () => {
    const submitted = await make('GSB', '4+000', '5+000', 'SUBMITTED');
    expect(errorOf(await revoke(submitted))).toEqual([409, 'INVALID_TRANSITION']);
    const partly = await approved('GSB', '6+000', '7+000', 10, { status: 'PARTLY_APPROVED' });
    expect((await revoke(partly)).status).toBe(200);
  });

  test('with variant B switched off there is no revoke', async () => {
    await db('variant_settings').where({ code: 'B' }).update({ enabled: false });
    const gsb = await approved('GSB', '4+000', '5+000');
    expect((await getRfi(gsb)).allowedActions).toEqual([]);
    expect(errorOf(await revoke(gsb))).toEqual([409, 'VARIANT_DISABLED']);
  });
});

describe('after a revoke', () => {
  let gsb;
  let wmm;

  beforeEach(async () => {
    gsb = await approved('GSB', '4+000', '5+000', 16);
    wmm = await make('WMM', '4+000', '4+500', 'INSPECTED', { assigned_engineer_id: engineer.id });
    await revoke(gsb);
    wmm = await getRfi(wmm);
  });

  const submitDraft = async (layer, from, to) => {
    const draft = await make(layer, from, to, 'DRAFT');
    return send('post', `/rfis/${draft.id}/submit`, contractor);
  };

  test('new work of the layer above on that stretch is refused by the layer rule', async () => {
    const res = await submitDraft('WMM', '4+500', '5+000');
    expect(errorOf(res)).toEqual([422, 'LAYER_NOT_READY']);
    expect(res.body.message).toBe('GSB not approved on 4+500 to 5+000');
  });

  test('approving work at risk is refused, rejecting it is not', async () => {
    expect(wmm.allowedActions).toEqual(['reject']);
    const res = await send('post', `/rfis/${wmm.id}/approve`, engineer, { version: wmm.version });
    expect(errorOf(res)).toEqual([422, 'RFI_AT_RISK']);
    expect(res.body.message).toBe(
      `${wmm.displayNo} is at risk: GSB approval revoked on 4+000 to 5+000 (lab test LT-45). ` +
        'It can be rejected, or approved once the layers below are approved again.',
    );
    const partial = await send('post', `/rfis/${wmm.id}/partial-approve`, engineer, {
      version: wmm.version,
      approvedFrom: '4+000',
      approvedTo: '4+200',
      reason: 'Only the first part',
    });
    expect(errorOf(partial)).toEqual([422, 'RFI_AT_RISK']);
    const reject = await send('post', `/rfis/${wmm.id}/reject`, engineer, {
      version: wmm.version,
      reason: 'GSB below failed',
    });
    expect(reject.status).toBe(200);
  });

  test('the strip shows the revoked GSB and the WMM at risk', async () => {
    const { body } = await send('get', `/packages/${pkg.id}/strip`, engineer);
    const segment = (code, from) =>
      body.layers.find(({ layer }) => layer.code === code).segments.find((s) => s.from === from);
    expect(segment('GSB', 4000)).toMatchObject({ to: 5000, status: 'REVOKED' });
    expect(segment('WMM', 4000)).toMatchObject({ to: 4500, status: 'AT_RISK' });
  });

  test('a new GSB RFI on the revoked range is allowed, and its approval clears the risk', async () => {
    const res = await submitDraft('GSB', '4+000', '5+000');
    expect(res.status).toBe(200);
    expect((await getRfi(wmm)).atRisk).toBe(true);

    await db('rfis')
      .where({ id: res.body.id })
      .update({ status: 'INSPECTED', assigned_engineer_id: engineer.id });
    const fixed = await getRfi(res.body);
    const approval = await send('post', `/rfis/${fixed.id}/approve`, engineer, {
      version: fixed.version,
    });
    expect(approval.status).toBe(200);

    const after = await getRfi(wmm);
    expect(after).toMatchObject({
      atRisk: false,
      allowedActions: ['approve', 'reject', 'partialApprove'],
    });
    const clear = (await auditOf(wmm)).find(({ action }) => action === 'CLEAR_AT_RISK');
    expect(clear).toMatchObject({ field: 'at_risk', new_value: null });
    expect((await progressOf('GSB')).doneKm).toBe(1);
  });
});

test('clearing goes bottom-up: a cleared WMM lets the DBM above it clear too', async () => {
  const gsb = await approved('GSB', '4+000', '5+000', 16);
  const wmm = await approved('WMM', '4+000', '5+000', 10);
  const dbm = await make('DBM', '4+000', '4+500', 'SUBMITTED');
  await revoke(gsb);
  expect([(await getRfi(wmm)).atRisk, (await getRfi(dbm)).atRisk]).toEqual([true, true]);

  // DBM on top of the WMM at risk is refused by the normal layer rule.
  const draft = await make('DBM', '4+500', '5+000', 'DRAFT');
  const refused = await send('post', `/rfis/${draft.id}/submit`, contractor);
  expect(refused.body).toMatchObject({
    code: 'LAYER_NOT_READY',
    message: 'WMM not approved on 4+500 to 5+000',
  });

  const fixed = await make('GSB', '4+000', '5+000', 'INSPECTED', {
    assigned_engineer_id: engineer.id,
  });
  await send('post', `/rfis/${fixed.id}/approve`, engineer, { version: fixed.version });

  expect([(await getRfi(wmm)).atRisk, (await getRfi(dbm)).atRisk]).toEqual([false, false]);
  expect((await progressOf('WMM')).doneKm).toBe(1);
});

test('a partial fix clears only the work it supports again', async () => {
  const gsb = await approved('GSB', '4+000', '5+000', 16);
  const left = await make('WMM', '4+000', '4+500', 'SUBMITTED');
  const right = await make('WMM', '4+500', '5+000', 'SUBMITTED');
  await revoke(gsb);

  const fixed = await make('GSB', '4+000', '4+500', 'INSPECTED', {
    assigned_engineer_id: engineer.id,
  });
  await send('post', `/rfis/${fixed.id}/approve`, engineer, { version: fixed.version });

  expect((await getRfi(left)).atRisk).toBe(false);
  expect((await getRfi(right)).atRisk).toBe(true);
});
