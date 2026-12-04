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
  let release;

  /** A server whose requests wait until the test releases them; tells when one has arrived. */
  async function startServer() {
    const released = new Promise((resolve) => {
      release = resolve;
    });
    let arrived;
    const hasArrived = new Promise((resolve) => {
      arrived = resolve;
    });
    server = createServer(async (req, res) => {
      arrived();
      await released;
      res.end('done');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { port: server.address().port, hasArrived };
  }

  const get = (port) =>
    new Promise((resolve, reject) => {
      request({ host: '127.0.0.1', port, path: '/' }, (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve(body));
      })
        .on('error', reject)
        .end();
    });

  afterEach(() => {
    release?.();
    server?.close();
  });

  test('lets a request in progress finish, then closes the pool and exits with 0', async () => {
    const { port, hasArrived } = await startServer();
    const events = [];
    const db = { destroy: jest.fn(async () => events.push('pool closed')) };
    const answer = get(port).then((body) => events.push(`answered ${body}`));
    await hasArrived;

    const exited = new Promise((resolve) => {
      createShutdown({ server, db, logger: fakeLogger(), exit: resolve })('SIGTERM');
    });
    await expect(get(port)).rejects.toThrow();
    expect(db.destroy).not.toHaveBeenCalled();

    release();
    await answer;
    expect(await exited).toBe(0);
    expect(events).toEqual(['answered done', 'pool closed']);
  });

  test('exits with 1 when a request takes longer than the time limit', async () => {
    const { port, hasArrived } = await startServer();
    get(port).catch(() => {});
    await hasArrived;
    const logger = fakeLogger();
    const db = { destroy: jest.fn() };

    const code = await new Promise((resolve) => {
      createShutdown({ server, db, logger, exit: resolve, timeoutMs: 10 })('SIGTERM');
    });
    expect(code).toBe(1);
    expect(logger.fatal).toHaveBeenCalledWith('Shutdown timed out');
    expect(db.destroy).not.toHaveBeenCalled();
  });
});
