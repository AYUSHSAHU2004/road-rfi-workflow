import { RFI_STATUS } from '@rfi/shared';
import clsx from 'clsx';

const { DRAFT, SUBMITTED, SCHEDULED, INSPECTED, APPROVED, REJECTED, PARTLY_APPROVED } = RFI_STATUS;

const DRAFT_STYLE = { chip: 'bg-status-draft/10', dot: 'bg-status-draft' };
const INSPECTION_STYLE = { chip: 'bg-status-inspection/15', dot: 'bg-status-inspection' };
const APPROVED_STYLE = { chip: 'bg-status-approved/10', dot: 'bg-status-approved' };
const REJECTED_STYLE = { chip: 'bg-status-rejected/10', dot: 'bg-status-rejected' };

const STATUSES = {
  [DRAFT]: { label: 'Draft', ...DRAFT_STYLE },
  [SUBMITTED]: { label: 'Submitted', ...INSPECTION_STYLE },
  [SCHEDULED]: { label: 'Scheduled', ...INSPECTION_STYLE },
  [INSPECTED]: { label: 'Inspected', ...INSPECTION_STYLE },
  [APPROVED]: { label: 'Approved', ...APPROVED_STYLE },
  [PARTLY_APPROVED]: { label: 'Partly approved', ...APPROVED_STYLE },
  [REJECTED]: { label: 'Rejected', ...REJECTED_STYLE },
};

/**
 * Colour and label of an RFI status.
 * @param {{ status: string }} props
 */
export default function StatusChip({ status }) {
  const { label, chip, dot } = STATUSES[status];
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium text-slate-800',
        chip,
      )}
    >
      <span aria-hidden="true" className={clsx('h-2 w-2 rounded-full', dot)} />
      {label}
    </span>
  );
}
