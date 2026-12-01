import { APPROVED_STATUSES, RFI_STATUS } from '@rfi/shared';

const RANGE_COLUMNS = ['layer_id as layerId', 'ch_from as from', 'ch_to as to'];

/**
 * Finds the approved and partly approved ranges of all layers of a package.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, decidedBefore?: Date }} filter
 * @returns {Promise<Array<{ layerId: number, from: number, to: number }>>}
 */
export function findApprovedRanges(trx, { packageId, decidedBefore }) {
  const query = trx('rfis')
    .where({ package_id: packageId })
    .whereIn('status', APPROVED_STATUSES)
    .select(RANGE_COLUMNS);
  return decidedBefore ? query.where('decided_at', '<', decidedBefore) : query;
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
