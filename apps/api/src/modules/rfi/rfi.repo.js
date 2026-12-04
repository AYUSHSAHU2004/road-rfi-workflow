import { APPROVED_STATUSES, LIVE_STATUSES, RFI_STATUS } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { containing } from '../../common/sql.js';
import { config } from '../../config.js';
import { whereEffectivelyApproved } from '../variant/effectiveApproval.js';

const HOUR_MS = 3_600_000;

/** SQL of the number people see: PKG-1/GSB/0042, PKG-1/GSB/0042/R1 or DRAFT-7. */
const DISPLAY_NO = `COALESCE(rfis.rfi_no, 'DRAFT-' || rfis.id)
  || CASE WHEN rfis.revision > 0 THEN '/R' || rfis.revision ELSE '' END`;

/** SQL that tells whether a contractor must act: rejected, and no revision was made from it. */
const ACTION_NEEDED = `(rfis.status = '${RFI_STATUS.REJECTED}'
  AND NOT EXISTS (SELECT 1 FROM rfis AS newer WHERE newer.parent_rfi_id = rfis.id))`;

/** SQL that tells whether an RFI waits too long for its inspection; the binding is waitingSince(). */
const OVERDUE = `(rfis.status IN ('${RFI_STATUS.SUBMITTED}', '${RFI_STATUS.SCHEDULED}')
  AND rfis.submitted_at <= ?)`;

/** Moment after which a submitted RFI is not overdue yet: now minus WAITING_HOURS. */
const waitingSince = () => new Date(clock.now().getTime() - config.WAITING_HOURS * HOUR_MS);

/** Query for RFIs with everything the mapper needs about packages, layers and people. */
function rfisWithDetails(trx) {
  return trx('rfis')
    .join('packages', 'packages.id', 'rfis.package_id')
    .join('layers', 'layers.id', 'rfis.layer_id')
    .join('users as raiser', 'raiser.id', 'rfis.raised_by')
    .leftJoin('users as engineer', 'engineer.id', 'rfis.assigned_engineer_id')
    .leftJoin('users as decider', 'decider.id', 'rfis.decided_by')
    .leftJoin('users as revoker', 'revoker.id', 'rfis.revoked_by')
    .select(
      'rfis.*',
      'packages.code as package_code',
      'layers.code as layer_code',
      'layers.name as layer_name',
      'layers.seq as layer_seq',
      'raiser.name as raised_by_name',
      'engineer.name as assigned_engineer_name',
      'engineer.active as assigned_engineer_active',
      'decider.name as decided_by_name',
      'revoker.name as revoked_by_name',
      trx.raw(`${DISPLAY_NO} AS display_no`),
      trx.raw(`${ACTION_NEEDED} AS action_needed`),
      trx.raw(`${OVERDUE} AS overdue`, [waitingSince()]),
    );
}

/** Adds the list filters; `from` and `to` keep every RFI that shares a metre with the window. */
function applyFilters(query, { packageId, layerCode, status, from, to, q, engineerId }) {
  if (packageId !== undefined) query.where('rfis.package_id', packageId);
  if (engineerId !== undefined) query.where('rfis.assigned_engineer_id', engineerId);
  if (layerCode !== undefined) query.where('layers.code', layerCode);
  if (status !== undefined) query.whereIn('rfis.status', status);
  if (from !== undefined) query.where('rfis.ch_to', '>', from);
  if (to !== undefined) query.where('rfis.ch_from', '<', to);
  if (q) query.whereRaw(`${DISPLAY_NO} ILIKE ?`, [containing(q)]);
  return query;
}

/** Keeps the RFIs of one package and layer that share a metre with the stretch. */
function whereOnStretch(query, { packageId, layerId, from, to }) {
  return query
    .where({ 'rfis.package_id': packageId, 'rfis.layer_id': layerId })
    .whereRaw('rfis.ch_range && int4range(?, ?)', [from, to]);
}

/** Inserts an RFI and returns the plain row. */
export async function insert(trx, values) {
  const [row] = await trx('rfis').insert(values).returning('*');
  return row;
}

/**
 * Updates an RFI only if it still has the expected version, and adds 1 to the version.
 * @returns {Promise<object | undefined>} the plain row, or undefined if it was changed meanwhile
 */
export async function updateVersion(trx, { id, version }, values) {
  const [row] = await trx('rfis')
    .where({ id, version })
    .update({ ...values, version: version + 1 })
    .returning('*');
  return row;
}

/** Deletes an RFI and returns the plain row it had. */
export async function deleteById(trx, id) {
  const [row] = await trx('rfis').where({ id }).del().returning('*');
  return row;
}

/**
 * Finds an RFI with details.
 * @param {import('knex').Knex} trx
 * @param {number} id
 * @param {{ forUpdate?: boolean }} [options] forUpdate locks the row until the transaction ends
 */
export function findById(trx, id, { forUpdate = false } = {}) {
  const query = rfisWithDetails(trx).where('rfis.id', id).first();
  return forUpdate ? query.forUpdate('rfis') : query;
}

/** Finds RFIs with details by ids. */
export function findByIds(trx, ids) {
  return rfisWithDetails(trx).whereIn('rfis.id', ids).orderBy('rfis.id');
}

/** Finds all revisions of one RFI number, oldest first. */
export function findRevisionChain(trx, rfiNo) {
  return rfisWithDetails(trx).where('rfis.rfi_no', rfiNo).orderBy('rfis.revision');
}

