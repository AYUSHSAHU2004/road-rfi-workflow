import { parseConfig } from '../../src/config.js';

const validEnv = {
  DATABASE_URL: 'postgres://rfi:rfi@localhost:5432/rfi',
  JWT_SECRET: 'a',
  JWT_REFRESH_SECRET: 'b',
};

describe('parseConfig', () => {
  test('applies defaults, converts types and freezes the result', () => {
    const config = parseConfig({ ...validEnv, PORT: '4100', DEMO_MODE: 'true' });

    expect(config).toMatchObject({ PORT: 4100, DEMO_MODE: true, WAITING_HOURS: 48 });
    expect(Object.isFrozen(config)).toBe(true);
  });

  test.each([
    [{}, false],
    [{ NODE_ENV: 'production' }, true],
    [{ NODE_ENV: 'production', COOKIE_SECURE: 'false' }, false],
    [{ COOKIE_SECURE: 'true' }, true],
  ])('%j sets COOKIE_SECURE to %s', (env, expected) => {
    expect(parseConfig({ ...validEnv, ...env }).COOKIE_SECURE).toBe(expected);
  });

  test('names every missing variable', () => {
    expect(() => parseConfig({ JWT_SECRET: 'a' })).toThrow(
      /DATABASE_URL: is required[\s\S]*JWT_REFRESH_SECRET: is required/,
    );
  });

  test('rejects a database URL that is not Postgres', () => {
    expect(() => parseConfig({ ...validEnv, DATABASE_URL: 'mysql://localhost/rfi' })).toThrow(
      'DATABASE_URL: must be a postgres:// URL',
    );
  });

  test.each([
    ['production without the demo', { NODE_ENV: 'production', DEMO_MODE: 'false' }, true],
    ['production with the demo', { NODE_ENV: 'production', DEMO_MODE: 'true' }, false],
    ['development', { NODE_ENV: 'development', DEMO_MODE: 'false' }, false],
  ])('the public default secrets in %s are refused: %s', (name, env, isRefused) => {
    const secrets = { JWT_SECRET: 'change-me', JWT_REFRESH_SECRET: 'own-secret-0123456789' };
    const parse = () => parseConfig({ ...validEnv, ...secrets, ...env });
    if (isRefused) expect(parse).toThrow('set your own JWT_SECRET and JWT_REFRESH_SECRET');
    else expect(parse).not.toThrow();
  });

  test('own secrets are fine in production', () => {
    const env = { ...validEnv, NODE_ENV: 'production', JWT_SECRET: 'x1', JWT_REFRESH_SECRET: 'x2' };
    expect(parseConfig(env)).toMatchObject({ MAX_FILES_PER_RFI: 20, API_RATE_LIMIT: 300 });
  });
});
