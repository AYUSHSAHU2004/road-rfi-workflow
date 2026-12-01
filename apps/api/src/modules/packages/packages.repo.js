/** Finds a package by id. */
export function findPackageById(trx, id) {
  return trx('packages').where({ id }).first();
}

/** Finds and locks a package by id. */
export function lockPackage(trx, id) {
  return trx('packages').where({ id }).forUpdate().first();
}

/** Lists packages with their contractor by ids. */
export function listPackagesWithContractor(trx, ids) {
  return trx('packages')
    .join('companies', 'companies.id', 'packages.contractor_company_id')
    .whereIn('packages.id', ids)
    .orderBy('packages.code')
    .select('packages.*', 'companies.name as contractor_name');
}
