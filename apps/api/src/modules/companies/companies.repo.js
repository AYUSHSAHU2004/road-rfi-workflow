/** Lists all companies by name. */
export function listCompanies(trx) {
  return trx('companies').orderBy('name');
}

/** Finds a company by id. */
export function findCompanyById(trx, id) {
  return trx('companies').where({ id }).first();
}

/** Finds and locks a company by id. */
export function lockCompany(trx, id) {
  return trx('companies').where({ id }).forUpdate().first();
}

/** True if a company has users or packages. */
export async function isCompanyInUse(trx, id) {
  const user = await trx('users').where({ company_id: id }).first('id');
  const pkg = await trx('packages').where({ contractor_company_id: id }).first('id');
  return Boolean(user || pkg);
}
