import { formatChainage, RFI_STATUS, subtract } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { db } from '../../db/knex.js';
import { record } from '../audit/audit.service.js';
import { nextRevisionNo } from './numbering.js';
import { auditContext, findVisible } from './rfi.access.js';
import { toDto } from './rfi.mapper.js';
import * as repo from './rfi.repo.js';
import { applyTransition } from './rfi.service.js';
import { assertNotAtRisk, clearSupportedRfis } from '../variant/atRisk.js';
import { assertAssigned, takeOver } from './rules/assignmentRule.js';
import { assertRealPart } from './rules/partialRule.js';

/** What a remainder has in common with the RFI it was cut from. */
const INHERITED_COLUMNS = [
  'rfi_no',
  'package_id',
  'layer_id',
  'description',
  'raised_by',
  'assigned_engineer_id',
  'submitted_at',
  'scheduled_at',
  'inspected_at',
  'inspection_notes',
];

const pick = (row, columns) => Object.fromEntries(columns.map((column) => [column, row[column]]));

const toRange = (row) => ({ from: row.ch_from, to: row.ch_to });

const withLabels = ({ from, to }) => ({ chFrom: formatChainage(from), chTo: formatChainage(to) });

/** Creates one rejected revision per leftover piece, in chainage order. */
async function insertRemainders(trx, { original, pieces, firstRevision, decision }) {
  const remainders = [];
  for (const [i, { from, to }] of pieces.entries()) {
    const { decided_at: decidedAt } = decision;
    const values = {
      ...pick(original, INHERITED_COLUMNS),
      ...decision,
      ch_from: from,
      ch_to: to,
      revision: firstRevision + i,
      status: RFI_STATUS.REJECTED,
      parent_rfi_id: original.id,
      created_at: decidedAt,
      updated_at: decidedAt,
    };
    remainders.push(await repo.insert(trx, values));
  }
  return remainders;
}

/** Audits the split on the original RFI and the creation of each remainder. */
async function recordSplit(trx, { user, requestId, original, approved, remainders }) {
  await record(trx, {
    ...auditContext(user, original.id, requestId),
    action: 'SPLIT',
    oldValue: withLabels(toRange(original)),
    newValue: {
      approved: withLabels(approved),
      remainders: remainders.map((row) => ({
        id: row.id,
        revision: row.revision,
        ...withLabels(toRange(row)),
      })),
    },
  });
  const entries = remainders.map((row) => ({
    ...auditContext(user, row.id, requestId),
    action: 'SPLIT_REMAINDER',
    newValue: row,
  }));
  await record(trx, entries);
}

/**
 * Approves one contiguous part of an inspected RFI. The RFI shrinks to that part; each leftover
 * piece becomes a rejected revision for the contractor to fix. Assigned engineer only.
 * @param {object} user req.user
 * @param {number} id
 * @param {{ version: number, approvedFrom: number, approvedTo: number, reason: string }} input
 * @param {string} requestId
 * @returns {Promise<{ approved: object, remainders: object[] }>} dtos
 */
export function partialApprove(user, id, input, requestId) {
  return db.transaction(async (trx) => {
    const original = await findVisible(trx, user, id);
    // Always before locking single rows, so this cannot deadlock with a resubmit.
    if (original.rfi_no !== null) await repo.lockRevisions(trx, original.rfi_no);

    const whole = toRange(original);
    const approved = { from: input.approvedFrom, to: input.approvedTo };
    const decision = { decided_at: clock.now(), decided_by: user.id };
    const approvedDto = await applyTransition(trx, {
      user,
      requestId,
      rfi: original,
      to: RFI_STATUS.PARTLY_APPROVED,
      expectedVersion: input.version,
      patch: {
        ...takeOver(user, original),
        ch_from: approved.from,
        ch_to: approved.to,
        ...decision,
      },
      extraChecks: () => {
        assertAssigned(user, original);
        assertNotAtRisk(original);
        assertRealPart(whole, approved);
      },
    });

    const chain = await repo.findRevisionChain(trx, original.rfi_no);
    const remainders = await insertRemainders(trx, {
      original,
      pieces: subtract([whole], [approved]),
      firstRevision: nextRevisionNo(chain),
      decision: { ...decision, reject_reason: input.reason },
    });
    await recordSplit(trx, { user, requestId, original, approved, remainders });
    const layerSeq = original.layer_seq;
    await clearSupportedRfis(trx, { packageId: original.package_id, layerSeq, user, requestId });

    const ids = remainders.map((row) => row.id);
    return { approved: approvedDto, remainders: (await repo.findByIds(trx, ids)).map(toDto) };
  });
}
