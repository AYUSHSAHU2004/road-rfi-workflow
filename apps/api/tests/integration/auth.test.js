import bcrypt from 'bcrypt';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { requireAuth, requireRole } from '../../src/common/auth.js';
import { clock } from '../../src/common/clock.js';
import { errorHandler } from '../../src/common/errorHandler.js';
import { signAccessToken, signRefreshToken } from '../../src/common/tokens.js';
import { config } from '../../src/config.js';
import { db } from '../../src/db/knex.js';
import { bearer } from '../helpers/auth.js';
import { assignUserToPackage, makePackage, makeUser } from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const PASSWORD = 'secret-pass';
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

let app;
let passwordHash;

/** Inserts a user who can log in with PASSWORD. */
const makeLogin = (fields) => makeUser({ password_hash: passwordHash, ...fields });

const login = (body) => request(app).post('/api/v1/auth/login').send(body);
const refresh = (cookie) => {
  const req = request(app).post('/api/v1/auth/refresh');
  return cookie ? req.set('Cookie', cookie) : req;
};
const getMe = (authorization) => request(app).get('/api/v1/me').set('Authorization', authorization);

const errorOf = ({ status, body }) => [status, body.code];
const refreshCookie = (user) => `rfi_refresh=${signRefreshToken(user)}`;
const inFuture = (ms) => clock.setNow(new Date(Date.now() + ms));

beforeAll(async () => {
  await resetDb();
  passwordHash = await bcrypt.hash(PASSWORD, 4);
});

// A new app per test, so the login limit of one test does not reach the next.
beforeEach(() => {
  app = createApp();
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('POST /auth/login', () => {
  test('returns an access token and the user, and sets the refresh cookie', async () => {
    const user = await makeLogin({ email: 'ravi@test.com', role: 'ENGINEER' });
    const pkg = await makePackage({ code: 'LOGIN1' });
    await assignUserToPackage(user, pkg);

    const res = await login({ email: 'ravi@test.com', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'user']);
    expect(res.body.user).toEqual({
      id: user.id,
      name: user.name,
      email: 'ravi@test.com',
      role: 'ENGINEER',
      company: { id: user.company_id, name: expect.any(String), type: 'CLIENT' },
      packages: [{ id: pkg.id, code: 'LOGIN1', name: pkg.name }],
    });

    const payload = jwt.verify(res.body.accessToken, config.JWT_SECRET);
    expect(payload).toMatchObject({
      sub: String(user.id),
      role: 'ENGINEER',
      companyId: user.company_id,
    });
    expect(payload.exp - payload.iat).toBe(15 * 60);
  });

  test('sets a cookie that scripts cannot read and that lasts 7 days', async () => {
    const user = await makeLogin();
    const res = await login({ email: user.email, password: PASSWORD });

    const [cookie] = res.headers['set-cookie'];
    expect(cookie).toMatch(/^rfi_refresh=/);
    expect(cookie).toMatch(/; Max-Age=604800;/);
    expect(cookie).toMatch(/; Path=\/api\/v1\/auth;/);
    expect(cookie).toMatch(/; HttpOnly;/);
    expect(cookie).toMatch(/; SameSite=Lax/);

    const payload = jwt.verify(cookie.match(/=([^;]+)/)[1], config.JWT_REFRESH_SECRET);
    expect(payload).toMatchObject({ sub: String(user.id), type: 'refresh' });
    expect(payload.exp - payload.iat).toBe(7 * 24 * 3600);
  });

  test('ignores case and spaces in the email', async () => {
    await makeLogin({ email: 'case@test.com' });
    const res = await login({ email: '  CASE@Test.com ', password: PASSWORD });
    expect(res.status).toBe(200);
  });

  test('answers the same for a wrong password and an unknown email', async () => {
    const user = await makeLogin();
    const wrongPassword = await login({ email: user.email, password: 'wrong' });
    const unknownEmail = await login({ email: 'nobody@test.com', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Email or password is wrong',
      details: {},
    });
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(wrongPassword.headers['set-cookie']).toBeUndefined();
  });

  test('refuses a disabled account, but tells only who knows the password', async () => {
    const user = await makeLogin({ active: false });
    const right = await login({ email: user.email, password: PASSWORD });
    const wrong = await login({ email: user.email, password: 'wrong' });

    expect([right.status, right.body.code]).toEqual([401, 'ACCOUNT_DISABLED']);
    expect([wrong.status, wrong.body.code]).toEqual([401, 'INVALID_CREDENTIALS']);
  });

  test.each([
    ['nothing', undefined],
    ['no password', { email: 'a@test.com' }],
    ['a bad email', { email: 'nope', password: PASSWORD }],
    ['an object as password', { email: 'a@test.com', password: {} }],
  ])('refuses %s', async (_name, body) => {
    const res = await login(body);
    expect([res.status, res.body.code]).toEqual([400, 'VALIDATION_ERROR']);
  });

  test('writes one LOGIN audit row, only on success', async () => {
    const user = await makeLogin();
    const now = new Date('2026-03-05T09:00:00Z');
    clock.setNow(now);

    await login({ email: user.email, password: 'wrong' });
    await login({ email: user.email, password: PASSWORD }).set('X-Request-Id', 'req-1');

    const rows = await db('audit_log').where({ entity: 'user', entity_id: String(user.id) });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'LOGIN',
      actor_id: user.id,
      request_id: 'req-1',
      at: now,
    });
  });

  test('allows 5 attempts per minute and IP, then answers 429', async () => {
    const attempt = (ip) =>
      login({ email: 'nobody@test.com', password: 'x' }).set('X-Forwarded-For', ip);

    for (let i = 0; i < 5; i += 1) expect((await attempt('10.0.0.1')).status).toBe(401);
    const sixth = await attempt('10.0.0.1');

    expect(sixth.status).toBe(429);
    expect(sixth.body).toMatchObject({ code: 'TOO_MANY_ATTEMPTS', details: {} });
    expect(sixth.headers['retry-after']).toBeDefined();
    expect((await attempt('10.0.0.2')).status).toBe(401);
    expect((await attempt('1.1.1.1, 10.0.0.1')).status).toBe(429);
  });
});

