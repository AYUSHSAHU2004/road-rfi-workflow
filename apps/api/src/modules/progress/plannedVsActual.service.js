import { endOfMonthIST, monthOf, toDateIST, totalLength } from '@rfi/shared';
import { clock } from '../../common/clock.js';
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
 * Compares every layer of a package with its monthly plan. All layers have the same months.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number }} query
 */
export async function plannedVsActual(trx, { packageId }) {
  const now = clock.now();
  const today = toDateIST(now);
  const layers = await listLayers(trx);
  const plans = await listPlansOfPackage(trx, packageId);
  const approvals = await findApprovedRanges(trx, { packageId, decidedBy: now });

  const months = listChartMonths({
    planMonths: plans.map((plan) => monthOf(plan.month)),
    approvalMonths: approvals.map((approval) => monthOf(toDateIST(approval.decidedAt))),
    currentMonth: monthOf(today),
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

/** Returns planned vs actual of a package the user may see. */
export async function getPlannedVsActual(user, packageId) {
  await assertPackageVisible(user, packageId);
  const today = toDateIST(clock.now());
  return { packageId, today, layers: await plannedVsActual(db, { packageId }) };
}
