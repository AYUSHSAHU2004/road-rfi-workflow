/** Inserts audit rows. */
export function insertAll(trx, rows) {
  return trx('audit_log').insert(rows);
}

/** Lists the audit rows of one record with the names of the actors, newest first. */
export function listByEntity(trx, entity, entityId) {
  return trx('audit_log')
    .leftJoin('users', 'users.id', 'audit_log.actor_id')
    .where({ entity, entity_id: String(entityId) })
    .orderBy([
      { column: 'audit_log.at', order: 'desc' },
      { column: 'audit_log.id', order: 'desc' },
    ])
    .select('audit_log.*', 'users.name as actor_name');
}
