import { record, recordChanges } from './audit.service.js';

/** Copies a row without the columns that must not be logged. */
const without = (row, columns) =>
  Object.fromEntries(Object.entries(row).filter(([column]) => !columns.includes(column)));

/**
 * Who does what to which kind of record.
 * @typedef {object} WriteContext
 * @property {string} table
 * @property {string} entity name in the audit log
 * @property {number} actorId
 * @property {string} requestId
 */

/**
 * Inserts a row and audits it.
 * @param {import('knex').Knex.Transaction} trx
 * @param {WriteContext} context
 * @param {object} values
 * @param {string[]} [secretColumns] left out of the audit log
 */
export async function insertAudited(trx, { table, ...context }, values, secretColumns = []) {
  const [row] = await trx(table).insert(values).returning('*');
  const newValue = without(row, secretColumns);
  await record(trx, { ...context, entityId: row.id, action: 'CREATE', newValue });
  return row;
}

/**
 * Updates a row and audits every column that changed; does nothing if none did.
 * @param {import('knex').Knex.Transaction} trx
 * @param {WriteContext} context
 * @param {object} before the current row
 * @param {object} values columns to set; undefined ones are left as they are
 * @param {object} [bookkeeping] columns to set along with a change, not audited
 */
export async function updateAudited(trx, { table, ...context }, before, values, bookkeeping = {}) {
  const given = Object.entries(values).filter(([, value]) => value !== undefined);
  const after = Object.fromEntries(given);
  const change = { ...context, entityId: before.id, before, after, fields: Object.keys(after) };
  const changed = await recordChanges(trx, change);
  if (changed.length > 0) {
    await trx(table)
      .where({ id: before.id })
      .update({ ...after, ...bookkeeping });
  }
}
