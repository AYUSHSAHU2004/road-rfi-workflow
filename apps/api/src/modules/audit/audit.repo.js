import { clock } from '../../common/clock.js';
import { db } from '../../db/knex.js';

/**
 * Adds one row to the audit log.
 * @param {{ entity: string, entityId: number, action: string, actorId: number, requestId: string }} entry
 * @param {import('knex').Knex} [trx]
 */
export function insertAudit({ entity, entityId, action, actorId, requestId }, trx = db) {
  return trx('audit_log').insert({
    entity,
    entity_id: String(entityId),
    action,
    actor_id: actorId,
    request_id: requestId,
    at: clock.now(),
  });
}
