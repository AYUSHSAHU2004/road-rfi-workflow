const NEWEST_FIRST = [
  { column: 'audit_log.at', order: 'desc' },
  { column: 'audit_log.id', order: 'desc' },
];

/** Inserts audit rows. */
export function insertAll(trx, rows) {
  return trx('audit_log').insert(rows);
}

/** Lists the audit rows of one record with the names of the actors, newest first. */
export function listByEntity(trx, entity, entityId) {
  return trx('audit_log')
    .leftJoin('users', 'users.id', 'audit_log.actor_id')
    .where({ entity, entity_id: String(entityId) })
    .orderBy(NEWEST_FIRST)
    .select('audit_log.*', 'users.name as actor_name');
}

/**
 * Lists one page of the audit log with the names of the actors, newest first.
 * @returns {Promise<{ rows: object[], total: number }>}
 */
export async function list(
  trx,
  { entity, entityId, actorId, action, since, before, page, pageSize },
) {
  const query = trx('audit_log').leftJoin('users', 'users.id', 'audit_log.actor_id');
  if (entity !== undefined) query.where('entity', entity);
  if (entityId !== undefined) query.where('entity_id', entityId);
  if (actorId !== undefined) query.where('actor_id', actorId);
  if (action !== undefined) query.where('action', action);
  if (since !== undefined) query.where('at', '>=', since);
  if (before !== undefined) query.where('at', '<', before);

  const { count } = await query.clone().count('audit_log.id').first();
  const rows = await query
    .select('audit_log.*', 'users.name as actor_name')
    .orderBy(NEWEST_FIRST)
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { rows, total: count };
}
