import { allowedActions, RFI_STATUS, ROLES } from '@rfi/shared';
import { isAssigned } from './rules/assignmentRule.js';

const { DRAFT, SCHEDULED, INSPECTED, REJECTED } = RFI_STATUS;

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
 * @returns {string[]}
 */
export function listAllowedActions(user, row, chain) {
  if (ASSIGNED_ONLY.includes(row.status) && !isAssigned(user, row)) return [];
  const actions = allowedActions(row.status, user.role);
  return user.role === ROLES.CONTRACTOR ? [...actions, ...contractorExtras(row, chain)] : actions;
}
