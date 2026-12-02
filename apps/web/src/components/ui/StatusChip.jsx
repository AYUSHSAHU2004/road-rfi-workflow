import { RFI_STATUS } from '@rfi/shared';
import clsx from 'clsx';
import { STATUS_LABELS } from '../../lib/rfiStatus.js';

const { DRAFT, SUBMITTED, SCHEDULED, INSPECTED, APPROVED, REJECTED, PARTLY_APPROVED, REVOKED } =
  RFI_STATUS;

const DRAFT_STYLE = { chip: 'bg-status-draft/10', dot: 'bg-status-draft' };
const INSPECTION_STYLE = { chip: 'bg-status-inspection/15', dot: 'bg-status-inspection' };
const APPROVED_STYLE = { chip: 'bg-status-approved/10', dot: 'bg-status-approved' };
const REJECTED_STYLE = { chip: 'bg-status-rejected/10', dot: 'bg-status-rejected' };
/** Variant B: red like a rejection, with a border so the two are told apart. */
const REVOKED_STYLE = {
  chip: 'bg-status-rejected/10 ring-1 ring-inset ring-status-rejected',
  dot: 'bg-status-rejected',
};

const STYLES = {
  [DRAFT]: DRAFT_STYLE,
  [SUBMITTED]: INSPECTION_STYLE,
  [SCHEDULED]: INSPECTION_STYLE,
  [INSPECTED]: INSPECTION_STYLE,
  [APPROVED]: APPROVED_STYLE,
  [PARTLY_APPROVED]: APPROVED_STYLE,
  [REJECTED]: REJECTED_STYLE,
  [REVOKED]: REVOKED_STYLE,
};

/**
 * Colour and label of an RFI status.
 * @param {{ status: string }} props
 */
export default function StatusChip({ status }) {
  const { chip, dot } = STYLES[status];
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium text-slate-800',
        chip,
      )}
    >
      <span aria-hidden="true" className={clsx('h-2 w-2 rounded-full', dot)} />
      {STATUS_LABELS[status]}
    </span>
  );
}
