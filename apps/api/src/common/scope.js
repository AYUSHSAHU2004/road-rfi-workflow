import { ROLES } from '@rfi/shared';
import { db } from '../db/knex.js';
import { notFound } from './errors.js';

/** Limits a packages query to what the user may see. */
function applyScope(query, { role, companyId, packageIds }) {
  if (role === ROLES.ADMIN) return query;
  if (role === ROLES.CONTRACTOR) return query.where({ contractor_company_id: companyId });
  return query.whereIn('id', packageIds);
}

/**
 * Lists the packages a user may see: contractors those of their company, engineers and PMs those
 * they are assigned to, admins all.
 * @param {{ role: string, companyId: number, packageIds: number[] }} user
 * @param {import('knex').Knex} [trx]
 * @returns {Promise<Array<{ id: number, code: string, name: string }>>}
 */
export function listVisiblePackages(user, trx = db) {
  return applyScope(trx('packages'), user).select('id', 'code', 'name').orderBy('code');
}

/**
 * Lists the ids of the packages a user may see.
 * @returns {Promise<number[]>}
 */
export async function visiblePackageIds(user, trx = db) {
  const packages = await listVisiblePackages(user, trx);
  return packages.map((pkg) => pkg.id);
}

/**
 * Throws 404 unless the user may see the package. Never 403, so ids cannot be probed.
 * @throws {import('./errors.js').AppError}
 */
export async function assertPackageVisible(user, packageId, trx = db) {
  const ids = await visiblePackageIds(user, trx);
  if (!ids.includes(packageId)) throw notFound('NOT_FOUND', 'Not found');
}
