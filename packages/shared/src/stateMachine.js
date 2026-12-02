import { APPROVED_STATUSES, LIVE_STATUSES, RFI_STATUS, ROLES } from './constants.js';

const { DRAFT, SUBMITTED, SCHEDULED, INSPECTED, APPROVED, REJECTED, PARTLY_APPROVED, REVOKED } =
  RFI_STATUS;
const { CONTRACTOR, ENGINEER } = ROLES;

/** Action names that do not read well in a message as they are. */
const ACTION_VERBS = { partialApprove: 'partly approve' };

/** Builds the frozen list of transitions leaving one status. */
const edges = (...list) => Object.freeze(list.map(Object.freeze));

/**
 * Every allowed status change, by current status. A status without entries is final for that row:
 * a resubmission creates a new row.
 * @type {Readonly<Record<string, ReadonlyArray<{ to: string, role: string, action: string }>>>}
 */
export const TRANSITIONS = Object.freeze({
  [DRAFT]: edges({ to: SUBMITTED, role: CONTRACTOR, action: 'submit' }),
  [SUBMITTED]: edges({ to: SCHEDULED, role: ENGINEER, action: 'schedule' }),
  [SCHEDULED]: edges({ to: INSPECTED, role: ENGINEER, action: 'inspect' }),
  [INSPECTED]: edges(
    { to: APPROVED, role: ENGINEER, action: 'approve' },
    { to: REJECTED, role: ENGINEER, action: 'reject' },
    { to: PARTLY_APPROVED, role: ENGINEER, action: 'partialApprove' },
  ),
  // Variant B: a failed lab test takes an approval back.
  [APPROVED]: edges({ to: REVOKED, role: ENGINEER, action: 'revoke' }),
  [REJECTED]: edges(),
  [PARTLY_APPROVED]: edges({ to: REVOKED, role: ENGINEER, action: 'revoke' }),
  [REVOKED]: edges(),
});

const isKnown = (status) => Object.hasOwn(TRANSITIONS, status);

const refuse = (code, reason) => ({ ok: false, code, reason });

/** Explains why a status change is not in the table. */
function invalidTransitionReason(from, to) {
  const next = TRANSITIONS[from].map((edge) => edge.to).join(', ');
  const hint = next ? `Allowed next: ${next}.` : `${from} is final.`;
  return `Cannot move an RFI from ${from} to ${to}. ${hint}`;
}

/** Explains who may make a status change. */
function forbiddenRoleReason({ role, action }) {
  const article = /^[AEIOU]/.test(role) ? 'an' : 'a';
  return `Only ${article} ${role} can ${ACTION_VERBS[action] ?? action} an RFI.`;
}

/**
 * Decides whether a role may move an RFI from one status to another.
 * @param {string} from
 * @param {string} to
 * @param {string} role
 * @returns {{ ok: true } | { ok: false, code: string, reason: string }}
 *   code is UNKNOWN_STATUS, INVALID_TRANSITION or FORBIDDEN_ROLE
 * @example canTransition('DRAFT', 'SUBMITTED', 'CONTRACTOR') // { ok: true }
 */
export function canTransition(from, to, role) {
  const unknown = [from, to].filter((status) => !isKnown(status));
  if (unknown.length > 0) return refuse('UNKNOWN_STATUS', `Unknown RFI status "${unknown[0]}".`);

  const edge = TRANSITIONS[from].find((candidate) => candidate.to === to);
  if (!edge) return refuse('INVALID_TRANSITION', invalidTransitionReason(from, to));
  if (edge.role !== role) return refuse('FORBIDDEN_ROLE', forbiddenRoleReason(edge));
  return { ok: true };
}

/**
 * Lists the actions a role can take on an RFI, for showing buttons.
 * @param {string} status
 * @param {string} role
 * @returns {string[]} empty for a final or unknown status
 * @example allowedActions('SUBMITTED', 'ENGINEER') // ['schedule']
 */
export function allowedActions(status, role) {
  if (!isKnown(status)) return [];
  return TRANSITIONS[status].filter((edge) => edge.role === role).map((edge) => edge.action);
}

/**
 * Checks if the status occupies its range, so no other live RFI may overlap it.
 * @param {string} status
 * @returns {boolean}
 */
export function isLive(status) {
  return LIVE_STATUSES.includes(status);
}

/**
 * Checks if the status counts as construction progress.
 * @param {string} status
 * @returns {boolean}
 */
export function isApprovedLike(status) {
  return APPROVED_STATUSES.includes(status);
}
