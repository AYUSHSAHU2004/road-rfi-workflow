import {
  APPROVED_STATUSES,
  LAYERS,
  LIVE_STATUSES,
  RFI_STATUS,
  ROLES,
  STRIP_STATUS,
} from '../src/index.js';

test('exports the domain constants', () => {
  expect(Object.keys(RFI_STATUS)).toHaveLength(8);
  expect(LIVE_STATUSES).not.toContain('REVOKED');
  expect(LIVE_STATUSES).toHaveLength(5);
  expect(Object.values(STRIP_STATUS)).toEqual([
    'AT_RISK',
    'APPROVED',
    'UNDER_INSPECTION',
    'REVOKED',
    'REJECTED',
    'NOT_STARTED',
  ]);
  expect(APPROVED_STATUSES).toEqual(['APPROVED', 'PARTLY_APPROVED']);
  expect(Object.values(ROLES)).toEqual(['CONTRACTOR', 'ENGINEER', 'PM', 'ADMIN']);
  expect(LAYERS.map((layer) => layer.code)).toEqual(['EMB', 'SG', 'GSB', 'WMM', 'DBM', 'BC']);
  expect(LAYERS.map((layer) => layer.seq)).toEqual([1, 2, 3, 4, 5, 6]);
});
