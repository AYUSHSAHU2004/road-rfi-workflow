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

const NOW = new Date('2026-12-01T08:32:00Z');

const app = createApp();

let pkg;
let contractor;
let engineer;

const send = (method, path, user, body) => {
  const req = request(app)[method](`/api/v1${path}`).set('Authorization', bearer(user));
  return body ? req.send(body) : req;
};
const errorOf = ({ status, body }) => [status, body.code];

const make = (layer, from, to, status, fields = {}) =>
  makeRfi({ pkg, layer, from, to, status, raisedBy: contractor, ...fields });
const approved = (layer, from, to) =>
  make(layer, from, to, 'APPROVED', { decided_at: clock.now(), decided_by: engineer.id });

const switchMinimumLength = (enabled) =>
  db('variant_settings').where({ code: 'D' }).update({ enabled });

/** Submits a new GSB draft on the stretch. */
async function submitGsb(from, to) {
  const draft = await make('GSB', from, to, 'DRAFT');
  return send('post', `/rfis/${draft.id}/submit`, contractor);
}

beforeEach(async () => {
  await resetDb();
  clock.setNow(NOW);
  await Promise.all(['EMB', 'SG', 'GSB', 'WMM'].map(getLayer));
  pkg = await makePackage();
  contractor = await makeUser({ company_id: pkg.contractor_company_id });
  engineer = await makeUser({ role: 'ENGINEER' });
  await assignUserToPackage(engineer, pkg);
  await approved('EMB', '0+000', '20+000');
  await approved('SG', '0+000', '20+000');
  await switchMinimumLength(true);
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('minimum length', () => {
  test('99 m is refused, 100 m is accepted', async () => {
    const short = await submitGsb('1+000', '1+099');
    expect(errorOf(short)).toEqual([422, 'RFI_TOO_SHORT']);
    expect(short.body.message).toBe('RFI must cover at least 100 m (this one is 99 m)');
    expect(short.body.details).toEqual({ minLengthM: 100, lengthM: 99 });

    expect((await submitGsb('2+000', '2+100')).status).toBe(200);
  });

  test('a short RFI that exactly fills a gap between approved stretches is accepted', async () => {
    await approved('GSB', '3+000', '3+500');
    await approved('GSB', '3+560', '4+000');
    expect((await submitGsb('3+500', '3+560')).status).toBe(200);
  });

  test('a short RFI that touches approved work on one side only is refused', async () => {
    await approved('GSB', '3+000', '3+500');
    await approved('GSB', '3+600', '4+000');
    const res = await submitGsb('3+500', '3+560');
    expect(errorOf(res)).toEqual([422, 'RFI_TOO_SHORT']);
    expect(res.body.message).toBe(
      'RFI must cover at least 100 m (this one is 60 m). Short RFIs are only allowed when they ' +
        'exactly fill a gap between approved stretches.',
    );
  });

  test('a gap of exactly 100 m follows the normal rule', async () => {
    await approved('GSB', '5+000', '5+500');
    await approved('GSB', '5+600', '6+000');
    expect((await submitGsb('5+500', '5+600')).status).toBe(200);
  });

  test('the gap must be approved work of the same layer', async () => {
    await make('GSB', '7+000', '7+500', 'SUBMITTED');
    await approved('GSB', '7+560', '8+000');
    expect(errorOf(await submitGsb('7+500', '7+560'))).toEqual([422, 'RFI_TOO_SHORT']);
  });

  test('the remainder of a partial approval can be resubmitted although it is short', async () => {
    const rfi = await make('GSB', '10+000', '10+500', 'INSPECTED', {
      assigned_engineer_id: engineer.id,
    });
    const split = await send('post', `/rfis/${rfi.id}/partial-approve`, engineer, {
      version: rfi.version,
      approvedFrom: '10+000',
      approvedTo: '10+450',
      reason: 'Edge not compacted',
    });
    const [remainder] = split.body.remainders;
    expect(remainder.lengthM).toBe(50);

    const { body: draft } = await send('post', `/rfis/${remainder.id}/resubmit`, contractor, {
      version: remainder.version,
    });
    expect((await send('post', `/rfis/${draft.id}/submit`, contractor)).status).toBe(200);
  });

  test('a revision that changes its range has no exemption', async () => {
    const source = await make('GSB', '12+000', '12+500', 'REJECTED');
    const { body: draft } = await send('post', `/rfis/${source.id}/resubmit`, contractor, {
      version: source.version,
    });
    await send('put', `/rfis/${draft.id}`, contractor, { chFrom: '12+000', chTo: '12+050' });
    const res = await send('post', `/rfis/${draft.id}/submit`, contractor);
    expect(errorOf(res)).toEqual([422, 'RFI_TOO_SHORT']);
  });

  test('switched off, short RFIs are fine', async () => {
    await switchMinimumLength(false);
    expect((await submitGsb('1+000', '1+020')).status).toBe(200);
  });
});

describe('POST /rfis/check', () => {
  const check = (body, user = contractor) =>
    send('post', '/rfis/check', user, { packageId: pkg.id, layerCode: 'GSB', ...body });

  test('tells every problem of a stretch at once, without saving anything', async () => {
    await make('GSB', '1+000', '1+050', 'SUBMITTED');
    const { status, body } = await check({ chFrom: '1+000', chTo: '1+060' });
    expect(status).toBe(200);
    expect(body).toMatchObject({
      lengthM: 60,
      minimumLength: { minLengthM: 100, lengthM: 60, fillsGap: false },
    });
    expect(body.problems.map(({ code }) => code)).toEqual(['RFI_TOO_SHORT', 'OVERLAP']);
    expect(await db('audit_log').count().first()).toEqual({ count: 0 });
  });

  test('says when a short stretch fills a gap, and that all is fine', async () => {
    await approved('GSB', '3+000', '3+500');
    await approved('GSB', '3+560', '4+000');
    const { body } = await check({ chFrom: '3+500', chTo: '3+560' });
    expect(body).toEqual({
      lengthM: 60,
      problems: [],
      minimumLength: { minLengthM: 100, lengthM: 60, fillsGap: true },
    });
  });

  test('shows the layer rule; without variant D no minimum', async () => {
    await switchMinimumLength(false);
    const { body } = await check({ layerCode: 'WMM', chFrom: '1+000', chTo: '1+500' });
    expect(body.minimumLength).toBeNull();
    expect(body.problems).toEqual([
      expect.objectContaining({
        code: 'LAYER_NOT_READY',
        message: 'GSB not approved on 1+000 to 1+500',
      }),
    ]);
  });

  test('a draft being edited does not overlap itself', async () => {
    const draft = await make('GSB', '6+000', '6+500', 'DRAFT');
    await make('GSB', '6+500', '7+000', 'SUBMITTED');
    const { body } = await check({ chFrom: '6+000', chTo: '6+500', rfiId: draft.id });
    expect(body.problems).toEqual([]);
  });

  test('is for contractors of the package', async () => {
    expect(errorOf(await check({ chFrom: '1+000', chTo: '2+000' }, engineer))).toEqual([
      403,
      'FORBIDDEN_ROLE',
    ]);
    const stranger = await makeUser();
    expect(errorOf(await check({ chFrom: '1+000', chTo: '2+000' }, stranger))).toEqual([
      404,
      'NOT_FOUND',
    ]);
    expect(errorOf(await check({ chFrom: '2+000', chTo: '1+000' }))).toEqual([
      400,
      'VALIDATION_ERROR',
    ]);
  });
});

describe('variant switches', () => {
  test('everyone can read them, only admins change them, and changes are audited', async () => {
    const admin = await makeUser({ role: 'ADMIN' });
    const { body } = await send('get', '/variants', contractor);
    expect(body.items.map(({ code, enabled }) => `${code} ${enabled}`)).toEqual([
      'B true',
      'D true',
    ]);

    expect(errorOf(await send('put', '/admin/variants/D', engineer, { enabled: false }))).toEqual([
      403,
      'FORBIDDEN_ROLE',
    ]);
    const res = await send('put', '/admin/variants/D', admin, { enabled: false });
    expect(res.body).toMatchObject({ code: 'D', enabled: false, name: 'Minimum length' });
    await send('put', '/admin/variants/D', admin, { enabled: false });

    const audit = await db('audit_log').where({ entity: 'variant' });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      entity_id: 'D',
      field: 'enabled',
      old_value: true,
      new_value: false,
    });
    expect(errorOf(await send('put', '/admin/variants/X', admin, { enabled: true }))).toEqual([
      404,
      'NOT_FOUND',
    ]);
  });

  test('a fresh database has B on and D off', async () => {
    await resetDb();
    const user = await makeUser();
    const { body } = await send('get', '/variants', user);
    expect(body.items.map(({ code, enabled }) => `${code} ${enabled}`)).toEqual([
      'B true',
      'D false',
    ]);
  });

  test('without stored switches each variant has its default, also for the rules', async () => {
    await resetDb();
    await db('variant_settings').del();
    const user = await makeUser();
    const { body } = await send('get', '/variants', user);
    expect(
      body.items.map(({ code, enabled, updatedAt }) => `${code} ${enabled} ${updatedAt}`),
    ).toEqual(['B true null', 'D false null']);
    // D is off by default: a 60 m RFI passes the check.
    const pkg = await makePackage();
    const short = await makeUser({ company_id: pkg.contractor_company_id });
    await getLayer('EMB');
    const check = await send('post', '/rfis/check', short, {
      packageId: pkg.id,
      layerCode: 'EMB',
      chFrom: '1+000',
      chTo: '1+060',
    });
    expect(check.body).toMatchObject({ lengthM: 60, problems: [], minimumLength: null });
  });
});
