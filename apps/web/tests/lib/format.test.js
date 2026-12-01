import { formatAge, formatDateIST, formatDateTimeIST, formatKm } from '../../src/lib/format.js';

describe('IST dates', () => {
  test('shifts UTC by 5 h 30 min', () => {
    expect(formatDateTimeIST('2026-03-05T09:00:00Z')).toBe('05 Mar 2026, 14:30 IST');
    expect(formatDateIST('2026-03-05T09:00:00Z')).toBe('05 Mar 2026');
  });

  test('moves to the next day and year when IST is past midnight', () => {
    expect(formatDateTimeIST('2025-12-31T18:30:00Z')).toBe('01 Jan 2026, 00:00 IST');
    expect(formatDateIST('2025-12-31T18:29:59Z')).toBe('31 Dec 2025');
  });

  test('uses a three-letter month', () => {
    expect(formatDateIST('2026-09-10T00:00:00Z')).toBe('10 Sep 2026');
  });
});

describe('formatAge', () => {
  const now = new Date('2026-03-05T12:00:00Z');

  test.each([
    ['2026-03-03T08:00:00Z', '2 d 4 h'],
    ['2026-03-04T12:00:00Z', '1 d 0 h'],
    ['2026-03-04T12:00:01Z', '23 h 59 min'],
    ['2026-03-05T07:50:00Z', '4 h 10 min'],
    ['2026-03-05T11:00:00Z', '1 h 0 min'],
    ['2026-03-05T11:59:59Z', '0 min'],
    ['2026-03-05T13:00:00Z', '0 min'],
  ])('%s is %s', (iso, expected) => {
    expect(formatAge(iso, now)).toBe(expected);
  });

  test('measures from the current time by default', () => {
    expect(formatAge(new Date().toISOString())).toBe('0 min');
  });
});

test.each([
  [300, '0.300 km'],
  [0, '0.000 km'],
  [20000, '20.000 km'],
  [12345, '12.345 km'],
])('formatKm(%i) is %s', (metres, expected) => {
  expect(formatKm(metres)).toBe(expected);
});
