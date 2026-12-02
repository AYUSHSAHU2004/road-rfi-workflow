import clsx from 'clsx';
import { describePlanStatus } from '../../lib/planStatus.js';

const TONES = {
  good: {
    chip: 'bg-status-approved/10 text-green-800 ring-status-approved/40',
    dot: 'bg-status-approved',
  },
  late: {
    chip: 'bg-status-inspection/15 text-amber-900 ring-status-inspection/50',
    dot: 'bg-status-inspection',
  },
  veryLate: {
    chip: 'bg-status-rejected/10 text-red-800 ring-status-rejected/40',
    dot: 'bg-status-rejected',
  },
  none: { chip: 'bg-slate-100 text-slate-700 ring-slate-300', dot: 'bg-status-notStarted' },
};

/**
 * Says in words and colour how a layer stands against its plan.
 * @param {{ comparison: { status: string, daysBehind: number | null } }} props
 */
export default function PlanBadge({ comparison }) {
  const { label, tone } = describePlanStatus(comparison);
  const { chip, dot } = TONES[tone];
  return (
    <span
      data-tone={tone}
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        chip,
      )}
    >
      <span aria-hidden="true" className={clsx('h-2 w-2 rounded-full', dot)} />
      {label}
    </span>
  );
}
