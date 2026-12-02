import { allowedActions, RFI_STATUS, ROLES } from '@rfi/shared';
import { isAssigned } from './rules/assignmentRule.js';

const { DRAFT, SCHEDULED, INSPECTED, REJECTED } = RFI_STATUS;

/** Approving work that is at risk is refused (variant B), rejecting it is not. */
const BLOCKED_WHILE_AT_RISK = ['approve', 'partialApprove'];

/** Statuses whose next step belongs to the assigned engineer only. */
const ASSIGNED_ONLY = [SCHEDULED, INSPECTED];

/** Contractor actions that are not status changes. */
function contractorExtras(row, chain) {
  if (row.status === DRAFT) return ['edit', 'delete'];
  if (row.status === REJECTED && !findResubmission(chain, row.id)) return ['resubmit'];
  return [];
}

/** Finds the revision that was made from a rejected RFI by resubmitting it. */
export function findResubmission(chain, sourceId) {
  return chain.find((revision) => revision.parent_rfi_id === sourceId);
}

/**
 * Lists what the user can do with an RFI they may see, so the UI need not know the rules.
 * @param {object} user req.user
 * @param {object} row RFI with details
 * @param {object[]} chain all revisions of its number
 * @param {{ canRevoke: boolean }} variants whether variant B is switched on
 * @returns {string[]}
 */
export function listAllowedActions(user, row, chain, { canRevoke }) {
  if (ASSIGNED_ONLY.includes(row.status) && !isAssigned(user, row)) return [];
  const actions = allowedActions(row.status, user.role).filter(
    (action) =>
      (action !== 'revoke' || canRevoke) &&
      !(row.at_risk && BLOCKED_WHILE_AT_RISK.includes(action)),
  );
  return user.role === ROLES.CONTRACTOR ? [...actions, ...contractorExtras(row, chain)] : actions;
}
