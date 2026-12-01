/** Finds a package by id. */
export function findPackageById(trx, id) {
  return trx('packages').where({ id }).first();
}