describe('POST /auth/refresh', () => {
  test('returns a new access token that works', async () => {
    const user = await makeLogin();
    const res = await refresh(refreshCookie(user));

    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(['accessToken']);
    expect((await getMe(`Bearer ${res.body.accessToken}`)).body.id).toBe(user.id);
  });

  test('works with the cookie from the login', async () => {
    const user = await makeLogin();
    const { headers } = await login({ email: user.email, password: PASSWORD });
    const res = await refresh(headers['set-cookie'][0].split(';')[0]);
    expect(res.status).toBe(200);
  });

  test.each([
    ['no cookie', () => undefined],
    ['garbage', () => 'rfi_refresh=garbage'],
    ['an access token', (user) => `rfi_refresh=${signAccessToken(user)}`],
    [
      'a token signed with another secret',
      (user) => `rfi_refresh=${jwt.sign({ sub: String(user.id), type: 'refresh' }, 'other')}`,
    ],
    [
      'a token of another type',
      (user) => `rfi_refresh=${jwt.sign({ sub: String(user.id) }, config.JWT_REFRESH_SECRET)}`,
    ],
    ['a token of a deleted user', () => refreshCookie({ id: 999999 })],
  ])('refuses %s', async (_name, makeCookie) => {
    const res = await refresh(makeCookie(await makeUser()));
    expect([res.status, res.body.code]).toEqual([401, 'INVALID_REFRESH']);
  });

  test('refuses a disabled account', async () => {
    const res = await refresh(refreshCookie(await makeUser({ active: false })));
    expect([res.status, res.body.code]).toEqual([401, 'INVALID_REFRESH']);
  });

  test('refuses a token after 7 days', async () => {
    const cookie = refreshCookie(await makeUser());

    inFuture(7 * DAY_MS - MINUTE_MS);
    expect((await refresh(cookie)).status).toBe(200);
    inFuture(7 * DAY_MS + MINUTE_MS);
    expect((await refresh(cookie)).body.code).toBe('INVALID_REFRESH');
  });
});

describe('POST /auth/logout', () => {
  const logout = (cookie) => {
    const req = request(app).post('/api/v1/auth/logout');
    return cookie ? req.set('Cookie', cookie) : req;
  };

  test('clears the cookie, also without one', async () => {
    const res = await logout();

    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(
      /^rfi_refresh=; Path=\/api\/v1\/auth; Expires=Thu, 01 Jan 1970/,
    );
  });

  test('ends the refresh token: a copy of the cookie gets no new access token', async () => {
    const user = await makeUser();
    const cookie = refreshCookie(user);
    const other = refreshCookie(user);
    expect((await refresh(cookie)).status).toBe(200);

    expect((await logout(cookie)).status).toBe(204);
    expect(errorOf(await refresh(cookie))).toEqual([401, 'INVALID_REFRESH']);
    // Another device of the same user stays logged in.
    expect((await refresh(other)).status).toBe(200);
  });

  test('an invalid cookie is ignored', async () => {
    expect((await logout('rfi_refresh=garbage')).status).toBe(204);
  });

  test('ended tokens are forgotten once they have expired', async () => {
    const user = await makeUser();
    await logout(refreshCookie(user));
    inFuture(8 * DAY_MS);
    await logout(refreshCookie(user));
    const rows = await db('revoked_refresh_tokens');
    expect(rows).toHaveLength(1);
    expect(rows[0].expires_at.getTime()).toBeGreaterThan(clock.now().getTime());
  });

  test('a refresh token without an id (from before Phase 24) is refused', async () => {
    const user = await makeUser();
    const old = jwt.sign({ sub: String(user.id), type: 'refresh' }, config.JWT_REFRESH_SECRET);
    expect(errorOf(await refresh(`rfi_refresh=${old}`))).toEqual([401, 'INVALID_REFRESH']);
  });
});

