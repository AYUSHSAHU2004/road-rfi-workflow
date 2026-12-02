import { contains, formatChainage, formatRange, RFI_STATUS, subtract } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { conflict, unprocessable } from '../../common/errors.js';
import { db } from '../../db/knex.js';
import { record } from '../audit/audit.service.js';
import { nextRevisionNo } from '../rfi/numbering.js';
import { auditContext, findVisible } from '../rfi/rfi.access.js';
import { toDto, toShortDto } from '../rfi/rfi.mapper.js';
import * as repo from '../rfi/rfi.repo.js';
import { applyTransition } from '../rfi/rfi.service.js';
import { flagRfisAbove } from './atRisk.js';
import { isVariantEnabled } from './variantSettings.js';

/**
 * Variant B: an engineer of the package takes back an approval after a failed lab test, on the
 * whole range or a part of it. Like a partial approval, the row acted on is the original: it is
 * shrunk to the revoked part and becomes REVOKED, before the parts that stay approved are inserted
 * as new revisions (so the overlap constraint never sees two live rows on one metre). Those keep
 * the original decision, so progress of earlier days does not change.
 */

/** Columns the parts that stay approved keep from the original. */
const KEPT_COLUMNS = [
  'rfi_no',
  'package_id',
  'layer_id',
  'description',
  'raised_by',
  'assigned_engineer_id',
  'submitted_at',
  'scheduled_at',
  'schedule_note',
  'inspected_at',
  'inspection_notes',
  'decided_at',
  'decided_by',
  'decision_remarks',
  'at_risk',
  'at_risk_reason',
  'at_risk_since',
  'status',
];

const pick = (row, columns) => Object.fromEntries(columns.map((column) => [column, row[column]]));
const toRange = (row) => ({ from: row.ch_from, to: row.ch_to });
const withLabels = ({ from, to }) => ({ chFrom: formatChainage(from), chTo: formatChainage(to) });

/** Throws 409 unless variant B is switched on. */
async function assertEnabled(trx) {
  if (!(await isVariantEnabled(trx, 'B'))) {
    throw conflict('VARIANT_DISABLED', 'Revoking approvals (variant B) is switched off');
  }
}

/** Throws 422 INVALID_REVOKE unless the part lies within the approved range. */
function assertRevocablePart(whole, part) {
  if (part.from >= part.to) {
    throw unprocessable('INVALID_REVOKE', 'The revoked part must end after it starts');
  }
  if (!contains(whole, part)) {
    throw unprocessable(
      'INVALID_REVOKE',
      `${formatRange(part)} is outside this RFI (${formatRange(whole)})`,
    );
  }
}

/** Inserts the parts that stay approved as new revisions, in chainage order. */
async function insertKeptParts(trx, { original, pieces }) {
  const chain = await repo.findRevisionChain(trx, original.rfi_no);
  const first = nextRevisionNo(chain);
  const now = clock.now();
  const kept = [];
  for (const [i, { from, to }] of pieces.entries()) {
    kept.push(
      await repo.insert(trx, {
        ...pick(original, KEPT_COLUMNS),
        ch_from: from,
        ch_to: to,
        revision: first + i,
        parent_rfi_id: original.id,
        created_at: now,
        updated_at: now,
      }),
    );
  }
  return kept;
}

/** Audits the split of a partial revoke on the original and on each new part. */
async function recordSplit(trx, { user, requestId, original, revoked, kept }) {
  await record(trx, {
    ...auditContext(user, original.id, requestId),
    action: 'REVOKE_SPLIT',
    oldValue: withLabels(toRange(original)),
    newValue: {
      revoked: withLabels(revoked),
      kept: kept.map((row) => ({
        id: row.id,
        revision: row.revision,
        ...withLabels(toRange(row)),
      })),
    },
  });
  const entries = kept.map((row) => ({
    ...auditContext(user, row.id, requestId),
    action: 'SPLIT_REMAINDER',
    newValue: row,
  }));
  await record(trx, entries);
}

/**
 * Revokes an approved or partly approved RFI, whole or in part, and flags the work above it.
 * @param {object} user req.user, an engineer of the package
 * @param {number} id
 * @param {{
 *   version: number,
 *   labTestRef: string,
 *   reason: string,
 *   revokedFrom?: number,
 *   revokedTo?: number,
 * }} input without revokedFrom and revokedTo the whole range is revoked
 * @param {string} requestId
 * @returns {Promise<{ revoked: object, approved: object[], atRisk: object[] }>} dtos; approved are
 *   the parts that stay approved, atRisk the RFIs above that were flagged
 */
export function revoke(user, id, input, requestId) {
  return db.transaction(async (trx) => {
    await assertEnabled(trx);
    const original = await findVisible(trx, user, id);
    // Before single rows, like a partial approval, so the two cannot deadlock.
    if (original.rfi_no !== null) await repo.lockRevisions(trx, original.rfi_no);

    const whole = toRange(original);
    const part =
      input.revokedFrom === undefined ? whole : { from: input.revokedFrom, to: input.revokedTo };
    const revokedDto = await applyTransition(trx, {
      user,
      requestId,
      rfi: original,
      to: RFI_STATUS.REVOKED,
      expectedVersion: input.version,
      patch: {
        ch_from: part.from,
        ch_to: part.to,
        revoked_at: clock.now(),
        revoked_by: user.id,
        revoke_reason: input.reason,
        lab_test_ref: input.labTestRef,
      },
      extraChecks: () => assertRevocablePart(whole, part),
    });

    const pieces = subtract([whole], [part]);
    const kept = pieces.length > 0 ? await insertKeptParts(trx, { original, pieces }) : [];
    if (kept.length > 0) await recordSplit(trx, { user, requestId, original, revoked: part, kept });

    const reason = `${original.layer_code} approval revoked on ${formatRange(part)} (lab test ${input.labTestRef})`;
    const flagged = await flagRfisAbove(trx, {
      packageId: original.package_id,
      layerSeq: original.layer_seq,
      range: part,
      reason,
      user,
      requestId,
    });

    const approved = await repo.findByIds(
      trx,
      kept.map((row) => row.id),
    );
    const atRisk = await repo.findByIds(trx, flagged);
    return { revoked: revokedDto, approved: approved.map(toDto), atRisk: atRisk.map(toShortDto) };
  });
}
