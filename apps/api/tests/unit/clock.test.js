import { clock } from '../../src/common/clock.js';

const FIXED = new Date('2026-01-15T06:30:00Z');

describe('clock', () => {
  afterEach(() => {
    process.env.NODE_ENV = 'test';
    clock.reset();
  });

  test('setNow changes now()', () => {
    clock.setNow(FIXED);

    expect(clock.now()).toEqual(FIXED);
  });

  test('changing a returned date does not move the clock', () => {
    clock.setNow(FIXED);
    clock.now().setFullYear(2000);

    expect(clock.now()).toEqual(FIXED);
  });

  test('reset restores the real time', () => {
    clock.setNow(FIXED);
    clock.reset();

    expect(Math.abs(clock.now().getTime() - Date.now())).toBeLessThan(1000);
  });

  test('cannot be changed in production', () => {
    process.env.NODE_ENV = 'production';

    expect(() => clock.setNow(FIXED)).toThrow('production');
    expect(() => clock.reset()).toThrow('production');
  });
});
