import { STRIP_STATUS } from '@rfi/shared';

/**
 * How each status of the strip looks: the one place to change or add one (for example AT_RISK).
 * `fill` is a colour value (or the hatch pattern of StripSvg), not a class, so that the exported PNG
 * has the same colours; `stroke` and `dash` replace the white separator. `chip` and `swatch` are
 * Tailwind classes for the side panel and the legend.
 */
export const STRIP_STYLES = {
  [STRIP_STATUS.APPROVED]: {
    label: 'Approved',
    fill: '#16a34a',
    swatch: 'bg-status-approved',
    chip: 'bg-status-approved/10 text-green-800',
  },
  // Variant B: work on top of a revoked approval, hatched.
  [STRIP_STATUS.AT_RISK]: {
    label: 'At risk',
    fill: 'url(#strip-at-risk)',
    swatch: 'bg-[repeating-linear-gradient(45deg,#dc2626_0_3px,#fde68a_3px_6px)]',
    chip: 'bg-amber-100 text-red-800 ring-1 ring-inset ring-red-300',
  },
  [STRIP_STATUS.UNDER_INSPECTION]: {
    label: 'Under inspection',
    fill: '#f59e0b',
    swatch: 'bg-status-inspection',
    chip: 'bg-status-inspection/15 text-amber-900',
  },
  // Variant B: an approval taken back; dark red with a dashed border.
  [STRIP_STATUS.REVOKED]: {
    label: 'Revoked',
    fill: '#991b1b',
    stroke: '#fecaca',
    dash: '4 2',
    swatch: 'bg-red-800 ring-1 ring-red-200',
    chip: 'bg-red-100 text-red-900 ring-1 ring-inset ring-red-700',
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
