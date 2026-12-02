import {
  allowedActions,
  canTransition,
  isApprovedLike,
  isLive,
  RFI_STATUS,
  ROLES,
  TRANSITIONS,
} from '../src/index.js';

const STATUSES = Object.values(RFI_STATUS);
const ALL_ROLES = Object.values(ROLES);

// Written out by hand, so a wrong change to TRANSITIONS fails the tests.
const ALLOWED = [
  ['DRAFT', 'SUBMITTED', 'CONTRACTOR', 'submit'],
  ['SUBMITTED', 'SCHEDULED', 'ENGINEER', 'schedule'],
  ['SCHEDULED', 'INSPECTED', 'ENGINEER', 'inspect'],
  ['INSPECTED', 'APPROVED', 'ENGINEER', 'approve'],
  ['INSPECTED', 'REJECTED', 'ENGINEER', 'reject'],
  ['INSPECTED', 'PARTLY_APPROVED', 'ENGINEER', 'partialApprove'],
  // Variant B
  ['APPROVED', 'REVOKED', 'ENGINEER', 'revoke'],
  ['PARTLY_APPROVED', 'REVOKED', 'ENGINEER', 'revoke'],
];

/** Returns "OK" or the refusal code the table above demands. */
function expectedOutcome(from, to, role) {
  const edge = ALLOWED.find(([edgeFrom, edgeTo]) => edgeFrom === from && edgeTo === to);
  if (!edge) return 'INVALID_TRANSITION';
  return edge[2] === role ? 'OK' : 'FORBIDDEN_ROLE';
}

/** Returns "OK" or the refusal code of canTransition. */
function outcome(from, to, role) {
  const result = canTransition(from, to, role);
  return result.ok ? 'OK' : result.code;
}

const COMBINATIONS = STATUSES.flatMap((from) =>
  STATUSES.flatMap((to) =>
    ALL_ROLES.map((role) => [from, to, role, expectedOutcome(from, to, role)]),
  ),
);

describe('canTransition', () => {
  test.each(ALLOWED)('%s -> %s by %s (%s) is allowed', (from, to, role) => {
    expect(canTransition(from, to, role)).toEqual({ ok: true });
  });

  test.each(COMBINATIONS)('%s -> %s by %s: %s', (from, to, role, expected) => {
    expect(outcome(from, to, role)).toBe(expected);
  });

  test('covers all 256 combinations, of which exactly 8 pass', () => {
    expect(COMBINATIONS).toHaveLength(256);
    expect(COMBINATIONS.filter((combo) => outcome(...combo) === 'OK')).toHaveLength(8);
  });

  test.each([
    ['NOPE', 'SUBMITTED', 'NOPE'],
    ['DRAFT', 'NOPE', 'NOPE'],
    ['draft', 'SUBMITTED', 'draft'],
    ['', 'SUBMITTED', ''],
    [null, 'SUBMITTED', 'null'],
    ['toString', 'SUBMITTED', 'toString'],
    ['DRAFT', '__proto__', '__proto__'],
  ])('%j -> %j is an unknown status', (from, to, shown) => {
    expect(canTransition(from, to, 'CONTRACTOR')).toEqual({
      ok: false,
      code: 'UNKNOWN_STATUS',
      reason: `Unknown RFI status "${shown}".`,
    });
  });

  test.each([
    [undefined, 'SUBMITTED'],
    ['DRAFT', undefined],
  ])('%j -> %j is an unknown status', (from, to) => {
    expect(outcome(from, to, 'CONTRACTOR')).toBe('UNKNOWN_STATUS');
  });

  test.each([['SUPERUSER'], [undefined], [null]])('role %j is forbidden', (role) => {
    expect(outcome('DRAFT', 'SUBMITTED', role)).toBe('FORBIDDEN_ROLE');
  });
});

describe('reasons', () => {
  test.each([
    [
      'SUBMITTED',
      'APPROVED',
      'Cannot move an RFI from SUBMITTED to APPROVED. Allowed next: SCHEDULED.',
    ],
    [
      'INSPECTED',
      'DRAFT',
      'Cannot move an RFI from INSPECTED to DRAFT. Allowed next: APPROVED, REJECTED, PARTLY_APPROVED.',
    ],
    ['REJECTED', 'SUBMITTED', 'Cannot move an RFI from REJECTED to SUBMITTED. REJECTED is final.'],
  ])('%s -> %s', (from, to, reason) => {
    expect(canTransition(from, to, 'ENGINEER').reason).toBe(reason);
  });

  test.each([
    ['DRAFT', 'SUBMITTED', 'Only a CONTRACTOR can submit an RFI.'],
    ['SUBMITTED', 'SCHEDULED', 'Only an ENGINEER can schedule an RFI.'],
    ['SCHEDULED', 'INSPECTED', 'Only an ENGINEER can inspect an RFI.'],
    ['INSPECTED', 'APPROVED', 'Only an ENGINEER can approve an RFI.'],
    ['INSPECTED', 'REJECTED', 'Only an ENGINEER can reject an RFI.'],
    ['INSPECTED', 'PARTLY_APPROVED', 'Only an ENGINEER can partly approve an RFI.'],
  ])('%s -> %s by the wrong role', (from, to, reason) => {
    expect(canTransition(from, to, 'PM').reason).toBe(reason);
  });
});

describe('allowedActions', () => {
  const EXPECTED = {
    'DRAFT CONTRACTOR': ['submit'],
    'SUBMITTED ENGINEER': ['schedule'],
    'SCHEDULED ENGINEER': ['inspect'],
    'INSPECTED ENGINEER': ['approve', 'reject', 'partialApprove'],
    'APPROVED ENGINEER': ['revoke'],
    'PARTLY_APPROVED ENGINEER': ['revoke'],
  };
  const PAIRS = STATUSES.flatMap((status) => ALL_ROLES.map((role) => [status, role]));

  test.each(PAIRS)('%s + %s', (status, role) => {
    expect(allowedActions(status, role)).toEqual(EXPECTED[`${status} ${role}`] ?? []);
  });

  test.each([['NOPE'], ['toString'], [undefined]])('unknown status %j has none', (status) => {
    expect(allowedActions(status, 'ENGINEER')).toEqual([]);
  });
});

describe('isLive and isApprovedLike', () => {
  test.each([
    ['DRAFT', false, false],
    ['SUBMITTED', true, false],
    ['SCHEDULED', true, false],
    ['INSPECTED', true, false],
    ['APPROVED', true, true],
    ['REJECTED', false, false],
    ['PARTLY_APPROVED', true, true],
    ['REVOKED', false, false],
    ['NOPE', false, false],
  ])('%s: live %s, approved %s', (status, live, approved) => {
    expect(isLive(status)).toBe(live);
    expect(isApprovedLike(status)).toBe(approved);
  });
});

describe('TRANSITIONS', () => {
  test('has an entry for every status', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual([...STATUSES].sort());
  });

  test.each([
    ['the map', () => (TRANSITIONS.REJECTED = [{ to: 'APPROVED' }])],
    ['a list', () => TRANSITIONS.APPROVED.push({ to: 'DRAFT' })],
    ['an entry', () => (TRANSITIONS.DRAFT[0].role = 'PM')],
  ])('%s is frozen', (_name, change) => {
    expect(change).toThrow(TypeError);
  });
});
