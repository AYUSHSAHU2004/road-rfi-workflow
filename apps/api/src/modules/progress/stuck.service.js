import { formatChainage, intersects, subtract } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { assertPackageVisible } from '../../common/scope.js';
import { config } from '../../config.js';
import { db } from '../../db/knex.js';
import { listLayers } from '../layers/layers.repo.js';
import { toDto } from '../rfi/rfi.mapper.js';
import { findWaiting } from '../rfi/rfi.repo.js';
import { findApprovedRanges, findRanges } from './progress.repo.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Whole units between two times. */
const elapsed = (from, to, unitMs) => Math.floor((to - from) / unitMs);

/** The most recent decision among the approvals on a stretch. */
function latestDecision(approvals, stretch) {
  const times = approvals
    .filter((approval) => intersects(approval, stretch))
    .map((approval) => approval.decidedAt.getTime());
  return new Date(Math.max(...times));
}

/** Finds the stretches of one layer that were approved long ago and have no RFI of the next one. */
function findIdleOfLayer({ layer, nextLayer, approvals, nextRanges, now }) {
  return subtract(approvals, nextRanges).map(({ from, to }) => {
    const approvedOn = latestDecision(approvals, { from, to });
    return {
      layer: { code: layer.code, name: layer.name, seq: layer.seq },
      nextLayer: { code: nextLayer.code, name: nextLayer.name, seq: nextLayer.seq },
      from,
      to,
      fromLabel: formatChainage(from),
      toLabel: formatChainage(to),
      approvedOn,
      daysIdle: elapsed(approvedOn, now, DAY_MS),
    };
  });
}

/**
 * Lists approved stretches on which the next layer has not been requested for STUCK_IDLE_DAYS.
 * The top layer is never idle.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number }} query
 */
export async function findIdle(trx, { packageId }) {
  const now = clock.now();
  const layers = await listLayers(trx);
  const approvals = await findApprovedRanges(trx, {
    packageId,
    decidedBy: new Date(now.getTime() - config.STUCK_IDLE_DAYS * DAY_MS),
  });
  const ranges = await findRanges(trx, packageId);
  const ofLayer = (rows, { id }) => rows.filter((row) => row.layerId === id);

  const idle = layers.slice(0, -1).flatMap((layer, i) =>
    findIdleOfLayer({
      layer,
      nextLayer: layers[i + 1],
      approvals: ofLayer(approvals, layer),
      nextRanges: ofLayer(ranges, layers[i + 1]),
      now,
    }),
  );
  return idle.sort((a, b) => b.daysIdle - a.daysIdle);
}

/**
 * Lists RFIs that were submitted more than WAITING_HOURS ago and are not inspected yet.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number }} query
 */
export async function findWaitingRfis(trx, { packageId }) {
  const now = clock.now();
  const submittedBy = new Date(now.getTime() - config.WAITING_HOURS * HOUR_MS);
  const rows = await findWaiting(trx, { packageId, submittedBy });

  return rows.map(toDto).map((rfi) => ({
    id: rfi.id,
    displayNo: rfi.displayNo,
    layer: rfi.layer,
    from: rfi.chFrom,
    to: rfi.chTo,
    fromLabel: rfi.chFromLabel,
    toLabel: rfi.chToLabel,
    status: rfi.status,
    submittedAt: rfi.submittedAt,
    scheduledAt: rfi.scheduledAt,
    hoursWaiting: elapsed(rfi.submittedAt, now, HOUR_MS),
    assignedEngineer: rfi.assignedEngineer,
  }));
}

/** Returns the stuck stretches and RFIs of a package the user may see. */
export async function getStuck(user, packageId) {
  await assertPackageVisible(user, packageId);
  return {
    packageId,
    idleDays: config.STUCK_IDLE_DAYS,
    waitingHours: config.WAITING_HOURS,
    idle: await findIdle(db, { packageId }),
    waiting: await findWaitingRfis(db, { packageId }),
  };
}
