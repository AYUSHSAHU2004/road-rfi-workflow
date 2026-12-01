import { buildSegments } from '../../src/modules/progress/segments.js';

const BOUNDS = { from: 0, to: 1000 };

/** Builds RFIs with ids 1, 2, ... from [status, from, to]. */
const rfis = (...rows) => rows.map(([status, from, to], i) => ({ id: i + 1, status, from, to }));

/** Builds segments and shows each as "from-to STATUS [ids]". */
const show = (...rows) =>
  buildSegments(BOUNDS, rfis(...rows)).map(
    ({ from, to, status, rfiIds }) => `${from}-${to} ${status} [${rfiIds}]`,
  );

describe('buildSegments', () => {
  test('without RFIs nothing is started', () => {
    expect(show()).toEqual(['0-1000 NOT_STARTED []']);
  });

  test.each([
    ['APPROVED', 'APPROVED'],
    ['PARTLY_APPROVED', 'APPROVED'],
    ['SUBMITTED', 'UNDER_INSPECTION'],
    ['SCHEDULED', 'UNDER_INSPECTION'],
    ['INSPECTED', 'UNDER_INSPECTION'],
    ['REJECTED', 'REJECTED'],
  ])('%s shows as %s', (status, expected) => {
    expect(show([status, 0, 1000])).toEqual([`0-1000 ${expected} [1]`]);
  });

  test('a hole between two approvals is not started', () => {
    expect(show(['APPROVED', 0, 500], ['APPROVED', 700, 1000])).toEqual([
      '0-500 APPROVED [1]',
      '500-700 NOT_STARTED []',
      '700-1000 APPROVED [2]',
    ]);
  });

  test.each([
    ['REJECTED', 'APPROVED', 'APPROVED'],
    ['REJECTED', 'PARTLY_APPROVED', 'APPROVED'],
    ['REJECTED', 'SUBMITTED', 'UNDER_INSPECTION'],
    ['INSPECTED', 'APPROVED', 'APPROVED'],
    ['REJECTED', 'REJECTED', 'REJECTED'],
  ])('%s and %s on the same stretch show as %s, in any order', (first, second, expected) => {
    expect(show([first, 0, 1000], [second, 0, 1000])).toEqual([`0-1000 ${expected} [1,2]`]);
    expect(show([second, 0, 1000], [first, 0, 1000])).toEqual([`0-1000 ${expected} [1,2]`]);
  });

  test('a rejected stretch that was approved only in part stays rejected on the rest', () => {
    expect(show(['REJECTED', 200, 800], ['APPROVED', 200, 500])).toEqual([
      '0-200 NOT_STARTED []',
      '200-500 APPROVED [1,2]',
      '500-800 REJECTED [1]',
      '800-1000 NOT_STARTED []',
    ]);
  });

  test('neighbours with the same status are merged with all their RFIs', () => {
    expect(
      show(['APPROVED', 0, 300], ['PARTLY_APPROVED', 300, 600], ['APPROVED', 600, 1000]),
    ).toEqual(['0-1000 APPROVED [1,2,3]']);
    expect(show(['SUBMITTED', 0, 400], ['INSPECTED', 400, 1000])).toEqual([
      '0-1000 UNDER_INSPECTION [1,2]',
    ]);
  });

  test('an RFI is listed once in a merged segment', () => {
    expect(show(['APPROVED', 0, 1000], ['REJECTED', 300, 600])).toEqual(['0-1000 APPROVED [1,2]']);
  });

  test('the same status with something else between is not merged', () => {
    expect(show(['APPROVED', 0, 100], ['REJECTED', 100, 200], ['APPROVED', 200, 1000])).toEqual([
      '0-100 APPROVED [1]',
      '100-200 REJECTED [2]',
      '200-1000 APPROVED [3]',
    ]);
  });

  test('covers the package without gaps or overlaps, whatever the RFIs', () => {
    const statuses = ['APPROVED', 'REJECTED', 'SUBMITTED', 'PARTLY_APPROVED', 'INSPECTED'];
    const many = Array.from({ length: 60 }, (_, i) => {
      const from = (i * 137) % 900;
      return [statuses[i % statuses.length], from, from + 1 + ((i * 53) % 100)];
    });
    const segments = buildSegments(BOUNDS, rfis(...many));

    expect(segments[0].from).toBe(0);
    expect(segments.at(-1).to).toBe(1000);
    segments.slice(1).forEach((segment, i) => {
      expect(segment.from).toBe(segments[i].to);
      expect(segment.status).not.toBe(segments[i].status);
    });
  });

  test('does not change its input', () => {
    const input = rfis(['APPROVED', 0, 500]).map(Object.freeze);
    expect(() => buildSegments(Object.freeze(BOUNDS), Object.freeze(input))).not.toThrow();
  });
});
