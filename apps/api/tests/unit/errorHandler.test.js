import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorHandler } from '../../src/common/errorHandler.js';
import { conflict } from '../../src/common/errors.js';

/** Sends a request to an app whose only route throws the given error. */
function requestThatThrows(err) {
  const app = express();
  app.get('/', async () => {
    throw err;
  });
  app.use(errorHandler);
  return request(app).get('/');
}

/** Builds an error like the ones pg throws. */
function pgError(code) {
  return Object.assign(new Error('raw database message'), { code });
}

describe('errorHandler', () => {
  test('maps an AppError to its status and shape', async () => {
    const res = await requestThatThrows(
      conflict('STALE_RFI', 'Changed by someone', { version: 2 }),
    );

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'STALE_RFI',
      message: 'Changed by someone',
      details: { version: 2 },
    });
  });

  test('sends empty details when an AppError has none', async () => {
    const res = await requestThatThrows(conflict('STALE_RFI', 'Changed by someone'));

    expect(res.body.details).toEqual({});
  });

  test('maps a ZodError to 400 VALIDATION_ERROR with the list of fields', async () => {
    const schema = z.object({ name: z.string(), range: z.object({ from: z.number() }) });
    const { error } = schema.safeParse({ name: 1, range: {} });

    const res = await requestThatThrows(error);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details.fields).toEqual([
      { field: 'name', message: expect.any(String) },
      { field: 'range.from', message: expect.any(String) },
    ]);
  });

  test.each([
    ['23P01', 'OVERLAP'],
    ['23505', 'DUPLICATE'],
    ['40P01', 'CONCURRENT_CHANGE'],
    ['55P03', 'CONCURRENT_CHANGE'],
  ])('maps Postgres error %s to 409 %s', async (pgCode, code) => {
    const res = await requestThatThrows(pgError(pgCode));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe(code);
    expect(res.text).not.toContain('raw database message');
  });

  test.each([
    ['an Error', new Error('secret detail')],
    [
      'an Error with a 4xx status that is not marked safe',
      Object.assign(new Error('x'), { status: 404 }),
    ],
    ['a thrown string', 'secret detail'],
  ])('hides %s behind 500 INTERNAL_ERROR', async (_name, err) => {
    const res = await requestThatThrows(err);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong. Please try again later.',
      details: {},
    });
  });
});
