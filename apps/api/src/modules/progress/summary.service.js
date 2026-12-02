import { RFI_STATUS, startOfWeekIST } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { assertPackageVisible } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import {
  countApprovedSince,
  countAtRisk,
  countByStatus,
  countNotResubmitted,
} from '../rfi/rfi.repo.js';
import { findWaitingRfis } from './stuck.service.js';

/** Statuses between the submit and the decision. */
const OPEN_STATUSES = [RFI_STATUS.SUBMITTED, RFI_STATUS.SCHEDULED, RFI_STATUS.INSPECTED];

/** Returns the numbers at the top of the dashboard for a package the user may see. */
export async function getSummary(user, packageId) {
  await assertPackageVisible(user, packageId);

  const counts = await countByStatus(db, packageId);
  const countOf = (status) => counts.find((row) => row.status === status)?.count ?? 0;
  const waiting = await findWaitingRfis(db, { packageId });
  return {
    packageId,
    openRfis: Object.fromEntries(OPEN_STATUSES.map((status) => [status, countOf(status)])),
    overdueCount: waiting.length,
    rejectedAwaitingResubmit: await countNotResubmitted(db, packageId),
    approvedThisWeek: await countApprovedSince(db, packageId, startOfWeekIST(clock.now())),
    atRiskCount: await countAtRisk(db, packageId),
  };
}
