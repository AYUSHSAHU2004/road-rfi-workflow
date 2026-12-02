/** Every status an RFI revision can have. */
export const RFI_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  SCHEDULED: 'SCHEDULED',
  INSPECTED: 'INSPECTED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  PARTLY_APPROVED: 'PARTLY_APPROVED',
  /** Variant B: an approval taken back after a failed lab test. Not live, not progress. */
  REVOKED: 'REVOKED',
});

/** Statuses that occupy a range: two live RFIs of the same package + layer never overlap. */
export const LIVE_STATUSES = Object.freeze([
  RFI_STATUS.SUBMITTED,
  RFI_STATUS.SCHEDULED,
  RFI_STATUS.INSPECTED,
  RFI_STATUS.APPROVED,
  RFI_STATUS.PARTLY_APPROVED,
]);

/** Statuses that count as construction progress. */
export const APPROVED_STATUSES = Object.freeze([RFI_STATUS.APPROVED, RFI_STATUS.PARTLY_APPROVED]);

/** How a stretch of one layer shows in the strip view. */
export const STRIP_STATUS = Object.freeze({
  /** Variant B: work on top of a revoked approval. */
  AT_RISK: 'AT_RISK',
  APPROVED: 'APPROVED',
  UNDER_INSPECTION: 'UNDER_INSPECTION',
  /** Variant B: an approval that was taken back. */
  REVOKED: 'REVOKED',
  REJECTED: 'REJECTED',
  NOT_STARTED: 'NOT_STARTED',
});

/** User roles. */
export const ROLES = Object.freeze({
  CONTRACTOR: 'CONTRACTOR',
  ENGINEER: 'ENGINEER',
  PM: 'PM',
  ADMIN: 'ADMIN',
});

/** Road layers ordered bottom to top; `seq` is the build order. */
export const LAYERS = Object.freeze([
  Object.freeze({ code: 'EMB', name: 'Embankment', seq: 1 }),
  Object.freeze({ code: 'SG', name: 'Subgrade', seq: 2 }),
  Object.freeze({ code: 'GSB', name: 'Granular Sub-Base', seq: 3 }),
  Object.freeze({ code: 'WMM', name: 'Wet Mix Macadam', seq: 4 }),
  Object.freeze({ code: 'DBM', name: 'Dense Bituminous Macadam', seq: 5 }),
  Object.freeze({ code: 'BC', name: 'Bituminous Concrete', seq: 6 }),
]);
