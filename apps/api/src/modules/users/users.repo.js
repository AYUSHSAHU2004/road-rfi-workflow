import { ROLES } from '@rfi/shared';
import { containing } from '../../common/sql.js';
import { db } from '../../db/knex.js';

const COLUMNS = [
  'users.id',
  'users.name',
  'users.email',
  'users.password_hash as passwordHash',
  'users.role',
  'users.active',
  'users.company_id as companyId',
  'companies.name as companyName',
  'companies.type as companyType',
];

const users = (trx) => trx('users').join('companies', 'companies.id', 'users.company_id');

/** Finds a user with their company by lowercase email. */
export function findByEmail(email, trx = db) {
  return users(trx).where('users.email', email).first(COLUMNS);
}

/** Finds a user with their company by id. */
export function findById(id, trx = db) {
  return users(trx).where('users.id', id).first(COLUMNS);
}

/** Lists the packages a user is assigned to. */
export function listPackagesForUser(userId, trx = db) {
  return trx('packages')
    .join('user_packages', 'user_packages.package_id', 'packages.id')
    .where('user_packages.user_id', userId)
    .select('packages.id', 'packages.code', 'packages.name')
    .orderBy('packages.code');
}

/** Finds and locks the plain row of a user. */
export function lockUser(trx, id) {
  return trx('users').where({ id }).forUpdate().first();
}

/** Lists users with their company by name. */
export function listUsers(trx, { role, companyId, active, q }) {
  const query = users(trx).select(COLUMNS).orderBy(['users.name', 'users.id']);
  if (role !== undefined) query.where('users.role', role);
  if (companyId !== undefined) query.where('users.company_id', companyId);
  if (active !== undefined) query.where('users.active', active);
  if (q) {
    const pattern = containing(q);
    query.where((name) =>
      name.whereILike('users.name', pattern).orWhereILike('users.email', pattern),
    );
  }
  return query;
}

/** Lists which packages some users are assigned to. */
export function listAssignments(trx, userIds) {
  return trx('user_packages')
    .join('packages', 'packages.id', 'user_packages.package_id')
    .whereIn('user_id', userIds)
    .orderBy('packages.code')
    .select('user_id as userId', 'packages.id', 'packages.code');
}

/** Replaces the packages a user is assigned to. */
export async function replaceAssignments(trx, userId, packageIds) {
  await trx('user_packages').where({ user_id: userId }).del();
  if (packageIds.length === 0) return;
  await trx('user_packages').insert(
    packageIds.map((packageId) => ({ user_id: userId, package_id: packageId })),
  );
}

/** Lists the active engineers assigned to a package. */
export function listEngineers(trx, packageId) {
  return trx('users')
    .join('user_packages', 'user_packages.user_id', 'users.id')
    .where({ package_id: packageId, role: ROLES.ENGINEER, active: true })
    .orderBy('users.name')
    .select('users.id', 'users.name');
}

/** Stores a new password hash. */
export function setPassword(trx, id, passwordHash, now) {
  return trx('users').where({ id }).update({ password_hash: passwordHash, updated_at: now });
}
