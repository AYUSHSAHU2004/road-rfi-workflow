import { jest } from '@jest/globals';
import { LAYERS } from '@rfi/shared';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { logger } from '../../src/common/logger.js';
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

const app = createApp();
const MB = 1024 * 1024;

let pkg;
let contractor;
let engineer;
let admin;
let draft;
let inspected;

const send = (method, path, user, body) => {
  const req = request(app)[method](`/api/v1${path}`);
  if (user) req.set('Authorization', bearer(user));
  return body === undefined ? req : req.send(body);
};
const errorOf = ({ status, body }) => [status, body.code];
const fieldsOf = ({ body }) => body.details.fields;
const draftBody = (fields) => ({
  packageId: pkg.id,
  layerCode: 'GSB',
  chFrom: '1+000',
  chTo: '1+500',
  description: 'Ready',
  ...fields,
});

beforeAll(async () => {
  await resetDb();
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  pkg = await makePackage({ code: 'PKG-1' });
  contractor = await makeUser({ company_id: pkg.contractor_company_id });
  engineer = await makeUser({ role: 'ENGINEER' });
  admin = await makeUser({ role: 'ADMIN' });
  await assignUserToPackage(engineer, pkg);
  draft = await makeRfi({ pkg, raisedBy: contractor, status: 'DRAFT' });
  inspected = await makeRfi({
    pkg,
    raisedBy: contractor,
    status: 'INSPECTED',
    assigned_engineer_id: engineer.id,
    from: 15000,
    to: 15500,
  });
});
afterAll(closeDb);

describe('unknown body fields', () => {
  test.each([
    [
      'POST /rfis',
      () => send('post', '/rfis', contractor, draftBody({ status: 'APPROVED' })),
      'status',
    ],
    [
      'POST /rfis/:id/approve',
      () => send('post', `/rfis/${inspected.id}/approve`, engineer, { version: 1, decidedBy: 1 }),
      'decidedBy',
    ],
    [
      'PUT /admin/users/:id',
      () => send('put', `/admin/users/${engineer.id}`, admin, { name: 'X', passwordHash: 'x' }),
      'passwordHash',
    ],
    [
      'POST /auth/login',
      () => send('post', '/auth/login', null, { email: 'a@b.co', password: 'x', role: 'ADMIN' }),
      'role',
    ],
  ])('%s refuses them and names the field', async (name, call, field) => {
    const res = await call();
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(fieldsOf(res)).toContainEqual({ field, message: 'is not a known field' });
  });

  test('a request that needs no body refuses one', async () => {
    const res = await send('post', `/rfis/${draft.id}/submit`, contractor, { force: true });
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(fieldsOf(res)).toEqual([{ field: 'force', message: 'is not a known field' }]);
  });

  test('nested objects are strict too', async () => {
    const rows = [{ package: 'PKG-1', layer: 'GSB', month: '2027-01', plannedKm: 1, extra: 1 }];
    const res = await send('post', '/plans/upload', admin, { rows });
    expect(fieldsOf(res)).toContainEqual({
      field: 'rows.0.extra',
      message: 'is not a known field',
    });
  });
});

describe('limits of the input', () => {
  test.each([
    ['a search over 100 characters', () => send('get', `/rfis?q=${'a'.repeat(101)}`, contractor)],
    [
      'a layer code over 20 characters',
      () => send('post', '/rfis', contractor, draftBody({ layerCode: 'G'.repeat(21) })),
    ],
    [
      'a description over 2000 characters',
      () => send('post', '/rfis', contractor, draftBody({ description: 'd'.repeat(2001) })),
    ],
    [
      'a chainage beyond 999+999',
      () => send('post', '/rfis', contractor, draftBody({ chTo: '1000+000' })),
    ],
    [
      'a negative chainage',
      () => send('post', '/rfis', contractor, draftBody({ chFrom: '-1+000' })),
    ],
    ['a page size over 100', () => send('get', '/rfis?pageSize=101', contractor)],
    ['a page over 10000', () => send('get', '/rfis?page=10001', contractor)],
    [
      'a version that is not a number',
      () => send('post', `/rfis/${inspected.id}/approve`, engineer, { version: '1' }),
    ],
    [
      'more than 1000 plan rows',
      () => send('post', '/plans/upload', admin, { rows: Array(1001).fill({}) }),
    ],
  ])('%s is refused with 400', async (name, call) => {
    expect(errorOf(await call())).toEqual([400, 'VALIDATION_ERROR']);
  });

  test('a JSON body over 1 MB is refused with 413', async () => {
    const res = await send('post', '/rfis', contractor, draftBody({ description: 'd'.repeat(MB) }));
    expect(errorOf(res)).toEqual([413, 'PAYLOAD_TOO_LARGE']);
  });
});

describe('errors', () => {
  test('a database error gives a generic 500 without stack or SQL, logged with the request id', async () => {
    const logged = jest.spyOn(logger, 'error');
    await db.raw('ALTER TABLE layers RENAME TO layers_hidden');
    try {
      const res = await send('get', '/layers', contractor).set('X-Request-Id', 'req-500-test');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong. Please try again later.',
        details: {},
      });
      expect(res.text).not.toMatch(/layers|select|relation|stack|\.js:\d+/i);
      expect(res.headers['x-request-id']).toBe('req-500-test');
      expect(logged).toHaveBeenCalledWith(
        expect.objectContaining({ reqId: 'req-500-test', err: expect.any(Error) }),
        'Request failed',
      );
    } finally {
      await db.raw('ALTER TABLE layers_hidden RENAME TO layers');
      logged.mockRestore();
    }
  });

  test.each([
    ['a success', () => send('get', '/layers', contractor)],
    ['a 401', () => send('get', '/layers')],
    ['a 404', () => send('get', '/nothing-here', contractor)],
    ['a 400', () => send('get', '/rfis?pageSize=0', contractor)],
  ])('%s carries X-Request-Id', async (name, call) => {
    const res = await call();
    expect(res.headers['x-request-id']).toMatch(/^[\w.-]+$/);
  });

  test('an unsafe request id is replaced', async () => {
    const res = await send('get', '/layers', contractor).set('X-Request-Id', 'a b<script>');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('headers and rate limit', () => {
  test('the API sends the helmet headers and does not name Express', async () => {
    const { headers } = await send('get', '/layers', contractor);
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['strict-transport-security']).toBeDefined();
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('more requests than the limit per minute get 429; the health check is not counted', async () => {
    const limited = createApp({ apiRateLimit: 3 });
    const get = (path) =>
      request(limited).get(`/api/v1${path}`).set('Authorization', bearer(contractor));
    for (let i = 0; i < 3; i += 1) expect((await get('/layers')).status).toBe(200);
    expect((await get('/health')).status).toBe(200);
    const res = await get('/layers');
    expect(errorOf(res)).toEqual([429, 'TOO_MANY_REQUESTS']);
    expect(res.headers['ratelimit-limit'] ?? res.headers.ratelimit).toBeDefined();
  });
});
