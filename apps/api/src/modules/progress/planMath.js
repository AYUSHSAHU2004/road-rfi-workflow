/**
 * Planned vs actual, as pure date maths. Lengths are metres, months "YYYY-MM", dates "YYYY-MM-DD"
 * in IST. The plan of a month grows evenly from day to day; a day counts as a whole, so the plan of
 * a month is reached at the end of its last day.
 */
import { daysInMonth, listMonths, monthOf } from '@rfi/shared';

const DAY_MS = 24 * 3_600_000;
const TOLERANCE_M = 1e-6;

export const PLAN_STATUS = Object.freeze({
  BEHIND: 'BEHIND',
  ON_TRACK: 'ON_TRACK',
  AHEAD: 'AHEAD',
  AHEAD_OF_PLAN: 'AHEAD_OF_PLAN',
  NO_PLAN: 'NO_PLAN',
});

/** Days since 1970, so dates can be subtracted. */
const toDayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/**
 * Lists every month of the plan, also those without a row, with the planned sum before it.
 * @param {Map<string, number>} plan planned metres by month
 */
function toSchedule(plan) {
  const planned = [...plan.keys()].sort();
  let before = 0;
  return listMonths(planned[0], planned.at(-1)).map((month) => {
    const entry = { month, before, planned: plan.get(month) ?? 0 };
    before += entry.planned;
    return entry;
  });
}

/** Planned metres at the end of a day. */
function plannedAt(schedule, date) {
  const month = monthOf(date);
  const shareOfMonth = Number(date.slice(8)) / daysInMonth(month);
  return schedule.reduce((sum, entry) => {
    if (entry.month < month) return sum + entry.planned;
    return entry.month === month ? sum + entry.planned * shareOfMonth : sum;
  }, 0);
}

/**
 * Finds the day on which the plan reaches a length, inside the first month that satisfies `isIn`.
 * Day 0 of a month is the last day of the month before.
 */
function dayReaching(schedule, targetM, isIn) {
  const { month, before, planned } = schedule.find((entry) => isIn(entry.before + entry.planned));
  const share = (targetM - before) / planned;
  const dayOfMonth = Math.ceil(share * daysInMonth(month) - TOLERANCE_M);
  return toDayNumber(`${month}-01`) + dayOfMonth - 1;
}

/** Days behind (positive) or ahead (negative) of a plan that will reach the actual length. */
function countDaysBehind(schedule, { actualM, plannedTodayM, today }) {
  // Behind: from the last day the plan asked for no more than what is done, so a flat part of the
  // plan does not count as delay. Ahead: until the first day the plan reaches what is done.
  const isBehind = plannedTodayM > actualM;
  const isIn = isBehind
    ? (reachedM) => reachedM > actualM + TOLERANCE_M
    : (reachedM) => reachedM >= actualM - TOLERANCE_M;
  return toDayNumber(today) - dayReaching(schedule, actualM, isIn);
}

function toStatus(daysBehind) {
  if (daysBehind === 0) return PLAN_STATUS.ON_TRACK;
  return daysBehind > 0 ? PLAN_STATUS.BEHIND : PLAN_STATUS.AHEAD;
}

/**
 * Compares what is done with the plan.
 * @param {object} input
 * @param {Map<string, number>} input.plan planned metres by month
 * @param {number} input.actualM metres done today
 * @param {string} input.today
 * @returns {{ plannedTodayM: number, daysBehind: number | null, status: string }}
 *   daysBehind is positive when behind and negative when ahead; null without a plan (NO_PLAN) or
 *   when more is done than the whole plan (AHEAD_OF_PLAN)
 */
export function compareWithPlan({ plan, actualM, today }) {
  if (plan.size === 0) return { plannedTodayM: 0, daysBehind: null, status: PLAN_STATUS.NO_PLAN };

  const schedule = toSchedule(plan);
  const plannedTodayM = plannedAt(schedule, today);
  const { before, planned } = schedule.at(-1);
  if (actualM > before + planned + TOLERANCE_M) {
    return { plannedTodayM, daysBehind: null, status: PLAN_STATUS.AHEAD_OF_PLAN };
  }

  const isOnPlan = Math.abs(plannedTodayM - actualM) <= TOLERANCE_M;
  const daysBehind = isOnPlan ? 0 : countDaysBehind(schedule, { actualM, plannedTodayM, today });
  return { plannedTodayM, daysBehind, status: toStatus(daysBehind) };
}

/**
 * Lists the months of the chart: from the first plan month or approval, whichever is earlier, to the
 * last plan month. Without a plan it ends with the current month.
 * @param {{ planMonths: string[], approvalMonths: string[], currentMonth: string }} input
 * @returns {string[]}
 */
export function listChartMonths({ planMonths, approvalMonths, currentMonth }) {
  const first = [...planMonths, ...approvalMonths].sort()[0];
  const last = [...planMonths].sort().at(-1) ?? currentMonth;
  return first === undefined ? [] : listMonths(first, last);
}

/**
 * Adds planned and cumulative metres to a list of months.
 * @param {string[]} months
 * @param {Map<string, number>} plan planned metres by month
 * @returns {Array<{ month: string, plannedM: number, plannedCumM: number }>}
 */
export function accumulatePlan(months, plan) {
  let plannedCumM = 0;
  return months.map((month) => {
    const plannedM = plan.get(month) ?? 0;
    plannedCumM += plannedM;
    return { month, plannedM, plannedCumM };
  });
}
