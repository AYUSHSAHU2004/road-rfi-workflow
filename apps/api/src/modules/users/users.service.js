import { unauthorized } from '../../common/errors.js';
import { listVisiblePackages } from '../../common/scope.js';
import { findById, listPackagesForUser } from './users.repo.js';

/** Throws 401 for a disabled account. */
export function assertActive(user) {
  if (!user.active) throw unauthorized('ACCOUNT_DISABLED', 'This account is disabled');
}

/**
 * Returns what the web app shows about a user: company and visible packages, no password hash.
 * @param {number} userId
 */
export async function getProfile(userId) {
  const { id, name, email, role, companyId, companyName, companyType } = await findById(userId);
  const assigned = await listPackagesForUser(id);
  const packageIds = assigned.map((pkg) => pkg.id);

  return {
    id,
    name,
    email,
    role,
    company: { id: companyId, name: companyName, type: companyType },
    packages: await listVisiblePackages({ role, companyId, packageIds }),
  };
}
