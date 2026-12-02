import { endOfDayIST, endOfMonthIST, monthOf, toDateIST, totalLength } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { badRequest } from '../../common/errors.js';
import { assertPackageVisible } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { listLayers } from '../layers/layers.repo.js';
import { listPlansOfPackage } from '../plans/plans.repo.js';
import { accumulatePlan, compareWithPlan, listChartMonths } from './planMath.js';
import { findApprovedRanges } from './progress.repo.js';

const METRES_PER_KM = 1000;

const toKm = (metres) => Math.round(metres) / METRES_PER_KM;
const toMetres = (km) => Math.round(km * METRES_PER_KM);

/** Planned metres of one layer by month. */
function toPlan(rows) {
  return new Map(rows.map((row) => [monthOf(row.month), toMetres(row.plannedKm)]));
}

/** Metres approved before a moment. */
function approvedBefore(approvals, time) {
  return totalLength(approvals.filter((approval) => approval.decidedAt < time));
}

/** Compares one layer with its plan, month by month and today. */
function compareLayer({ layer, months, planRows, approvals, today }) {
  const plan = toPlan(planRows);
  const actualM = totalLength(approvals);
  const { plannedTodayM, daysBehind, status } = compareWithPlan({ plan, actualM, today });

  const points = accumulatePlan(months, plan).map(({ month, plannedM, plannedCumM }) => ({
    month,
    plannedKm: toKm(plannedM),
    plannedCumKm: toKm(plannedCumM),
    actualCumKm:
      month > monthOf(today) ? null : toKm(approvedBefore(approvals, endOfMonthIST(month))),
  }));
  return {
    layer: { code: layer.code, name: layer.name, seq: layer.seq },
    points,
    todayPlannedKm: toKm(plannedTodayM),
    todayActualKm: toKm(actualM),
    daysBehind,
    status,
  };
}

/**
 * Compares every layer of a package with its monthly plan as on a day: only approvals until its
 * end count, and the plan is compared with that day. All layers have the same months, which do
 * not depend on the day.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, asOn?: string }} query asOn is an IST day not after today; default
 *   today
 */
export async function plannedVsActual(trx, { packageId, asOn }) {
  const now = clock.now();
  const currentDay = toDateIST(now);
  const today = asOn ?? currentDay;
  const decidedBy = today === currentDay ? now : new Date(endOfDayIST(today).getTime() - 1);
  const layers = await listLayers(trx);
  const plans = await listPlansOfPackage(trx, packageId);
  const approvals = await findApprovedRanges(trx, { packageId, decidedBy, asOf: decidedBy });

  const months = listChartMonths({
    planMonths: plans.map((plan) => monthOf(plan.month)),
    approvalMonths: approvals.map((approval) => monthOf(toDateIST(approval.decidedAt))),
    currentMonth: monthOf(currentDay),
  });
  const ofLayer = (rows, { id }) => rows.filter((row) => row.layerId === id);
  return layers.map((layer) =>
    compareLayer({
      layer,
      months,
      planRows: ofLayer(plans, layer),
      approvals: ofLayer(approvals, layer),
      today,
    }),
  );
}

/**
 * Returns planned vs actual of a package the user may see, as on a day.
 * @param {object} user req.user
 * @param {number} packageId
 * @param {{ asOn?: string }} query asOn is an IST day, at most today
 * @returns {Promise<{ packageId: number, today: string, asOn: string, layers: object[] }>}
 */
export async function getPlannedVsActual(user, packageId, { asOn } = {}) {
  await assertPackageVisible(user, packageId);
  const today = toDateIST(clock.now());
  if (asOn > today) throw badRequest('AS_ON_IN_FUTURE', `asOn cannot be after today (${today})`);
  const day = asOn ?? today;
  return {
    packageId,
    today,
    asOn: day,
    layers: await plannedVsActual(db, { packageId, asOn: day }),
  };
}
