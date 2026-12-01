import { endOfDayIST, totalLength } from '@rfi/shared';
import { assertPackageVisible } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { listLayers } from '../layers/layers.repo.js';
import { findPackageById } from '../packages/packages.repo.js';
import { findApprovedRanges } from './progress.repo.js';

const METRES_PER_KM = 1000;

/** Rounds to one decimal. */
const toOneDecimal = (value) => Math.round(value * 10) / 10;

/**
 * Computes how much of each layer is done, in build order. Only approvals count; overlaps count
 * once.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, asOn?: string }} query asOn is an IST day, "YYYY-MM-DD", included
 * @returns {Promise<Array<{ layer: object, doneM: number, doneKm: number, percent: number }>>}
 */
export async function kmDone(trx, { packageId, asOn }) {
  const decidedBefore = asOn && endOfDayIST(asOn);
  const pkg = await findPackageById(trx, packageId);
  const layers = await listLayers(trx);
  const ranges = await findApprovedRanges(trx, { packageId, decidedBefore });

  return layers.map(({ id, code, name, seq }) => {
    const doneM = totalLength(ranges.filter((range) => range.layerId === id));
    return {
      layer: { code, name, seq },
      doneM,
      doneKm: doneM / METRES_PER_KM,
      percent: toOneDecimal((doneM / (pkg.end_ch - pkg.start_ch)) * 100),
    };
  });
}

/** Returns the progress of a package the user may see. */
export async function getProgress(user, packageId, { asOn }) {
  await assertPackageVisible(user, packageId);
  return { packageId, asOn: asOn ?? null, layers: await kmDone(db, { packageId, asOn }) };
}
