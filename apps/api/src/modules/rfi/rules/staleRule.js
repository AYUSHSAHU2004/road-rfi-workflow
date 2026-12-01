import { formatDateTimeIST, RFI_STATUS } from '@rfi/shared';
import { conflict } from '../../../common/errors.js';

/** What was done to reach a status, and which column names the person who did it. */
const LAST_CHANGE = {
  [RFI_STATUS.SCHEDULED]: { verb: 'scheduled', by: 'assigned_engineer_name' },
  [RFI_STATUS.INSPECTED]: { verb: 'inspected', by: 'assigned_engineer_name' },
  [RFI_STATUS.APPROVED]: { verb: 'approved', by: 'decided_by_name' },
  [RFI_STATUS.REJECTED]: { verb: 'rejected', by: 'decided_by_name' },
  [RFI_STATUS.PARTLY_APPROVED]: { verb: 'partly approved', by: 'decided_by_name' },
};

/** Says who last did what to the RFI, as far as its row tells. */
function describeLastChange(row) {
  const change = LAST_CHANGE[row.status];
  const name = change && row[change.by];
  return name ? `${change.verb} by ${name}` : 'changed by someone else';
}

/**
 * Builds the 409 for an action on an RFI that changed since the user loaded it.
 * @param {object} row the current row with details
 */
export function staleError(row) {
  return conflict(
    'STALE_RFI',
    `This RFI was already ${describeLastChange(row)} at ${formatDateTimeIST(row.updated_at)}. ` +
      'Refresh to see the latest.',
    { currentStatus: row.status, currentVersion: row.version },
  );
}

/** Throws 409 STALE_RFI unless the user saw the current version. */
export function assertVersion(row, expectedVersion) {
  if (row.version !== expectedVersion) throw staleError(row);
}
