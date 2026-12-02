import { fromIstInput, toIstInput, tomorrowAtIST } from '../../src/lib/istTime.js';

test('shows a moment in IST, whatever the time zone of the browser', () => {
  expect(toIstInput('2026-03-05T04:30:00Z')).toBe('2026-03-05T10:00');
  expect(toIstInput('2026-03-05T20:00:00Z')).toBe('2026-03-06T01:30');
});

test('reads the text as IST', () => {
  expect(fromIstInput('2026-03-05T10:00').toISOString()).toBe('2026-03-05T04:30:00.000Z');
  expect(fromIstInput(toIstInput('2026-07-01T12:34:00Z')).toISOString()).toBe(
    '2026-07-01T12:34:00.000Z',
  );
});

test.each(['', '2026-03-05', '2026-03-05 10:00', '2026-13-45T10:00'])('%j is no time', (text) => {
  expect(fromIstInput(text)).toBeNull();
});

test('tomorrow is the next IST day', () => {
  expect(tomorrowAtIST(10, new Date('2026-03-05T19:00:00Z'))).toBe('2026-03-07T10:00');
  expect(tomorrowAtIST(9, new Date('2026-03-05T04:00:00Z'))).toBe('2026-03-06T09:00');
});
