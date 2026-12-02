import { STRIP_STATUS } from '@rfi/shared';

/**
 * How each status of the strip looks: the one place to change or add one (for example AT_RISK).
 * `fill` is a colour value, not a class, so that the exported PNG has the same colours. `chip` and
 * `swatch` are Tailwind classes for the side panel and the legend.
 */
export const STRIP_STYLES = {
  [STRIP_STATUS.APPROVED]: {
    label: 'Approved',
    fill: '#16a34a',
    swatch: 'bg-status-approved',
    chip: 'bg-status-approved/10 text-green-800',
  },
  [STRIP_STATUS.UNDER_INSPECTION]: {
    label: 'Under inspection',
    fill: '#f59e0b',
    swatch: 'bg-status-inspection',
    chip: 'bg-status-inspection/15 text-amber-900',
  },
  [STRIP_STATUS.REJECTED]: {
    label: 'Rejected',
    fill: '#dc2626',
    swatch: 'bg-status-rejected',
    chip: 'bg-status-rejected/10 text-red-800',
  },
  [STRIP_STATUS.NOT_STARTED]: {
    label: 'Not started',
    fill: '#e2e8f0',
    swatch: 'bg-slate-200',
    chip: 'bg-slate-100 text-slate-700',
  },
};

/** Look of a status the map does not know yet: grey, with its own name. */
const UNKNOWN = { fill: '#94a3b8', swatch: 'bg-slate-400', chip: 'bg-slate-100 text-slate-700' };

/** Look of a status of the strip. */
export const styleOf = (status) => STRIP_STYLES[status] ?? { ...UNKNOWN, label: status };

/** Statuses in the order of the legend. */
export const STRIP_STATUSES = Object.keys(STRIP_STYLES);
