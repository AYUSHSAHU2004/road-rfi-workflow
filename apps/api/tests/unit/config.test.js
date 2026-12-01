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
});