describe('GET /me', () => {
  test('returns the current user without the password hash', async () => {
    const user = await makeUser({ role: 'PM' });
    const res = await getMe(bearer(user));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: user.id, role: 'PM', packages: [] });
    expect(JSON.stringify(res.body)).not.toContain(user.password_hash);
  });

  test('lists the packages of a contractor by company', async () => {
    const pkg = await makePackage();
    const user = await makeUser({ company_id: pkg.contractor_company_id });
    const res = await getMe(bearer(user));
    expect(res.body.packages).toEqual([{ id: pkg.id, code: pkg.code, name: pkg.name }]);
  });

  test('needs a token', async () => {
    const res = await request(app).get('/api/v1/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'UNAUTHENTICATED',
      message: 'Please log in',
      details: {},
    });
  });

  test.each([
    ['another scheme', () => 'Basic abc'],
    ['an empty token', () => 'Bearer '],
    ['garbage', () => 'Bearer garbage'],
    ['a refresh token', (user) => `Bearer ${signRefreshToken(user)}`],
    ['another secret', (user) => `Bearer ${jwt.sign({ sub: String(user.id) }, 'other')}`],
    [
      'an unsigned token',
      (user) => `Bearer ${jwt.sign({ sub: String(user.id) }, null, { algorithm: 'none' })}`,
    ],
    ['a deleted user', () => bearer({ id: 999999, role: 'ADMIN', company_id: 1 })],
  ])('refuses %s', async (_name, makeHeader) => {
    const res = await getMe(makeHeader(await makeUser()));
    expect([res.status, res.body.code]).toEqual([401, 'UNAUTHENTICATED']);
  });

  test('refuses an expired token', async () => {
    const { id } = await makeUser();
    const exp = Math.floor(Date.now() / 1000) - 1;
    const res = await getMe(`Bearer ${jwt.sign({ sub: String(id), exp }, config.JWT_SECRET)}`);
    expect([res.status, res.body.code]).toEqual([401, 'TOKEN_EXPIRED']);
  });

  test('refuses a token after 15 minutes', async () => {
    const header = bearer(await makeUser());

    inFuture(14 * MINUTE_MS);
    expect((await getMe(header)).status).toBe(200);
    inFuture(16 * MINUTE_MS);
    expect((await getMe(header)).body.code).toBe('TOKEN_EXPIRED');
  });

  test('refuses an account that was disabled after the login', async () => {
    const user = await makeUser();
    const header = bearer(user);
    await db('users').where({ id: user.id }).update({ active: false });

    const res = await getMe(header);
    expect([res.status, res.body.code]).toEqual([401, 'ACCOUNT_DISABLED']);
  });
});

describe('requireAuth and requireRole', () => {
  const testApp = express();
  testApp.get('/user', requireAuth, (req, res) => res.json(req.user));
  testApp.get('/engineers', requireAuth, requireRole('ENGINEER'), (req, res) => res.json({}));
  testApp.get('/staff', requireAuth, requireRole('PM', 'ADMIN'), (req, res) => res.json({}));
  testApp.use(errorHandler);

  const get = async (path, user) => request(testApp).get(path).set('Authorization', bearer(user));

  test('req.user has the assigned packages', async () => {
    const user = await makeUser({ role: 'ENGINEER' });
    const pkg = await makePackage();
    await assignUserToPackage(user, pkg);

    const { body } = await get('/user', user);
    expect(body).toEqual({
      id: user.id,
      name: user.name,
      role: 'ENGINEER',
      companyId: user.company_id,
      packageIds: [pkg.id],
    });
  });

  test('uses the role of the database, not of the token', async () => {
    const user = await makeUser({ role: 'PM' });
    const res = await get('/engineers', { ...user, role: 'ENGINEER' });
    expect(res.status).toBe(403);
  });

  test.each([
    ['/engineers', 'ENGINEER', 200],
    ['/engineers', 'CONTRACTOR', 403],
    ['/engineers', 'ADMIN', 403],
    ['/staff', 'PM', 200],
    ['/staff', 'ADMIN', 200],
    ['/staff', 'ENGINEER', 403],
  ])('%s as %s: %i', async (path, role, status) => {
    const res = await get(path, await makeUser({ role }));
    expect(res.status).toBe(status);
  });

  test('names the needed role', async () => {
    const user = await makeUser();
    expect((await get('/engineers', user)).body).toEqual({
      code: 'FORBIDDEN_ROLE',
      message: 'This action needs role ENGINEER',
      details: {},
    });
    expect((await get('/staff', user)).body.message).toBe('This action needs role PM or ADMIN');
  });
});
