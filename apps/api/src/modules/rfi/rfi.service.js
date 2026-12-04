import { contains, formatRange, RFI_STATUS } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { badRequest, conflict, unprocessable, validationError } from '../../common/errors.js';
import { assertPackageVisible, visiblePackageIds } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { listAudit, record, recordChanges } from '../audit/audit.service.js';
import { deleteAllOfRfi } from '../attachments/attachments.service.js';
import { removeFiles } from '../attachments/storage.js';
import { assertNotAtRisk, clearSupportedRfis } from '../variant/atRisk.js';
import { validateSubmission } from '../variant/submission.js';
import { isVariantEnabled } from '../variant/variantSettings.js';
import { getLayerByCode } from '../layers/layers.service.js';
import { findPackageById } from '../packages/packages.repo.js';
import { nextRevisionNo, nextRfiNo } from './numbering.js';
import { auditContext, ENTITY, findVisible } from './rfi.access.js';
import { findResubmission, listAllowedActions } from './rfi.actions.js';
import { toDto, toShortDto } from './rfi.mapper.js';
import * as repo from './rfi.repo.js';
import { RANGE_MESSAGE } from './rfi.schemas.js';
import { assertAssigned, takeOver } from './rules/assignmentRule.js';
import { assertVersion, staleError } from './rules/staleRule.js';
import { assertTransition } from './rules/transitionRule.js';

const SCHEDULE_TOLERANCE_MS = 5 * 60_000;
const DRAFT_COLUMNS = ['package_id', 'layer_id', 'ch_from', 'ch_to', 'description'];

/** Finds and locks a draft the user may change. */
async function lockDraft(trx, user, id) {
  const row = await findVisible(trx, user, id, { forUpdate: true });
  if (row.status !== RFI_STATUS.DRAFT) {
    throw conflict('NOT_EDITABLE', 'Only drafts can be edited');
  }
  return row;
}

/** Throws 400 when the range is reversed, which can happen if an update changes only one end. */
function assertOrdered({ from, to }) {
  if (from >= to) {
    throw validationError([{ field: 'chTo', message: RANGE_MESSAGE }]);
  }
}

/** Throws 422 when the range leaves its package. */
function assertInsidePackage(range, { code, start_ch, end_ch }) {
  const bounds = { from: start_ch, to: end_ch };
  if (!contains(bounds, range)) {
    throw unprocessable(
      'OUT_OF_PACKAGE',
      `${formatRange(range)} is outside ${code} (${formatRange(bounds)})`,
    );
  }
}

/**
 * Checks package, layer and range of a draft.
 * @returns {Promise<object>} the draft as column values
 */
async function toDraftColumns(trx, user, { packageId, layerCode, chFrom, chTo, description }) {
  await assertPackageVisible(user, packageId, trx);
  const layer = await getLayerByCode(trx, layerCode);

  const range = { from: chFrom, to: chTo };
  assertOrdered(range);
  assertInsidePackage(range, await findPackageById(trx, packageId));
  return { package_id: packageId, layer_id: layer.id, ch_from: chFrom, ch_to: chTo, description };
}

/** Throws 422 when an edit moves a numbered revision to another package or layer. */
function assertTargetKept(before, after) {
  const isMoved = before.package_id !== after.package_id || before.layer_id !== after.layer_id;
  if (before.rfi_no !== null && isMoved) {
    throw unprocessable(
      'REVISION_TARGET_FIXED',
      `${before.display_no} must keep its package and layer`,
    );
  }
}

/**
 * Creates a draft. Overlaps and layers below are checked on submit, not here.
 * @param {object} user req.user
 * @param {object} input see createDraftSchema
 * @param {string} requestId
 */
export function createDraft(user, input, requestId) {
  return db.transaction(async (trx) => {
    const columns = await toDraftColumns(trx, user, input);
    const now = clock.now();
    const row = await repo.insert(trx, {
      ...columns,
      status: RFI_STATUS.DRAFT,
      raised_by: user.id,
      created_at: now,
      updated_at: now,
    });
    const context = auditContext(user, row.id, requestId);
    await record(trx, { ...context, action: 'CREATE', newValue: row });
    return toDto(await repo.findById(trx, row.id));
  });
}

/**
 * Changes the given fields of a draft.
 * @param {object} user req.user
 * @param {number} id
 * @param {object} input see updateDraftSchema
 * @param {string} requestId
 */
export function updateDraft(user, id, input, requestId) {
  return db.transaction(async (trx) => {
    const before = await lockDraft(trx, user, id);
    const after = await toDraftColumns(trx, user, {
      packageId: before.package_id,
      layerCode: before.layer_code,
      chFrom: before.ch_from,
      chTo: before.ch_to,
      description: before.description,
      ...input,
    });
    assertTargetKept(before, after);
    const context = auditContext(user, id, requestId);
    const change = { ...context, before, after, fields: DRAFT_COLUMNS };
    const changed = await recordChanges(trx, change);

    if (changed.length > 0) {
      const values = { ...after, updated_at: clock.now() };
      await repo.updateVersion(trx, { id, version: before.version }, values);
    }
    return toDto(await repo.findById(trx, id));
  });
}

