import { jest } from '@jest/globals';
import request from 'supertest';

const raw = jest.fn();
jest.unstable_mockModule('../../src/db/knex.js', () => ({ db: { raw } }));

const { createApp } = await import('../../src/app.js');
const { clock } = await import('../../src/common/clock.js');

const NOW = '2026-01-15T06:30:00.000Z';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const app = createApp();

beforeEach(() => clock.setNow(new Date(NOW)));

afterEach(() => {
  clock.reset();
  raw.mockReset();
});

describe('GET /api/v1/health', () => {
  test('returns 200 when the database answers', async () => {
    raw.mockResolvedValue({});

    const res = await request(app).get('/api/v1/health');

    expect(raw).toHaveBeenCalledWith('select 1');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'up', time: NOW });
  });

  test('returns 503 when the database is down', async () => {
    raw.mockRejectedValue(new Error('connection refused'));

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', db: 'down' });
  });
});

describe('unknown route', () => {
  test.each(['/api/v1/nope', '/nope'])('%s returns the 404 shape', async (path) => {
    const res = await request(app).get(path);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ code: 'NOT_FOUND', message: 'Route not found', details: {} });
  });
});

describe('X-Request-Id', () => {
  test('is generated when the client sends none', async () => {
    const res = await request(app).get('/nope');

    expect(res.headers['x-request-id']).toMatch(UUID);
  });

  test('is echoed when the client sends one', async () => {
    const res = await request(app).get('/nope').set('X-Request-Id', 'abc-123');

    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  test('is replaced when the incoming value is unsafe', async () => {
    const res = await request(app).get('/nope').set('X-Request-Id', 'x'.repeat(129));

    expect(res.headers['x-request-id']).toMatch(UUID);
  });
});

describe('request body', () => {
  test('malformed JSON returns 400 INVALID_JSON', async () => {
    const res = await request(app).post('/nope').type('json').send('{"a":');

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_JSON');
  });

  test('a body over 1 MB returns 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post('/nope')
      .send({ text: 'x'.repeat(1024 * 1024) });

    expect(res.status).toBe(413);
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

test('CORS allows the web origin with credentials', async () => {
  const res = await request(app).get('/nope').set('Origin', 'http://localhost:3000');

  expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  expect(res.headers['access-control-allow-credentials']).toBe('true');
});
