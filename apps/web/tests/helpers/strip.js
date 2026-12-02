import { formatChainage } from '../../src/lib/chainage.js';
import { LAYERS } from './rfis.js';

const segment = (from, to, status, rfiIds = []) => ({
  from,
  to,
  fromLabel: formatChainage(from),
  toLabel: formatChainage(to),
  status,
  rfiIds,
});

/** Segments by layer code, like the panel package: GSB has a gap at 10+500 to 10+700. */
const SEGMENTS = {
  EMB: [segment(0, 20000, 'APPROVED', [1, 2])],
  SG: [segment(0, 12000, 'APPROVED', [3]), segment(12000, 20000, 'NOT_STARTED')],
  GSB: [
    segment(0, 10000, 'NOT_STARTED'),
    segment(10000, 10500, 'APPROVED', [42]),
    segment(10500, 10700, 'NOT_STARTED'),
    segment(10700, 11000, 'APPROVED', [43]),
    segment(11000, 20000, 'NOT_STARTED'),
  ],
  WMM: [
    segment(0, 10000, 'NOT_STARTED'),
    segment(10000, 10300, 'APPROVED', [83]),
    segment(10300, 10500, 'REJECTED', [84]),
    segment(10500, 20000, 'NOT_STARTED'),
  ],
  DBM: [segment(0, 20000, 'NOT_STARTED')],
  BC: [segment(0, 5000, 'UNDER_INSPECTION', [90]), segment(5000, 20000, 'NOT_STARTED')],
};

/** Strip layers in build order, as GET /packages/:id/strip gives them. */
export const STRIP_LAYERS = LAYERS.map(({ code, name, seq }) => ({
  layer: { code, name, seq },
  segments: SEGMENTS[code],
}));

/** Packages with their bounds, as GET /packages gives them. */
export const STRIP_PACKAGES = [
  {
    id: 1,
    code: 'PKG-1',
    name: 'Section A',
    startCh: 0,
    endCh: 20000,
    startChLabel: '0+000',
    endChLabel: '20+000',
  },
];
