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
