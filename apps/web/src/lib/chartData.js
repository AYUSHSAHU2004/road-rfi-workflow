const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

/** Name of a month for people, for example "Jul 2026". */
function monthName(month) {
  const [, year, number] = month.match(MONTH_PATTERN);
  const name = new Date(Date.UTC(Number(year), Number(number) - 1, 1)).toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  });
  return `${name} ${year}`;
}

/**
 * Formats an IST day "YYYY-MM-DD" for people, for example "02 Dec 2026".
 * @param {string} day
 */
export function formatDay(day) {
  return `${day.slice(8, 10)} ${monthName(day.slice(0, 7))}`;
}

/** Days of a month "YYYY-MM". */
function daysIn(month) {
  const [, year, number] = month.match(MONTH_PATTERN);
  return new Date(Date.UTC(Number(year), Number(number), 0)).getUTCDate();
}

/**
 * Position of a day on the x axis of the chart: month i runs from i to i + 1, and its cumulative
 * values stand at its end.
 * @param {string[]} months "YYYY-MM", in order
 * @param {string} day "YYYY-MM-DD"
 * @returns {number | null} null when the day is outside the months
 */
export function dayPosition(months, day) {
  const index = months.indexOf(day.slice(0, 7));
  if (index === -1) return null;
  return index + Number(day.slice(8, 10)) / daysIn(months[index]);
}

/**
 * Rows of the chart of one layer: a start at 0, the end of every month and the day of the
 * comparison. Actual values stop at that day; later months show only the plan.
 * @param {{ points: object[], todayPlannedKm: number, todayActualKm: number }} layer of the API
 * @param {string} asOn "YYYY-MM-DD", the day the values are compared on
 * @returns {Array<{ x: number, label: string, plannedKm: number, actualKm: number | null }>}
 */
export function toChartData({ points, todayPlannedKm, todayActualKm }, asOn) {
  if (points.length === 0) return [];
  const months = points.map(({ month }) => month);
  const asOnMonth = asOn.slice(0, 7);
  const rows = points.map(({ month, plannedCumKm, actualCumKm }, i) => ({
    x: i + 1,
    label: `End of ${monthName(month)}`,
    plannedKm: plannedCumKm,
    actualKm: month < asOnMonth ? actualCumKm : null,
  }));
  const today = dayPosition(months, asOn);
  const todayRow = {
    x: today,
    label: formatDay(asOn),
    plannedKm: todayPlannedKm,
    actualKm: todayActualKm,
  };
  const start = { x: 0, label: `Start of ${monthName(months[0])}`, plannedKm: 0, actualKm: 0 };
  const others = rows.filter((row) => today === null || row.x !== today);
  const withToday = today === null ? others : [...others, todayRow];
  return [start, ...withToday].sort((a, b) => a.x - b.x);
}

/**
 * Highest km of the plan or the actual over several layers, for a shared y axis. The actual of a
 * month is never more than the actual on the day, so that one is enough.
 */
export function maxKm(layers) {
  const values = layers.flatMap(({ points, todayActualKm }) => [
    todayActualKm,
    ...points.map(({ plannedCumKm }) => plannedCumKm),
  ]);
  return Math.max(0, ...values);
}

/** Short name of a month for an axis, for example "Jun 26". */
export function shortMonth(month) {
  const [name, year] = monthName(month).split(' ');
  return `${name} ${year.slice(2)}`;
}
