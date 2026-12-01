import { APPROVED_STATUSES, RFI_STATUS } from '@rfi/shared';

const RANGE_COLUMNS = ['layer_id as layerId', 'ch_from as from', 'ch_to as to'];

/**
 * Finds the approved and partly approved ranges of all layers of a package.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, decidedBefore?: Date, decidedBy?: Date }} filter decidedBy includes
 *   the moment itself
 * @returns {Promise<Array<{ layerId: number, from: number, to: number, decidedAt: Date }>>}
 */
export function findApprovedRanges(trx, { packageId, decidedBefore, decidedBy }) {
  const query = trx('rfis')
    .where({ package_id: packageId })
    .whereIn('status', APPROVED_STATUSES)
    .select('decided_at as decidedAt', ...RANGE_COLUMNS);
  if (decidedBefore) query.where('decided_at', '<', decidedBefore);
  if (decidedBy) query.where('decided_at', '<=', decidedBy);
  return query;
}

/**
 * Finds the ranges of all RFIs of a package except drafts.
 * @returns {Promise<Array<{ id: number, layerId: number, from: number, to: number, status: string }>>}
 */
export function findRanges(trx, packageId) {
  return trx('rfis')
    .where({ package_id: packageId })
    .whereNot('status', RFI_STATUS.DRAFT)
    .orderBy('id')
    .select('id', 'status', ...RANGE_COLUMNS);
}
