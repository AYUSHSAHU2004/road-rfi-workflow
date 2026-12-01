import { RFI_STATUS, ROLES } from '@rfi/shared';
import { AppError, conflict, forbidden } from '../../common/errors.js';
import { assertAssigned } from '../rfi/rules/assignmentRule.js';

/** When each role may add or delete attachments. Other roles never may. */
const OPEN_STATUSES = {
  [ROLES.CONTRACTOR]: [RFI_STATUS.DRAFT, RFI_STATUS.SUBMITTED],
  [ROLES.ENGINEER]: [RFI_STATUS.SCHEDULED, RFI_STATUS.INSPECTED],
};

/**
 * Throws 403 or 409 unless the user may add or delete attachments of the RFI now: the contractor
 * until it is scheduled, then the assigned engineer until the decision.
 * @param {object} user req.user
 * @param {object} rfi row with details, visible to the user
 */
export function assertCanAttach(user, rfi) {
  const statuses = OPEN_STATUSES[user.role];
  if (!statuses) {
    throw forbidden('FORBIDDEN_ROLE', 'Only contractors and engineers can change attachments');
  }
  if (!statuses.includes(rfi.status)) {
    throw conflict(
      'ATTACHMENTS_CLOSED',
      `${user.role} can change attachments only while the RFI is ${statuses.join(' or ')}; ` +
        `it is ${rfi.status}`,
    );
  }
  if (user.role === ROLES.ENGINEER) assertAssigned(user, rfi);
}

/** Like assertCanAttach, as true or false. */
export function canAttach(user, rfi) {
  try {
    assertCanAttach(user, rfi);
    return true;
  } catch (err) {
    if (err instanceof AppError) return false;
    throw err;
  }
}
