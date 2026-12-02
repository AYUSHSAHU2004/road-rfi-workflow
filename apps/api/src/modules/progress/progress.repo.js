import { RFI_STATUS } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { whereApprovedAtRisk, whereEffectivelyApproved } from '../variant/effectiveApproval.js';

const RANGE_COLUMNS = ['layer_id as layerId', 'ch_from as from', 'ch_to as to'];

/** Adds the filters on the moment of the decision. */
function decidedFilter(query, { decidedBefore, decidedBy }) {
  if (decidedBefore) query.where('rfis.decided_at', '<', decidedBefore);
  if (decidedBy) query.where('rfis.decided_at', '<=', decidedBy);
  return query;
}

/**
 * Finds the ranges of all layers of a package that count as approved work at a moment: approved
 * or partly approved, not revoked and not at risk then (variant B, effectiveApproval.js).
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, decidedBefore?: Date, decidedBy?: Date, asOf?: Date }} filter
 *   decidedBy includes the moment itself; asOf is the moment of the state, default now
 * @returns {Promise<Array<{ layerId: number, from: number, to: number, decidedAt: Date }>>}
 */
export function findApprovedRanges(trx, { packageId, asOf = clock.now(), ...decided }) {
  const query = trx('rfis')
    .where('rfis.package_id', packageId)
    .select('rfis.decided_at as decidedAt', ...RANGE_COLUMNS);
  return whereEffectivelyApproved(decidedFilter(query, decided), asOf);
}

/**
 * Finds approved ranges that are at risk at a moment: built, but not counted (variant B).
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, decidedBefore?: Date, asOf?: Date }} filter
 * @returns {Promise<Array<{ layerId: number, from: number, to: number }>>}
 */
export function findAtRiskRanges(trx, { packageId, asOf = clock.now(), ...decided }) {
  const query = trx('rfis')
    .where('rfis.package_id', packageId)
    .select(...RANGE_COLUMNS);
  return whereApprovedAtRisk(decidedFilter(query, decided), asOf);
}

/**
 * Finds the ranges of all RFIs of a package except drafts.
 * @returns {Promise<Array<{
 *   id: number, layerId: number, from: number, to: number, status: string, atRisk: boolean,
 * }>>}
 */
export function findRanges(trx, packageId) {
  return trx('rfis')
    .where({ package_id: packageId })
    .whereNot('status', RFI_STATUS.DRAFT)
    .orderBy('id')
    .select('id', 'status', 'at_risk as atRisk', ...RANGE_COLUMNS);
}
