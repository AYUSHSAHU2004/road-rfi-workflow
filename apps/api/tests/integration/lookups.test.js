import { LAYERS } from '@rfi/shared';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clock } from '../../src/common/clock.js';
import { bearer } from '../helpers/auth.js';
import {
  assignUserToPackage,
  getLayer,
  makeCompany,
  makePackage,
  makeRfi,
  makeUser,
} from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const app = createApp();

let pkg1;
let pkg2;
let contractor;
let engineer;
let pm;
let admin;

const get = (path, user) => request(app).get(`/api/v1${path}`).set('Authorization', bearer(user));
const errorOf = ({ status, body }) => [status, body.code];

beforeEach(async () => {
  await resetDb();
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  const shree = await makeCompany({ name: 'Shree Infra' });
  pkg1 = await makePackage({ code: 'PKG-1', name: 'Section A', contractor_company_id: shree.id });
  pkg2 = await makePackage({ code: 'PKG-2' });
  contractor = await makeUser({ company_id: shree.id });
  engineer = await makeUser({ name: 'Ravi Kumar', role: 'ENGINEER' });
  pm = await makeUser({ role: 'PM' });
  admin = await makeUser({ role: 'ADMIN' });
  await assignUserToPackage(engineer, pkg1);
  await assignUserToPackage(pm, pkg1);
  await assignUserToPackage(pm, pkg2);
});

afterEach(() => clock.reset());
afterAll(closeDb);

test.each(['/layers', '/packages', '/packages/1', '/engineers?packageId=1', '/packages/1/summary'])(
  '%s needs a login',
  async (path) => {
    expect((await request(app).get(`/api/v1${path}`)).status).toBe(401);
  },
);

test('GET /layers lists the layers from the bottom up, for every role', async () => {
  for (const user of [contractor, engineer, pm, admin]) {
    const { body } = await get('/layers', user);
    expect(body.items.map(({ code }) => code)).toEqual(LAYERS.map(({ code }) => code));
  }
  const { body } = await get('/layers', contractor);
  expect(body.items[2]).toEqual({
    id: expect.any(Number),
    code: 'GSB',
    name: 'Granular Sub-Base',
    seq: 3,
    curingHours: null,
  });
});

describe('GET /packages', () => {
  test('lists the packages each role can see', async () => {
    const codesOf = async (user) =>
      (await get('/packages', user)).body.items.map(({ code }) => code);
    expect(await codesOf(contractor)).toEqual(['PKG-1']);
    expect(await codesOf(engineer)).toEqual(['PKG-1']);
    expect(await codesOf(pm)).toEqual(['PKG-1', 'PKG-2']);
    expect(await codesOf(admin)).toEqual(['PKG-1', 'PKG-2']);
    expect(await codesOf(await makeUser({ role: 'PM' }))).toEqual([]);
  });

  test('returns metres, labels and the contractor', async () => {
    const expected = {
      id: pkg1.id,
      code: 'PKG-1',
      name: 'Section A',
      startCh: 0,
      endCh: 20000,
      startChLabel: '0+000',
      endChLabel: '20+000',
      lengthM: 20000,
      contractorCompany: { id: contractor.company_id, name: 'Shree Infra' },
    };
    expect((await get('/packages', engineer)).body.items).toEqual([expected]);
    expect((await get(`/packages/${pkg1.id}`, engineer)).body).toEqual(expected);
  });

  test('one package that is not visible or unknown is 404', async () => {
    const results = [
      await get(`/packages/${pkg2.id}`, contractor),
      await get(`/packages/${pkg2.id}`, engineer),
      await get('/packages/999999', admin),
    ];
    expect(results.map(errorOf)).toEqual(Array(3).fill([404, 'NOT_FOUND']));
    expect(errorOf(await get('/packages/abc', admin))).toEqual([400, 'VALIDATION_ERROR']);
  });
});

