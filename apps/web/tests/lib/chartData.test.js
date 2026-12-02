import { dayPosition, formatDay, maxKm, shortMonth, toChartData } from '../../src/lib/chartData.js';

const point = (month, plannedCumKm, actualCumKm) => ({ month, plannedCumKm, actualCumKm });
const LAYER = {
  points: [
    point('2026-04', 1, 0.8),
    point('2026-05', 2.5, 1.2),
    point('2026-06', 4, 2),
    point('2026-07', 6, null),
  ],
  todayPlannedKm: 3.25,
  todayActualKm: 2,
};
const MONTHS = LAYER.points.map(({ month }) => month);

describe('dayPosition', () => {
  test.each([
    ['2026-04-30', 1],
    ['2026-06-15', 2.5],
    ['2026-07-31', 4],
    ['2026-05-01', 1 + 1 / 31],
  ])('%s is at %d', (day, x) => {
    expect(dayPosition(MONTHS, day)).toBeCloseTo(x, 10);
  });

  test('a day outside the months has no position', () => {
    expect(dayPosition(MONTHS, '2026-03-31')).toBeNull();
    expect(dayPosition(MONTHS, '2026-08-01')).toBeNull();
  });
});

describe('toChartData', () => {
  test('ends the actual at the day; later months show only the plan', () => {
    expect(toChartData(LAYER, '2026-06-15')).toEqual([
      { x: 0, label: 'Start of Apr 2026', plannedKm: 0, actualKm: 0 },
      { x: 1, label: 'End of Apr 2026', plannedKm: 1, actualKm: 0.8 },
      { x: 2, label: 'End of May 2026', plannedKm: 2.5, actualKm: 1.2 },
      { x: 2.5, label: '15 Jun 2026', plannedKm: 3.25, actualKm: 2 },
      { x: 3, label: 'End of Jun 2026', plannedKm: 4, actualKm: null },
      { x: 4, label: 'End of Jul 2026', plannedKm: 6, actualKm: null },
    ]);
  });

  test('a day at the end of a month replaces the end of that month', () => {
    const rows = toChartData(LAYER, '2026-05-31');
    expect(rows.map(({ x, actualKm }) => [x, actualKm])).toEqual([
      [0, 0],
      [1, 0.8],
      [2, 2],
      [3, null],
      [4, null],
    ]);
  });

  test('an earlier day: no actual in any month after it', () => {
    const rows = toChartData(LAYER, '2026-04-10');
    expect(rows.filter(({ actualKm }) => actualKm !== null).map(({ x }) => x)).toEqual([
      0,
      expect.closeTo(1 / 3, 10),
    ]);
  });

  test('a layer without months has no rows', () => {
    expect(toChartData({ points: [], todayPlannedKm: 0, todayActualKm: 0 }, '2026-06-15')).toEqual(
      [],
    );
  });
});

test('maxKm takes the highest plan or actual of all layers', () => {
  const other = { points: [point('2026-04', 2, 7.5)], todayActualKm: 7.5 };
  expect(maxKm([LAYER, other])).toBe(7.5);
  expect(maxKm([LAYER])).toBe(6);
  expect(maxKm([])).toBe(0);
});

test('formatDay writes a day for people', () => {
  expect(formatDay('2026-12-02')).toBe('02 Dec 2026');
});

test('shortMonth names a month for the axis', () => {
  expect(shortMonth('2026-06')).toBe('Jun 26');
  expect(shortMonth('2027-01')).toBe('Jan 27');
});
