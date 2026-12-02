import { describePlanStatus, formatPercent } from '../../src/lib/planStatus.js';

test.each([
  ['ON_TRACK', 0, 'On track', 'good'],
  ['AHEAD', -1, '1 day ahead', 'good'],
  ['AHEAD', -12, '12 days ahead', 'good'],
  ['BEHIND', 1, '1 day behind', 'late'],
  ['BEHIND', 15, '15 days behind', 'late'],
  ['BEHIND', 16, '16 days behind', 'veryLate'],
  ['BEHIND', 90, '90 days behind', 'veryLate'],
  ['AHEAD_OF_PLAN', null, 'Plan done', 'good'],
  ['NO_PLAN', null, 'No plan', 'none'],
])('%s with %s days behind is "%s"', (status, daysBehind, label, tone) => {
  expect(describePlanStatus({ status, daysBehind })).toEqual({ label, tone });
});

test.each([
  [16.25, '16.3%'],
  [0, '0.0%'],
  [100, '100.0%'],
])('%d percent is shown as %s', (percent, text) => {
  expect(formatPercent(percent)).toBe(text);
});
