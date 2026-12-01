import {
  addMonths,
  daysInMonth,
  endOfMonthIST,
  listMonths,
  monthOf,
  toDateIST,
} from '../src/index.js';

test('monthOf', () => {
  expect(monthOf('2026-03-05')).toBe('2026-03');
});

test.each([
  ['2026-11', 0, '2026-11'],
  ['2026-11', 1, '2026-12'],
  ['2026-11', 2, '2027-01'],
  ['2026-01', -1, '2025-12'],
  ['2026-06', -18, '2024-12'],
])('addMonths(%s, %i) is %s', (month, count, expected) => {
  expect(addMonths(month, count)).toBe(expected);
});

test.each([
  ['2026-03', '2026-03', ['2026-03']],
  ['2025-11', '2026-02', ['2025-11', '2025-12', '2026-01', '2026-02']],
  ['2026-03', '2026-02', []],
])('listMonths(%s, %s) is %j', (first, last, expected) => {
  expect(listMonths(first, last)).toEqual(expected);
});

test.each([
  ['2026-01', 31],
  ['2026-02', 28],
  ['2028-02', 29],
  ['2026-12', 31],
])('daysInMonth(%s) is %i', (month, days) => {
  expect(daysInMonth(month)).toBe(days);
});

test.each([
  ['2026-03', '2026-03-31T18:30:00.000Z'],
  ['2026-02', '2026-02-28T18:30:00.000Z'],
  ['2025-12', '2025-12-31T18:30:00.000Z'],
])('the IST month %s ends at %s', (month, end) => {
  expect(endOfMonthIST(month).toISOString()).toBe(end);
});

test.each([
  ['2026-03-05T18:29:59.999Z', '2026-03-05'],
  ['2026-03-05T18:30:00Z', '2026-03-06'],
  [new Date('2025-12-31T18:30:00Z'), '2026-01-01'],
])('toDateIST(%s) is %s', (time, date) => {
  expect(toDateIST(time)).toBe(date);
});
