import { formatChainage, formatRange } from '@rfi/shared';
import { conflict } from '../../../common/errors.js';
import { findLiveOverlaps } from '../rfi.repo.js';

const toRange = (rfi) => ({ from: rfi.ch_from, to: rfi.ch_to });

const toConflict = (rfi) => ({
  id: rfi.id,
  displayNo: rfi.display_no,
  from: rfi.ch_from,
  to: rfi.ch_to,
  fromLabel: formatChainage(rfi.ch_from),
  toLabel: formatChainage(rfi.ch_to),
  status: rfi.status,
});

const describe = (rfi) => `${formatRange(toRange(rfi))} by ${rfi.display_no} (${rfi.status})`;

/**
 * Throws 409 OVERLAP when another live RFI of the same package and layer shares a metre with the
 * stretch. Take repo.lockSubmits first, so simultaneous submits are checked one after the other;
 * the database constraint rfis_no_overlap_live is the safety net.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, layerId: number, from: number, to: number, excludeId: number }} stretch
 */
export async function checkNoOverlap(trx, stretch) {
  const overlaps = await findLiveOverlaps(trx, stretch);
  if (overlaps.length === 0) return;

  throw conflict(
    'OVERLAP',
    `${overlaps[0].layer_code} already requested on ${overlaps.map(describe).join(', ')}`,
    { conflicts: overlaps.map(toConflict) },
  );
}