/** Deletes a draft and its attachments for good; the audit log keeps the row. */
export async function deleteDraft(user, id, requestId) {
  const storedNames = await db.transaction(async (trx) => {
    await lockDraft(trx, user, id);
    const names = await deleteAllOfRfi(trx, user, id, requestId);
    const row = await repo.deleteById(trx, id);
    await record(trx, { ...auditContext(user, id, requestId), action: 'DELETE', oldValue: row });
    return names;
  });
  await removeFiles(storedNames);
}

/**
 * Moves an RFI to another status. Every status change goes through here. Only one of several
 * simultaneous changes finds the expected version; the others get 409 STALE_RFI.
 * @param {import('knex').Knex.Transaction} trx
 * @param {object} change
 * @param {object} change.user req.user
 * @param {string} change.requestId
 * @param {object} change.rfi the current row with details
 * @param {string} change.to the new status
 * @param {number} change.expectedVersion the version the user saw
 * @param {object} change.patch other columns to set; each is audited
 * @param {() => void} [change.extraChecks] more rules, after the state machine
 * @returns {Promise<object>} the changed RFI as dto
 */
export async function applyTransition(trx, change) {
  const { user, requestId, rfi, to, expectedVersion, patch, extraChecks } = change;
  assertVersion(rfi, expectedVersion);
  assertTransition(rfi.status, to, user.role);
  extraChecks?.();

  const values = { ...patch, status: to, updated_at: clock.now() };
  const after = await repo.updateVersion(trx, { id: rfi.id, version: expectedVersion }, values);
  if (!after) throw staleError(await repo.findById(trx, rfi.id));

  const context = auditContext(user, rfi.id, requestId);
  const status = { field: 'status', oldValue: rfi.status, newValue: to };
  await record(trx, { ...context, ...status, action: 'STATUS_CHANGE' });
  await recordChanges(trx, { ...context, before: rfi, after, fields: Object.keys(patch) });
  return toDto(await repo.findById(trx, rfi.id));
}

/** Throws unless the stretch may be submitted: layer below, minimum length (variant D), overlaps. */
function checkStretch(trx, row) {
  const submission = {
    packageId: row.package_id,
    layerId: row.layer_id,
    layerSeq: row.layer_seq,
    from: row.ch_from,
    to: row.ch_to,
    excludeId: row.id,
    parentRfiId: row.parent_rfi_id,
  };
  return validateSubmission(trx, submission, { lock: true });
}

/** Takes a number for a first submit; a revision keeps the one it has. */
function resolveRfiNo(trx, row) {
  if (row.rfi_no !== null) return row.rfi_no;
  return nextRfiNo(trx, {
    packageId: row.package_id,
    packageCode: row.package_code,
    layerId: row.layer_id,
    layerCode: row.layer_code,
  });
}

/**
 * Submits a draft for inspection.
 * @param {object} user req.user
 * @param {number} id
 * @param {string} requestId
 */
export function submit(user, id, requestId) {
  return db.transaction(async (trx) => {
    const rfi = await findVisible(trx, user, id, { forUpdate: true });
    const to = RFI_STATUS.SUBMITTED;
    // Also checked by applyTransition, but a number may only be taken when the submit is allowed.
    assertTransition(rfi.status, to, user.role);
    await checkStretch(trx, rfi);

    const patch = { rfi_no: await resolveRfiNo(trx, rfi), submitted_at: clock.now() };
    const expectedVersion = rfi.version;
    return applyTransition(trx, { user, requestId, rfi, to, expectedVersion, patch });
  });
}

/**
 * Runs one engineer action in a transaction; afterwards, if given, more work in the same one. An
 * engineer acting for a deactivated one becomes the assigned engineer.
 */
function act(user, id, requestId, { extraChecks, afterwards, patch, ...change }) {
  return db.transaction(async (trx) => {
    const rfi = await findVisible(trx, user, id);
    const checks = () => extraChecks(rfi);
    const dto = await applyTransition(trx, {
      ...change,
      patch: { ...takeOver(user, rfi), ...patch },
      user,
      requestId,
      rfi,
      extraChecks: checks,
    });
    await afterwards?.(trx, rfi);
    return dto;
  });
}

/** Variant B: after an approval, work above that is supported again is no longer at risk. */
const clearAbove = (user, requestId) => (trx, rfi) =>
  clearSupportedRfis(trx, { packageId: rfi.package_id, layerSeq: rfi.layer_seq, user, requestId });

/** Throws 400 when a visit is planned in the past; a few minutes are tolerated. */
function assertNotInPast(scheduledAt) {
  if (scheduledAt.getTime() < clock.now().getTime() - SCHEDULE_TOLERANCE_MS) {
    throw badRequest('SCHEDULE_IN_PAST', 'The inspection cannot be scheduled in the past');
  }
}

