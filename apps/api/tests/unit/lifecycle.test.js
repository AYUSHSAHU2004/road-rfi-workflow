import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { jest } from '@jest/globals';
import { createShutdown, waitForDatabase } from '../../src/common/lifecycle.js';

const fakeLogger = () => ({ info: jest.fn(), warn: jest.fn(), fatal: jest.fn() });

describe('waitForDatabase', () => {
  test('tries again until the database answers, logging each failed try', async () => {
    const raw = jest
      .fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce({});
    const logger = fakeLogger();
    const sleep = jest.fn(async () => {});

    expect(await waitForDatabase({ db: { raw }, logger, attempts: 5, sleep })).toBe(true);
    expect(raw).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledWith(
      { attempt: 1, attempts: 5, err: 'ECONNREFUSED' },
      'Cannot reach the database (try 1 of 5); trying again in 2 s',
    );
    expect(logger.info).toHaveBeenCalledWith({ attempt: 3 }, 'Database connected');
  });

  test('gives up after the last try without throwing', async () => {
    const raw = jest.fn().mockRejectedValue(new Error('down'));
    const logger = fakeLogger();
    const sleep = jest.fn(async () => {});

    expect(await waitForDatabase({ db: { raw }, logger, attempts: 3, sleep })).toBe(false);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenLastCalledWith(
      expect.objectContaining({ attempt: 3 }),
      expect.stringContaining('giving up for now'),
    );
  });
});

describe('createShutdown', () => {
  let server;

  /** A server whose /slow answer takes a while. */
  async function startServer() {
    server = createServer((req, res) => {
      setTimeout(() => res.end('done'), req.url === '/slow' ? 200 : 0);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return server.address().port;
  }

  const get = (port, path) =>
    new Promise((resolve, reject) => {
      request({ host: '127.0.0.1', port, path }, (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      })
        .on('error', reject)
        .end();
    });

  afterEach(() => server?.close());

  test('lets a request in progress finish, then closes the pool and exits with 0', async () => {
    const port = await startServer();
    const events = [];
    const db = { destroy: jest.fn(async () => events.push('pool closed')) };
    const exited = new Promise((resolve) => {
      const shutdown = createShutdown({
        server,
        db,
        logger: fakeLogger(),
        exit: (code) => resolve(code),
      });
      const slow = get(port, '/slow').then((res) => events.push(`answered ${res.body}`));
      setTimeout(() => shutdown('SIGTERM'), 50);
      return slow;
    });

    expect(await exited).toBe(0);
    expect(events).toEqual(['answered done', 'pool closed']);
    await expect(get(port, '/')).rejects.toThrow();
  });

  test('exits with 1 when requests take longer than the time limit', async () => {
    const port = await startServer();
    const logger = fakeLogger();
    const code = await new Promise((resolve) => {
      const shutdown = createShutdown({
        server,
        db: { destroy: jest.fn() },
        logger,
        exit: resolve,
        timeoutMs: 20,
      });
      get(port, '/slow').catch(() => {});
      setTimeout(() => shutdown('SIGTERM'), 20);
    });
    expect(code).toBe(1);
    expect(logger.fatal).toHaveBeenCalledWith('Shutdown timed out');
  });
});
