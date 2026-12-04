import { forbidden } from '../../../common/errors.js';

/**
 * True if the user is the engineer of the RFI, or the assigned engineer was deactivated: then any
 * engineer of the package may go on (routes and scope check role and package).
 */
export const isAssigned = (user, row) =>
  row.assigned_engineer_id === user.id || row.assigned_engineer_active === false;

/**
 * Columns that make the user the engineer of the RFI when they take it over from a deactivated
 * one; nothing otherwise. Audited with the other changed columns.
 */
export const takeOver = (user, row) =>
  row.assigned_engineer_id !== null && row.assigned_engineer_id !== user.id
    ? { assigned_engineer_id: user.id }
    : {};

/** Throws 403 NOT_ASSIGNED unless the user is the engineer of the RFI. */
export function assertAssigned(user, row) {
  if (!isAssigned(user, row)) {
    throw forbidden('NOT_ASSIGNED', `This RFI is assigned to ${row.assigned_engineer_name}`);
  }
}
