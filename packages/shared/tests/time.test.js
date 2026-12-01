import { formatDateIST, formatDateTimeIST } from '../src/index.js';

test.each([
  ['2026-03-05T09:00:00Z', '05 Mar 2026', '05 Mar 2026, 14:30 IST'],
  ['2025-12-31T18:29:59Z', '31 Dec 2025', '31 Dec 2025, 23:59 IST'],
  ['2025-12-31T18:30:00Z', '01 Jan 2026', '01 Jan 2026, 00:00 IST'],
  [new Date('2026-09-10T00:00:00Z'), '10 Sep 2026', '10 Sep 2026, 05:30 IST'],
])('%s is %s', (time, date, dateTime) => {
  expect(formatDateIST(time)).toBe(date);
  expect(formatDateTimeIST(time)).toBe(dateTime);
});
