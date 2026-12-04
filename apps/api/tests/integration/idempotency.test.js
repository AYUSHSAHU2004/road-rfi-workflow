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
import { closeDb, resetDb } from '../helpers/testDb.js';

const NOW = new Date('2026-12-01T08:32:00Z');
const LATER = '2026-12-02T04:30:00.000Z';
const HOUR_MS = 3_600_000;
const KEY = 'click-0001';

const app = createApp();

let pkg;
let contractor;
let ravi;
let anita;

const post = (path, user, body, key) => {
  const req = request(app).post(`/api/v1${path}`).set('Authorization', bearer(user));
  if (key !== undefined) req.set('Idempotency-Key', key);
  return body === undefined ? req : req.send(body);
};
const approve = (rfi, key, user = ravi) =>
  post(`/rfis/${rfi.id}/approve`, user, { version: rfi.version }, key);
const readRfi = (id) => db('rfis').where({ id }).first();
const statusChanges = (id) =>
  db('audit_log').where({ entity: 'rfi', entity_id: String(id), action: 'STATUS_CHANGE' });
const errorOf = ({ status, body }) => [status, body.code];

const make = (status, fields) =>
  makeRfi({
    pkg,
    raisedBy: contractor,
    status,
    assigned_engineer_id: ['DRAFT', 'SUBMITTED'].includes(status) ? null : ravi.id,
    ...fields,
  });

beforeEach(async () => {
  await resetDb();
  clock.setNow(NOW);
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  pkg = await makePackage({ code: 'PKG-1' });
  contractor = await makeUser({ company_id: pkg.contractor_company_id });
  ravi = await makeUser({ name: 'Ravi Kumar', role: 'ENGINEER' });
  anita = await makeUser({ role: 'ENGINEER' });
  await assignUserToPackage(ravi, pkg);
  await assignUserToPackage(anita, pkg);
});
afterEach(() => clock.reset());
afterAll(closeDb);

test('the same key twice changes the RFI once and answers the same', async () => {
  const rfi = await make('INSPECTED', { layer: 'EMB' });
  const first = await approve(rfi, KEY);
  const second = await approve(rfi, KEY);

  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  expect(second.body).toEqual(first.body);
  expect(second.headers['idempotent-replayed']).toBe('true');
  expect(first.headers['idempotent-replayed']).toBeUndefined();
  expect((await readRfi(rfi.id)).version).toBe(rfi.version + 1);
  expect(await statusChanges(rfi.id)).toHaveLength(1);
});

test('different keys run twice: the second is refused as stale', async () => {
  const rfi = await make('INSPECTED', { layer: 'EMB' });
  expect((await approve(rfi, 'click-0001')).status).toBe(200);
  expect(errorOf(await approve(rfi, 'click-0002'))).toEqual([409, 'STALE_RFI']);
  expect(await statusChanges(rfi.id)).toHaveLength(1);
});

test('without a key every request runs, as before', async () => {
  const rfi = await make('INSPECTED', { layer: 'EMB' });
  expect((await approve(rfi)).status).toBe(200);
  expect(errorOf(await approve(rfi))).toEqual([409, 'STALE_RFI']);
});

test('a refusal is stored and repeated too, without running again', async () => {
  const rfi = await make('INSPECTED', { layer: 'EMB' });
  const stale = { ...rfi, version: rfi.version + 5 };
  const first = await approve(stale, KEY);
  expect(errorOf(first)).toEqual([409, 'STALE_RFI']);
  await db('rfis')
    .where({ id: rfi.id })
    .update({ version: rfi.version + 5 });

  const second = await approve(stale, KEY);
  expect(second.body).toEqual(first.body);
  expect((await readRfi(rfi.id)).status).toBe('INSPECTED');
});

test('a key used on another route is refused', async () => {
  const one = await make('INSPECTED', { layer: 'EMB' });
  const two = await make('INSPECTED', { layer: 'EMB', from: 15000, to: 15500 });
  await approve(one, KEY);
  const res = await approve(two, KEY);
  expect(errorOf(res)).toEqual([422, 'IDEMPOTENCY_KEY_REUSED']);
  expect(res.body.message).toBe(
    `This Idempotency-Key was already used for POST /api/v1/rfis/${one.id}/approve`,
  );
  expect((await readRfi(two.id)).status).toBe('INSPECTED');
});

test('a server error is not stored: the same key can be tried again and then runs', async () => {
  const rfi = await make('INSPECTED', { layer: 'EMB' });
  await db.raw(`
    CREATE FUNCTION fail() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'audit is down'; END; $$ LANGUAGE plpgsql;
    CREATE TRIGGER fail BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail();`);
  expect((await approve(rfi, KEY)).status).toBe(500);
  expect(await db('idempotency_keys')).toEqual([]);

  await db.raw('DROP TRIGGER fail ON audit_log');
  const res = await approve(rfi, KEY);
  expect(res.status).toBe(200);
  expect(res.headers['idempotent-replayed']).toBeUndefined();
});

