/**
 * Writes the append-only audit log. Always pass the transaction of the change itself, so the
 * change and its audit rows are saved together or not at all.
 */
import { isDeepStrictEqual } from 'node:util';
import { endOfDayIST, startOfDayIST } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { db } from '../../db/knex.js';
import { insertAll, list, listByEntity } from './audit.repo.js';

/**
 * @typedef {object} AuditEntry
 * @property {string} entity for example "rfi"
 * @property {number} entityId
 * @property {string} action CREATE, UPDATE, STATUS_CHANGE, DELETE, SPLIT, LOGIN, ...
 * @property {string} [field]
 * @property {unknown} [oldValue]
 * @property {unknown} [newValue]
 * @property {number} actorId
 * @property {string} requestId
 */

/** Any value as JSON text; undefined and null become SQL NULL. */
const toJson = (value) => (value === undefined || value === null ? null : JSON.stringify(value));

/** @param {AuditEntry} entry */
function toRow(entry) {
  return {
    entity: entry.entity,
    entity_id: String(entry.entityId),
    action: entry.action,
    field: entry.field ?? null,
    old_value: toJson(entry.oldValue),
    new_value: toJson(entry.newValue),
    actor_id: entry.actorId,
    request_id: entry.requestId,
    at: clock.now(),
  };
}

/** Turns an audit row into what the API returns. */
function toDto(row) {
  return {
    id: row.id,
    action: row.action,
    field: row.field,
    oldValue: row.old_value,
    newValue: row.new_value,
    actor: row.actor_id === null ? null : { id: row.actor_id, name: row.actor_name },
    requestId: row.request_id,
    at: row.at,
  };
}

/**
 * Records one or more changes.
 * @param {import('knex').Knex.Transaction} trx
 * @param {AuditEntry | AuditEntry[]} entries
 */
export async function record(trx, entries) {
  await insertAll(trx, [entries].flat().map(toRow));
}

/**
 * Records one UPDATE per field whose value changed, and nothing if none did.
 * @param {import('knex').Knex.Transaction} trx
 * @param {object} change
 * @param {string} change.entity
 * @param {number} change.entityId
 * @param {object} change.before
 * @param {object} change.after
 * @param {string[]} change.fields the fields to compare
 * @param {number} change.actorId
 * @param {string} change.requestId
 * @returns {Promise<string[]>} the fields that changed
 */
export async function recordChanges(trx, { before, after, fields, ...context }) {
  const changed = fields.filter((field) => !isDeepStrictEqual(before[field], after[field]));
  if (changed.length > 0) {
    const entries = changed.map((field) => ({
      ...context,
      action: 'UPDATE',
      field,
      oldValue: before[field],
      newValue: after[field],
    }));
    await record(trx, entries);
  }
  return changed;
}

/**
 * Lists the audit trail of one record, newest first.
 * @param {import('knex').Knex} trx
 * @param {string} entity
 * @param {number} entityId
 */
export async function listAudit(trx, entity, entityId) {
  const rows = await listByEntity(trx, entity, entityId);
  return rows.map(toDto);
}

/**
 * Lists one page of the whole audit log, newest first.
 * @param {object} query see auditQuerySchema; from and to are IST days, both included
 */
export async function searchAudit({ from, to, ...query }) {
  const since = from && startOfDayIST(from);
  const before = to && endOfDayIST(to);
  const { rows, total } = await list(db, { ...query, since, before });
  const items = rows.map((row) => ({ entity: row.entity, entityId: row.entity_id, ...toDto(row) }));
  return { items, page: query.page, pageSize: query.pageSize, total };
}
