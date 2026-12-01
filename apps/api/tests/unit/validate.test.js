import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorHandler } from '../../src/common/errorHandler.js';
import { validate } from '../../src/common/validate.js';

const schemas = {
  params: z.object({ id: z.coerce.number() }),
  query: z.object({ page: z.coerce.number().default(1) }),
  body: z.object({ name: z.string().trim().min(1) }),
};

/** Builds an app that echoes the parsed request parts. */
function createEchoApp() {
  const app = express();
  app.use(express.json());
  app.post('/items/:id', validate(schemas), ({ params, query, body }, res) => {
    res.json({ params, query, body });
  });
  app.use(errorHandler);
  return app;
}

describe('validate', () => {
  test('replaces body, query and params with the parsed values', async () => {
    const res = await request(createEchoApp())
      .post('/items/7?page=2')
      .send({ name: '  GSB  ', unknown: true });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ params: { id: 7 }, query: { page: 2 }, body: { name: 'GSB' } });
  });

  test('applies schema defaults', async () => {
    const res = await request(createEchoApp()).post('/items/7').send({ name: 'GSB' });

    expect(res.body.query).toEqual({ page: 1 });
  });

  test('rejects an invalid body with 400', async () => {
    const res = await request(createEchoApp()).post('/items/7').send({ name: '' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details.fields).toEqual([{ field: 'name', message: expect.any(String) }]);
  });

  test('reports problems from every part, even when there is no body', async () => {
    const res = await request(createEchoApp()).post('/items/abc?page=x');

    expect(res.status).toBe(400);
    expect(res.body.details.fields.map(({ field }) => field)).toEqual(['id', 'page', 'name']);
  });
});