describe('GET /engineers', () => {
  test('lists the active engineers assigned to the package', async () => {
    const anita = await makeUser({ name: 'Anita Singh', role: 'ENGINEER' });
    const inactive = await makeUser({ role: 'ENGINEER', active: false });
    const elsewhere = await makeUser({ role: 'ENGINEER' });
    await Promise.all([anita, inactive].map((user) => assignUserToPackage(user, pkg1)));
    await assignUserToPackage(elsewhere, pkg2);

    const { body } = await get(`/engineers?packageId=${pkg1.id}`, contractor);
    expect(body.items).toEqual([
      { id: anita.id, name: 'Anita Singh' },
      { id: engineer.id, name: 'Ravi Kumar' },
    ]);
  });

  test('needs a visible package', async () => {
    expect(errorOf(await get(`/engineers?packageId=${pkg2.id}`, contractor))).toEqual([
      404,
      'NOT_FOUND',
    ]);
    expect(errorOf(await get('/engineers', contractor))).toEqual([400, 'VALIDATION_ERROR']);
  });
});

describe('GET /packages/:id/summary', () => {
  // A Thursday; its IST week began on Monday 2026-03-02.
  const NOW = new Date('2026-03-05T09:00:00Z');
  const hoursAgo = (hours) => new Date(NOW.getTime() - hours * 3_600_000);

  const make = (from, to, status, fields) =>
    makeRfi({ pkg: pkg1, layer: 'EMB', from, to, status, ...fields });
  const summary = async (user = pm) => (await get(`/packages/${pkg1.id}/summary`, user)).body;

  beforeEach(() => clock.setNow(NOW));

  test('is all zero at first', async () => {
    expect(await summary()).toEqual({
      packageId: pkg1.id,
      openRfis: { SUBMITTED: 0, SCHEDULED: 0, INSPECTED: 0 },
      overdueCount: 0,
      rejectedAwaitingResubmit: 0,
      approvedThisWeek: 0,
      atRiskCount: 0,
    });
  });

  test('counts what is open, overdue, rejected and approved this week', async () => {
    await make('0+000', '1+000', 'DRAFT');
    await make('1+000', '2+000', 'SUBMITTED', { submitted_at: hoursAgo(10) });
    await make('2+000', '3+000', 'SUBMITTED', { submitted_at: hoursAgo(50) });
    await make('3+000', '4+000', 'SCHEDULED', { submitted_at: hoursAgo(60) });
    await make('4+000', '5+000', 'INSPECTED', { submitted_at: hoursAgo(70) });
    const rejected = await make('5+000', '6+000', 'REJECTED', { rfi_no: 'X/1' });
    await make('5+000', '6+000', 'DRAFT', {
      rfi_no: 'X/1',
      revision: 1,
      parent_rfi_id: rejected.id,
    });
    await make('6+000', '7+000', 'REJECTED');
    const approvals = [
      ['7+000', 'APPROVED', '2026-03-01T18:29:59Z'],
      ['8+000', 'APPROVED', '2026-03-01T18:30:00Z'],
      ['9+000', 'PARTLY_APPROVED', '2026-03-04T06:00:00Z'],
    ];
    for (const [from, status, decidedAt] of approvals) {
      const to = `${parseInt(from, 10) + 1}+000`;
      await make(from, to, status, { decided_at: decidedAt });
    }
    await makeRfi({ pkg: pkg2, submitted_at: hoursAgo(100) });

    expect(await summary()).toEqual({
      packageId: pkg1.id,
      openRfis: { SUBMITTED: 2, SCHEDULED: 1, INSPECTED: 1 },
      overdueCount: 2,
      rejectedAwaitingResubmit: 1,
      approvedThisWeek: 2,
      atRiskCount: 0,
    });
  });

  test('a split leaves its rejected remainders waiting', async () => {
    const original = await make('0+000', '1+000', 'PARTLY_APPROVED', { rfi_no: 'X/1' });
    const parent = { rfi_no: 'X/1', parent_rfi_id: original.id };
    await make('1+000', '2+000', 'REJECTED', { ...parent, revision: 1 });
    await make('2+000', '3+000', 'REJECTED', { ...parent, revision: 2 });
    expect((await summary()).rejectedAwaitingResubmit).toBe(2);
  });

  test('is for PM, admin and engineer of the package', async () => {
    const path = `/packages/${pkg1.id}/summary`;
    const otherPm = await makeUser({ role: 'PM' });
    const users = [pm, admin, engineer, contractor, otherPm];
    const results = await Promise.all(users.map((user) => get(path, user)));
    expect(results.map(({ status }) => status)).toEqual([200, 200, 200, 403, 404]);
  });
});
