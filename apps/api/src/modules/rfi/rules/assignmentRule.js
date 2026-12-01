import { forbidden } from '../../../common/errors.js';

/** True if the user is the engineer of the RFI. */
export const isAssigned = (user, row) => row.assigned_engineer_id === user.id;

/** Throws 403 NOT_ASSIGNED unless the user is the engineer of the RFI. */
export function assertAssigned(user, row) {
  if (!isAssigned(user, row)) {
    throw forbidden('NOT_ASSIGNED', `This RFI is assigned to ${row.assigned_engineer_name}`);
  }
}
