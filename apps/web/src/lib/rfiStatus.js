import { RFI_STATUS } from '@rfi/shared';

/** Names of the RFI statuses for people, in the order of the workflow. */
export const STATUS_LABELS = {
  [RFI_STATUS.DRAFT]: 'Draft',
  [RFI_STATUS.SUBMITTED]: 'Submitted',
  [RFI_STATUS.SCHEDULED]: 'Scheduled',
  [RFI_STATUS.INSPECTED]: 'Inspected',
  [RFI_STATUS.APPROVED]: 'Approved',
  [RFI_STATUS.PARTLY_APPROVED]: 'Partly approved',
  [RFI_STATUS.REJECTED]: 'Rejected',
  [RFI_STATUS.REVOKED]: 'Revoked',
};

const OPEN_STATUSES = [RFI_STATUS.SUBMITTED, RFI_STATUS.SCHEDULED, RFI_STATUS.INSPECTED];

/** True between the submit and the decision. */
export const isOpen = (status) => OPEN_STATUSES.includes(status);
