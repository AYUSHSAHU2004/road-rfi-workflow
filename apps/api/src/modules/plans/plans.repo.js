/**
 * Lists the plan of a package.
 * @returns {Promise<Array<{ layerId: number, month: string, plannedKm: number }>>}
 */
export function listPlansOfPackage(trx, packageId) {
  return trx('monthly_plans')
    .where({ package_id: packageId })
    .select('layer_id as layerId', 'month', 'planned_km as plannedKm');
}

/** Lists plan rows with package, layer and uploader, filtered and limited to visible packages. */
export function listPlans(trx, { packageId, month }, visiblePackageIds) {
  const query = trx('monthly_plans')
    .join('packages', 'packages.id', 'monthly_plans.package_id')
    .join('layers', 'layers.id', 'monthly_plans.layer_id')
    .join('users', 'users.id', 'monthly_plans.uploaded_by')
    .whereIn('package_id', visiblePackageIds)
    .orderBy(['packages.code', 'layers.seq', 'month'])
    .select(
      'monthly_plans.*',
      'packages.code as package_code',
      'layers.code as layer_code',
      'layers.name as layer_name',
      'layers.seq as layer_seq',
      'users.name as uploaded_by_name',
    );
  if (packageId !== undefined) query.where({ package_id: packageId });
  if (month !== undefined) query.where({ month: `${month}-01` });
  return query;
}

/** Keeps other uploads waiting until the transaction ends; reading stays possible. */
export function lockPlans(trx) {
  return trx.raw('LOCK TABLE monthly_plans IN SHARE ROW EXCLUSIVE MODE');
}

/** Lists the plain plan rows of some packages. */
export function findByPackages(trx, packageIds) {
  return trx('monthly_plans').whereIn('package_id', packageIds);
}

/** Inserts plan rows or overwrites those of the same package, layer and month. */
export function upsert(trx, rows) {
  return trx('monthly_plans')
    .insert(rows)
    .onConflict(['package_id', 'layer_id', 'month'])
    .merge(['planned_km', 'uploaded_by', 'uploaded_at'])
    .returning('*');
}
