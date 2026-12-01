import {
  accumulatePlan,
  compareWithPlan,
  listChartMonths,
} from '../../src/modules/progress/planMath.js';

/** Builds a plan from months and km. */
const planOf = (kmByMonth) =>
  new Map(Object.entries(kmByMonth).map(([month, km]) => [month, km * 1000]));

const compare = (kmByMonth, actualKm, today) => {
  const plan = planOf(kmByMonth);
  const { plannedTodayM, ...rest } = compareWithPlan({ plan, actualM: actualKm * 1000, today });
  return { plannedKm: Math.round(plannedTodayM) / 1000, ...rest };
};

// 3 km in April (30 days) is 100 m per day; 3.1 km in May (31 days) too.
const PLAN = { '2026-04': 3, '2026-05': 3.1, '2026-06': 3 };

describe('compareWithPlan', () => {
  test.each([
    ['on track in the middle of a month', 1.5, '2026-04-15', 1.5, 0, 'ON_TRACK'],
    ['on track at the end of a month', 3, '2026-04-30', 3, 0, 'ON_TRACK'],
    ['on track in a later month', 4, '2026-05-10', 4, 0, 'ON_TRACK'],
    ['less than a day behind is on track', 1.45, '2026-04-15', 1.5, 0, 'ON_TRACK'],
    ['behind by one day', 1.4, '2026-04-15', 1.5, 1, 'BEHIND'],
    ['behind inside a month', 1, '2026-04-25', 2.5, 15, 'BEHIND'],
    ['behind across months', 2, '2026-05-15', 4.5, 25, 'BEHIND'],
    ['behind from an interpolated day, rounded up', 1.01, '2026-04-25', 2.5, 14, 'BEHIND'],
    ['nothing done since the plan began', 0, '2026-04-10', 1, 10, 'BEHIND'],
    ['ahead inside a month', 2.5, '2026-04-15', 1.5, -10, 'AHEAD'],
    ['ahead across months', 4, '2026-04-30', 3, -10, 'AHEAD'],
    ['slightly ahead is one day ahead', 1.51, '2026-04-15', 1.5, -1, 'AHEAD'],
    ['as far as the whole plan', 9.1, '2026-04-30', 3, -61, 'AHEAD'],
    ['ahead before the plan began', 0.5, '2026-03-31', 0, -5, 'AHEAD'],
    ['before the plan began', 0, '2026-03-15', 0, 0, 'ON_TRACK'],
    ['finished after the plan ended', 9.1, '2026-08-01', 9.1, 0, 'ON_TRACK'],
    ['not finished after the plan ended', 6.1, '2026-07-10', 9.1, 40, 'BEHIND'],
  ])('%s', (_name, actualKm, today, plannedKm, daysBehind, status) => {
    expect(compare(PLAN, actualKm, today)).toEqual({ plannedKm, daysBehind, status });
  });

  test('ahead of the whole plan', () => {
    expect(compare(PLAN, 9.101, '2026-04-30')).toEqual({
      plannedKm: 3,
      daysBehind: null,
      status: 'AHEAD_OF_PLAN',
    });
  });

  test.each([0, 2])('no plan rows, %i km done', (actualKm) => {
    expect(compare({}, actualKm, '2026-04-15')).toEqual({
      plannedKm: 0,
      daysBehind: null,
      status: 'NO_PLAN',
    });
  });

  describe('flat parts of a plan', () => {
    // Nothing planned in April and June; June has no row at all.
    const FLAT = { '2026-04': 0, '2026-05': 3.1, '2026-07': 3.1 };

    test.each([
      ['nothing planned yet and nothing done', 0, '2026-04-20', 0, 'ON_TRACK'],
      ['what was planned is done, nothing more planned now', 3.1, '2026-06-20', 0, 'ON_TRACK'],
      ['behind counts from the end of the flat part', 0, '2026-05-10', 10, 'BEHIND'],
      ['the same inside the plan', 3.1, '2026-07-10', 10, 'BEHIND'],
      ['ahead counts to the first day it is reached', 3.1, '2026-05-21', -10, 'AHEAD'],
      ['ahead over a flat part', 3.2, '2026-06-30', -1, 'AHEAD'],
    ])('%s', (_name, actualKm, today, daysBehind, status) => {
      expect(compare(FLAT, actualKm, today)).toMatchObject({ daysBehind, status });
    });

    test('a plan of zeros only', () => {
      expect(compare({ '2026-04': 0 }, 0, '2026-05-01').status).toBe('ON_TRACK');
      expect(compare({ '2026-04': 0 }, 0.1, '2026-05-01').status).toBe('AHEAD_OF_PLAN');
    });
  });

  test('a rounding error of the division does not shift the day', () => {
    // 1500 / 2900 * 29 is 15.000000000000002 in floating point.
    expect(compare({ '2028-02': 2.9 }, 1.5, '2028-02-25').daysBehind).toBe(10);
  });

  test('rows in any order', () => {
    const shuffled = { '2026-06': 3, '2026-04': 3, '2026-05': 3.1 };
    expect(compare(shuffled, 2, '2026-05-15').daysBehind).toBe(25);
  });

  test('adding up decimals does not shift days', () => {
    const plan = Object.fromEntries(['04', '05', '06'].map((m) => [`2026-${m}`, 0.1]));
    expect(compare(plan, 0.3, '2026-06-30')).toMatchObject({ daysBehind: 0, status: 'ON_TRACK' });
  });
});

describe('listChartMonths', () => {
  const list = (planMonths, approvalMonths) =>
    listChartMonths({ planMonths, approvalMonths, currentMonth: '2026-06' });

  test.each([
    [
      'plan only',
      ['2026-05', '2026-04', '2026-07'],
      [],
      ['2026-04', '2026-05', '2026-06', '2026-07'],
    ],
    ['an earlier approval', ['2026-05'], ['2026-03'], ['2026-03', '2026-04', '2026-05']],
    ['a later approval', ['2026-04'], ['2026-06'], ['2026-04']],
    ['no plan', [], ['2026-05'], ['2026-05', '2026-06']],
    ['nothing', [], [], []],
  ])('%s', (_name, planMonths, approvalMonths, expected) => {
    expect(list(planMonths, approvalMonths)).toEqual(expected);
  });
});

test('accumulatePlan fills months without a row with 0', () => {
  expect(accumulatePlan(['2026-03', '2026-04', '2026-05', '2026-06'], planOf(PLAN))).toEqual([
    { month: '2026-03', plannedM: 0, plannedCumM: 0 },
    { month: '2026-04', plannedM: 3000, plannedCumM: 3000 },
    { month: '2026-05', plannedM: 3100, plannedCumM: 6100 },
    { month: '2026-06', plannedM: 3000, plannedCumM: 9100 },
  ]);
});