/** Plans the site visit. Any engineer of the package may; they become the assigned engineer. */
export function schedule(user, id, { version, scheduledAt, note }, requestId) {
  return act(user, id, requestId, {
    to: RFI_STATUS.SCHEDULED,
    expectedVersion: version,
    patch: { scheduled_at: scheduledAt, assigned_engineer_id: user.id, schedule_note: note },
    extraChecks: () => assertNotInPast(scheduledAt),
  });
}

/** Records the site visit. Assigned engineer only, like approve and reject. */
export function inspect(user, id, { version, notes }, requestId) {
  return act(user, id, requestId, {
    to: RFI_STATUS.INSPECTED,
    expectedVersion: version,
    patch: { inspected_at: clock.now(), inspection_notes: notes },
    extraChecks: (rfi) => assertAssigned(user, rfi),
  });
}

/** Approves the whole stretch. */
export function approve(user, id, { version, remarks }, requestId) {
  return act(user, id, requestId, {
    to: RFI_STATUS.APPROVED,
    expectedVersion: version,
    patch: { decided_at: clock.now(), decided_by: user.id, decision_remarks: remarks },
    extraChecks: (rfi) => {
      assertAssigned(user, rfi);
      assertNotAtRisk(rfi);
    },
    afterwards: clearAbove(user, requestId),
  });
}

/** Rejects the whole stretch, which frees it for a new revision. */
export function reject(user, id, { version, reason }, requestId) {
  return act(user, id, requestId, {
    to: RFI_STATUS.REJECTED,
    expectedVersion: version,
    patch: { decided_at: clock.now(), decided_by: user.id, reject_reason: reason },
    extraChecks: (rfi) => assertAssigned(user, rfi),
  });
}

/**
 * Checks that a rejected RFI may be resubmitted now.
 * @returns {Promise<number>} the number of the new revision
 */
async function nextRevision(trx, source) {
  // The lock lets changes to the revisions of one RFI number run only one after the other.
  await repo.lockRevisions(trx, source.rfi_no);
  const chain = await repo.findRevisionChain(trx, source.rfi_no);
  const newer = findResubmission(chain, source.id);
  if (newer) {
    throw conflict('ALREADY_RESUBMITTED', `Already resubmitted as ${newer.display_no}`);
  }
  return nextRevisionNo(chain);
}

/**
 * Creates a draft with the next revision of a rejected RFI. The rejected row stays as it is.
 * @param {object} user req.user
 * @param {number} id the rejected RFI
 * @param {{ version: number }} input
 * @param {string} requestId
 */
export function resubmit(user, id, { version }, requestId) {
  return db.transaction(async (trx) => {
    const source = await findVisible(trx, user, id);
    if (source.status !== RFI_STATUS.REJECTED) {
      throw conflict('NOT_REJECTED', 'Only rejected RFIs can be resubmitted');
    }
    assertVersion(source, version);

    const now = clock.now();
    const { rfi_no, package_id, layer_id, ch_from, ch_to, description } = source;
    const row = await repo.insert(trx, {
      ...{ rfi_no, package_id, layer_id, ch_from, ch_to, description },
      revision: await nextRevision(trx, source),
      parent_rfi_id: source.id,
      status: RFI_STATUS.DRAFT,
      raised_by: user.id,
      created_at: now,
      updated_at: now,
    });
    const context = auditContext(user, row.id, requestId);
    await record(trx, { ...context, action: 'RESUBMIT', newValue: row });
    return toDto(await repo.findById(trx, row.id));
  });
}

/** Returns one RFI with its revisions, its parent and what the user can do with it. */
export async function get(user, id) {
  const row = await findVisible(db, user, id);
  const chain = row.rfi_no === null ? [] : await repo.findRevisionChain(db, row.rfi_no);
  const parents = row.parent_rfi_id === null ? [] : await repo.findByIds(db, [row.parent_rfi_id]);
  const [parent = null] = parents.map(toShortDto);
  return {
    ...toDto(row),
    revisionChain: chain.map(toShortDto),
    parent,
    allowedActions: listAllowedActions(user, row, chain, {
      canRevoke: await isVariantEnabled(db, 'B'),
    }),
  };
}

/**
 * Lists one page of the RFIs the user may see.
 * @param {object} user req.user
 * @param {object} query see listQuerySchema
 */
export async function list(user, { assignedTo, ...query }) {
  const filters = assignedTo === 'me' ? { ...query, engineerId: user.id } : query;
  const { rows, total } = await repo.list(db, filters, await visiblePackageIds(user));
  return { items: rows.map(toDto), page: query.page, pageSize: query.pageSize, total };
}

/** Returns the audit trail of one RFI, newest first. */
export async function getAudit(user, id) {
  await findVisible(db, user, id);
  return listAudit(db, ENTITY, id);
}
