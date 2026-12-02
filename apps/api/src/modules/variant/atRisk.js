import { gaps, LIVE_STATUSES } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { unprocessable } from '../../common/errors.js';
import { record } from '../audit/audit.service.js';
import { auditContext } from '../rfi/rfi.access.js';
import { findApprovedRanges } from '../rfi/rfi.repo.js';

/**
 * Variant B: live work on top of a revoked approval is "at risk". It does not count as approved
 * (effectiveApproval.js), cannot be approved, and is cleared once every layer below it is approved
 * again on its whole stretch.
 */

/** Live RFIs of the package above a layer, with their layer, ordered bottom-up. */
function liveAbove(trx, { packageId, layerSeq }) {
  return trx('rfis')
    .join('layers', 'layers.id', 'rfis.layer_id')
    .where('rfis.package_id', packageId)
    .where('layers.seq', '>', layerSeq)
    .whereIn('rfis.status', LIVE_STATUSES)
    .orderBy(['layers.seq', 'rfis.ch_from', 'rfis.id'])
    .select('rfis.*', 'layers.seq as layer_seq');
}

/** Sets or clears the flag of one RFI; a new version, so screens that show it reload. */
function updateFlag(trx, rfi, values) {
  return trx('rfis')
    .where({ id: rfi.id })
    .update({ ...values, version: rfi.version + 1, updated_at: clock.now() });
}

/**
 * Flags every live RFI of a higher layer that overlaps a revoked stretch, and audits each flag.
 * An RFI already at risk keeps the moment it became so and gets the newest reason.
 * @param {import('knex').Knex.Transaction} trx
 * @param {{
 *   packageId: number,
 *   layerSeq: number,
 *   range: { from: number, to: number },
 *   reason: string,
 *   user: object,
 *   requestId: string,
 * }} revoke
 * @returns {Promise<number[]>} ids of the flagged RFIs
 */
export async function flagRfisAbove(trx, { packageId, layerSeq, range, reason, user, requestId }) {
  const rfis = await liveAbove(trx, { packageId, layerSeq })
    .where('rfis.ch_from', '<', range.to)
    .where('rfis.ch_to', '>', range.from);
  const now = clock.now();
  for (const rfi of rfis) {
    await updateFlag(trx, rfi, {
      at_risk: true,
      at_risk_reason: reason,
      at_risk_since: rfi.at_risk ? rfi.at_risk_since : now,
      at_risk_cleared_at: null,
    });
    await record(trx, {
      ...auditContext(user, rfi.id, requestId),
      action: 'FLAG_AT_RISK',
      field: 'at_risk',
      oldValue: rfi.at_risk_reason,
      newValue: reason,
    });
  }
  return rfis.map(({ id }) => id);
}

/** True when every layer below the RFI is approved (and counted) on its whole stretch. */
async function isSupported(trx, rfi, layersBelow) {
  for (const layer of layersBelow) {
    const stretch = {
      packageId: rfi.package_id,
      layerId: layer.id,
      from: rfi.ch_from,
      to: rfi.ch_to,
    };
    const approved = await findApprovedRanges(trx, stretch);
    if (gaps(approved, { from: rfi.ch_from, to: rfi.ch_to }).length > 0) return false;
  }
  return true;
}

/**
 * After an approval: clears the at-risk RFIs above that are supported again, bottom-up, so that a
 * cleared WMM counts for the DBM above it in the same transaction. Each clearing is audited.
 * @param {import('knex').Knex.Transaction} trx
 * @param {{ packageId: number, layerSeq: number, user: object, requestId: string }} approval
 * @returns {Promise<number[]>} ids of the cleared RFIs
 */
export async function clearSupportedRfis(trx, { packageId, layerSeq, user, requestId }) {
  const layers = await trx('layers').orderBy('seq').select('id', 'seq');
  const flagged = await liveAbove(trx, { packageId, layerSeq }).where('rfis.at_risk', true);
  const cleared = [];
  for (const rfi of flagged) {
    const below = layers.filter((layer) => layer.seq < rfi.layer_seq);
    if (!(await isSupported(trx, rfi, below))) continue;
    await updateFlag(trx, rfi, { at_risk: false, at_risk_cleared_at: clock.now() });
    await record(trx, {
      ...auditContext(user, rfi.id, requestId),
      action: 'CLEAR_AT_RISK',
      field: 'at_risk',
      oldValue: rfi.at_risk_reason,
      newValue: null,
    });
    cleared.push(rfi.id);
  }
  return cleared;
}

/** Throws 422 RFI_AT_RISK: work on top of a revoked approval is not approved (decision 1). */
export function assertNotAtRisk(rfi) {
  if (rfi.at_risk) {
    throw unprocessable(
      'RFI_AT_RISK',
      `${rfi.display_no} is at risk: ${rfi.at_risk_reason}. It can be rejected, or approved once ` +
        'the layers below are approved again.',
      { reason: rfi.at_risk_reason },
    );
  }
}