test('keys belong to one user', async () => {
  const rfi = await make('SUBMITTED', { layer: 'EMB' });
  const body = { version: rfi.version, scheduledAt: LATER };
  expect((await post(`/rfis/${rfi.id}/schedule`, ravi, body, KEY)).status).toBe(200);
  const res = await post(`/rfis/${rfi.id}/schedule`, anita, body, KEY);
  expect(errorOf(res)).toEqual([409, 'STALE_RFI']);
  expect(res.headers['idempotent-replayed']).toBeUndefined();
});

test.each(['short', 'has spaces in it', 'x'.repeat(101), 'ümlaut-key'])(
  'a malformed key "%s" is refused',
  async (key) => {
    const rfi = await make('INSPECTED', { layer: 'EMB' });
    expect(errorOf(await approve(rfi, key))).toEqual([400, 'INVALID_IDEMPOTENCY_KEY']);
    expect((await readRfi(rfi.id)).status).toBe('INSPECTED');
  },
);

test('keys expire after 24 hours and are deleted when keys are read', async () => {
  const rfi = await make('INSPECTED', { layer: 'EMB' });
  await approve(rfi, KEY);
  clock.setNow(new Date(NOW.getTime() + 24 * HOUR_MS + 1000));

  const res = await approve(rfi, KEY);
  expect(errorOf(res)).toEqual([409, 'STALE_RFI']);
  expect(res.headers['idempotent-replayed']).toBeUndefined();
  const rows = await db('idempotency_keys');
  expect(rows).toHaveLength(1);
  expect(rows[0].created_at).toEqual(clock.now());
});

describe('a request with the key still running', () => {
  const claim = (rfi, createdAt) =>
    db('idempotency_keys').insert({
      key: KEY,
      user_id: ravi.id,
      route: `POST /api/v1/rfis/${rfi.id}/approve`,
      created_at: createdAt,
    });

  test('a repeat meanwhile gets 409 and changes nothing', async () => {
    const rfi = await make('INSPECTED', { layer: 'EMB' });
    await claim(rfi, NOW);
    expect(errorOf(await approve(rfi, KEY))).toEqual([409, 'REQUEST_IN_PROGRESS']);
    expect((await readRfi(rfi.id)).status).toBe('INSPECTED');
  });

  test('after a minute without an answer it counts as abandoned and runs', async () => {
    const rfi = await make('INSPECTED', { layer: 'EMB' });
    await claim(rfi, new Date(NOW.getTime() - 61_000));
    expect((await approve(rfi, KEY)).status).toBe(200);
    expect((await db('idempotency_keys').first()).status_code).toBe(200);
  });
});

test('every decision route takes a key and repeats its answer', async () => {
  const draft = await make('DRAFT', { layer: 'EMB' });
  const steps = [
    ['submit', contractor, () => undefined],
    ['schedule', ravi, (v) => ({ version: v, scheduledAt: LATER })],
    ['inspect', ravi, (v) => ({ version: v, notes: 'Levels checked' })],
    [
      'partial-approve',
      ravi,
      (v) => ({
        version: v,
        approvedFrom: '10+000',
        approvedTo: '10+300',
        reason: 'Cracks after 10+300',
      }),
    ],
  ];
  let { version } = draft;
  let answer;
  for (const [action, user, body] of steps) {
    const key = `key-${action}`;
    const first = await post(`/rfis/${draft.id}/${action}`, user, body(version), key);
    const again = await post(`/rfis/${draft.id}/${action}`, user, body(version), key);
    expect([action, first.status]).toEqual([action, 200]);
    expect([action, again.headers['idempotent-replayed']]).toEqual([action, 'true']);
    expect(again.body).toEqual(first.body);
    version = (await readRfi(draft.id)).version;
    answer = first.body;
  }

  const [remainder] = answer.remainders;
  const resubmit = (key) =>
    post(`/rfis/${remainder.id}/resubmit`, contractor, { version: remainder.version }, key);
  const revision = await resubmit('key-resubmit');
  expect((await resubmit('key-resubmit')).body).toEqual(revision.body);
  expect(await db('rfis').where({ parent_rfi_id: remainder.id })).toHaveLength(1);

  const rejected = await make('INSPECTED', { layer: 'EMB', from: 15000, to: 15500 });
  const reject = () =>
    post(
      `/rfis/${rejected.id}/reject`,
      ravi,
      { version: rejected.version, reason: 'Too thin' },
      'key-reject',
    );
  expect((await reject()).status).toBe(200);
  expect((await reject()).headers['idempotent-replayed']).toBe('true');

  const approved = await make('APPROVED', { layer: 'EMB', from: 16000, to: 16500 });
  const revoke = () =>
    post(
      `/rfis/${approved.id}/revoke`,
      ravi,
      { version: approved.version, labTestRef: 'LAB-1', reason: 'Density too low' },
      'key-revoke',
    );
  expect((await revoke()).status).toBe(200);
  expect((await revoke()).headers['idempotent-replayed']).toBe('true');
  expect(await statusChanges(approved.id)).toHaveLength(1);
});
