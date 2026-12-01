import { notFound } from '../../common/errors.js';
import { assertPackageVisible } from '../../common/scope.js';
import { findById } from './rfi.repo.js';

/** Entity name of RFIs in the audit log. */
export const ENTITY = 'rfi';

/**
 * Finds an RFI the user may see, or throws 404.
 * @param {import('knex').Knex} trx
 * @param {object} user req.user
 * @param {number} id
 * @param {{ forUpdate?: boolean }} [options]
 */
export async function findVisible(trx, user, id, options) {
  const row = await findById(trx, id, options);
  if (!row) throw notFound('NOT_FOUND', 'Not found');
  await assertPackageVisible(user, row.package_id, trx);
  return row;
}

/** The fields every audit entry of one request about one RFI has in common. */
export const auditContext = (user, id, requestId) => ({
  entity: ENTITY,
  entityId: id,
  actorId: user.id,
  requestId,
});