/**
 * Keeps other submits of the same package and layer waiting until the transaction ends. Without it
 * two overlapping ones could block each other inside the overlap constraint (a deadlock).
 */
export function lockSubmits(trx, { packageId, layerId }) {
  return trx.raw('SELECT pg_advisory_xact_lock(?::int, ?::int)', [packageId, layerId]);
}

/** Locks all revisions of one RFI number until the transaction ends. */
export function lockRevisions(trx, rfiNo) {
  return trx('rfis').where({ rfi_no: rfiNo }).orderBy('id').forUpdate().select('id');
}

/**
 * Finds the ranges that reach into a stretch and count as approved now: not revoked and not at
 * risk (variant B).
 * @returns {Promise<Array<{ from: number, to: number }>>}
 */
export function findApprovedRanges(trx, stretch) {
  const query = whereOnStretch(trx('rfis'), stretch).select('ch_from as from', 'ch_to as to');
  return whereEffectivelyApproved(query, clock.now());
}

/** Finds the RFIs, with details, that overlap a stretch, newest first; drafts are left out. */
export function findOnStretch(trx, stretch) {
  return whereOnStretch(rfisWithDetails(trx), stretch)
    .whereNot('rfis.status', RFI_STATUS.DRAFT)
    .orderBy([
      { column: 'rfis.created_at', order: 'desc' },
      { column: 'rfis.id', order: 'desc' },
    ]);
}

/** Finds the RFIs of a package, with details, that reach outside a range; drafts included. */
export function findOutside(trx, packageId, { from, to }) {
  return rfisWithDetails(trx)
    .where('rfis.package_id', packageId)
    .where((outside) => outside.where('rfis.ch_from', '<', from).orWhere('rfis.ch_to', '>', to))
    .orderBy(['rfis.ch_from', 'rfis.id']);
}

/** True if there is any RFI, of one package or at all. */
export async function hasRfis(trx, filter = {}) {
  return Boolean(await trx('rfis').where(filter).first('id'));
}

/** Counts the RFIs of a package by status. */
export function countByStatus(trx, packageId) {
  return trx('rfis').where({ package_id: packageId }).groupBy('status').select('status').count();
}

/** Counts the rejected RFIs of a package that no new revision was made from. */
export async function countNotResubmitted(trx, packageId) {
  const { count } = await trx('rfis')
    .where({ package_id: packageId })
    .whereRaw(ACTION_NEEDED)
    .count()
    .first();
  return count;
}

/** Counts the live RFIs of a package that are at risk (variant B). */
export async function countAtRisk(trx, packageId) {
  const { count } = await trx('rfis')
    .where({ package_id: packageId, at_risk: true })
    .whereIn('status', LIVE_STATUSES)
    .count()
    .first();
  return count;
}

/** Counts the RFIs of a package that were approved, also in part, since a moment. */
export async function countApprovedSince(trx, packageId, since) {
  const { count } = await trx('rfis')
    .where({ package_id: packageId })
    .whereIn('status', APPROVED_STATUSES)
    .where('decided_at', '>=', since)
    .count()
    .first();
  return count;
}

/** Finds the RFIs, with details, submitted by a moment and not inspected yet, oldest first. */
export function findWaiting(trx, { packageId, submittedBy }) {
  return rfisWithDetails(trx)
    .where('rfis.package_id', packageId)
    .whereIn('rfis.status', [RFI_STATUS.SUBMITTED, RFI_STATUS.SCHEDULED])
    .where('rfis.submitted_at', '<=', submittedBy)
    .orderBy(['rfis.submitted_at', 'rfis.id']);
}

/** Finds the live RFIs, with details, that overlap a stretch; `excludeId` is left out. */
export function findLiveOverlaps(trx, { excludeId, ...stretch }) {
  return whereOnStretch(rfisWithDetails(trx), stretch)
    .whereIn('rfis.status', LIVE_STATUSES)
    .whereNot('rfis.id', excludeId)
    .orderBy('rfis.ch_from');
}

/**
 * Columns to order by. RFIs that need action come with the newest submission first, overdue ones
 * with the oldest first.
 */
function toOrder({ column, order }) {
  const newestFirst = { column: 'rfis.id', order: 'desc' };
  if (column === 'overdue') {
    const oldestFirst = { column: 'rfis.submitted_at', order: 'asc', nulls: 'last' };
    return [{ column: 'overdue', order }, oldestFirst, { column: 'rfis.id', order: 'asc' }];
  }
  if (column === 'action_needed') {
    const bySubmission = { column: 'rfis.submitted_at', order: 'desc', nulls: 'last' };
    return [{ column: 'action_needed', order }, bySubmission, newestFirst];
  }
  return [{ column: `rfis.${column}`, order, nulls: 'last' }, newestFirst];
}

/**
 * Lists one page of the RFIs in the visible packages.
 * @returns {Promise<{ rows: object[], total: number }>}
 */
export async function list(trx, { page, pageSize, sort, ...filters }, visiblePackageIds) {
  const query = applyFilters(rfisWithDetails(trx), filters);
  query.whereIn('rfis.package_id', visiblePackageIds);

  const { count } = await query.clone().clearSelect().count('rfis.id').first();
  const rows = await query
    .orderBy(toOrder(sort))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { rows, total: count };
}
