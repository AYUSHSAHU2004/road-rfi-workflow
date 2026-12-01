import { canTransition } from '@rfi/shared';
import { conflict, forbidden } from '../../../common/errors.js';

/**
 * Throws 403 FORBIDDEN_ROLE or 409 (INVALID_TRANSITION, UNKNOWN_STATUS) unless the role may move
 * an RFI from one status to the other.
 * @param {string} from
 * @param {string} to
 * @param {string} role
 */
export function assertTransition(from, to, role) {
  const { ok, code, reason } = canTransition(from, to, role);
  if (ok) return;
  throw code === 'FORBIDDEN_ROLE' ? forbidden(code, reason) : conflict(code, reason);
}
