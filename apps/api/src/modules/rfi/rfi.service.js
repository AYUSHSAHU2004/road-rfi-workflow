import { contains, formatRange, RFI_STATUS } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { badRequest, conflict, notFound, unprocessable } from '../../common/errors.js';
import { assertPackageVisible, visiblePackageIds } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { listAudit, record, recordChanges } from '../audit/audit.service.js';
import { findLayerByCode } from '../layers/layers.repo.js';
import { findPackageById } from '../packages/packages.repo.js';
import { toDto, toShortDto } from './rfi.mapper.js';
import * as repo from './rfi.repo.js';
import { RANGE_MESSAGE } from './rfi.schemas.js';

const ENTITY = 'rfi';
const DRAFT_COLUMNS = ['package_id', 'layer_id', 'ch_from', 'ch_to', 'description'];

/** Finds an RFI the user may see, or throws 404. */
async function findVisible(trx, user, id, options) {
  const row = await repo.findById(trx, id, options);
  if (!row) throw notFound('NOT_FOUND', 'Not found');
  await assertPackageVisible(user, row.package_id, trx);
  return row;
}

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
    const fields = [{ field: 'chTo', message: RANGE_MESSAGE }];
    throw badRequest('VALIDATION_ERROR', 'Request validation failed', { fields });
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
  const layer = await findLayerByCode(trx, layerCode);
  if (!layer) throw badRequest('UNKNOWN_LAYER', `Unknown layer "${layerCode}"`);

  const range = { from: chFrom, to: chTo };
  assertOrdered(range);
  assertInsidePackage(range, await findPackageById(trx, packageId));
  return { package_id: packageId, layer_id: layer.id, ch_from: chFrom, ch_to: chTo, description };
}

/** The fields every audit entry of this request has in common. */
const auditContext = (user, id, requestId) => ({
  entity: ENTITY,
  entityId: id,
  actorId: user.id,
  requestId,
});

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
    const context = auditContext(user, id, requestId);
    const change = { ...context, before, after, fields: DRAFT_COLUMNS };
    const changed = await recordChanges(trx, change);

    if (changed.length > 0) {
      const bookkeeping = { version: before.version + 1, updated_at: clock.now() };
      await repo.update(trx, id, { ...after, ...bookkeeping });
    }
    return toDto(await repo.findById(trx, id));
  });
}

/** Deletes a draft for good; the audit log keeps the row. */
export function deleteDraft(user, id, requestId) {
  return db.transaction(async (trx) => {
    await lockDraft(trx, user, id);
    const row = await repo.deleteById(trx, id);
    await record(trx, { ...auditContext(user, id, requestId), action: 'DELETE', oldValue: row });
  });
}

/** Returns one RFI with its revisions and its parent. */
export async function get(user, id) {
  const row = await findVisible(db, user, id);
  const chain = row.rfi_no === null ? [] : await repo.findRevisionChain(db, row.rfi_no);
  const parents = row.parent_rfi_id === null ? [] : await repo.findByIds(db, [row.parent_rfi_id]);
  const [parent = null] = parents.map(toShortDto);
  return { ...toDto(row), revisionChain: chain.map(toShortDto), parent };
}

/**
 * Lists one page of the RFIs the user may see.
 * @param {object} user req.user
 * @param {object} query see listQuerySchema
 */
export async function list(user, query) {
  const { rows, total } = await repo.list(db, query, await visiblePackageIds(user));
  return { items: rows.map(toDto), page: query.page, pageSize: query.pageSize, total };
}

/** Returns the audit trail of one RFI, newest first. */
export async function getAudit(user, id) {
  await findVisible(db, user, id);
  return listAudit(db, ENTITY, id);
}
