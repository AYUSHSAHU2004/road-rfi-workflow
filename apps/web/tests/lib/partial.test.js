import { describePartial, findPartProblem } from '../../src/lib/partial.js';

const WHOLE = { from: 10000, to: 10500 };

describe('describePartial', () => {
  test.each([
    [
      'start',
      { from: 10000, to: 10300 },
      '10+000 to 10+300 will be approved. 10+300 to 10+500 becomes R1 for the contractor.',
    ],
    [
      'middle',
      { from: 10100, to: 10300 },
      '10+100 to 10+300 will be approved. 10+000 to 10+100 becomes R1 and 10+300 to 10+500 becomes R2 for the contractor.',
    ],
    [
      'end',
      { from: 10200, to: 10500 },
      '10+200 to 10+500 will be approved. 10+000 to 10+200 becomes R1 for the contractor.',
    ],
  ])('a part at the %s', (_name, part, text) => {
    expect(describePartial(part, WHOLE, 1)).toBe(text);
  });

  test('numbers the revisions after the last one', () => {
    expect(describePartial({ from: 10100, to: 10300 }, WHOLE, 3)).toMatch(/R3 and .* R4 for/);
  });
});

describe('findPartProblem', () => {
  test.each([
    [{ from: null, to: 10300 }, 'Enter where the approved part starts and ends'],
    [{ from: 10000, to: null }, 'Enter where the approved part starts and ends'],
    [{ from: 10300, to: 10300 }, 'The approved part must end after it starts'],
    [{ from: 10300, to: 10100 }, 'The approved part must end after it starts'],
    [{ from: 9990, to: 10300 }, 'The approved part must lie within 10+000 to 10+500'],
    [{ from: 10100, to: 10510 }, 'The approved part must lie within 10+000 to 10+500'],
    [{ from: 10000, to: 10500 }, 'That is the whole RFI — use Approve instead'],
  ])('%j: %s', (part, problem) => {
    expect(findPartProblem(part, WHOLE)).toBe(problem);
  });

  test.each([
    { from: 10000, to: 10001 },
    { from: 10001, to: 10500 },
    { from: 10100, to: 10200 },
  ])('%j can be approved', (part) => {
    expect(findPartProblem(part, WHOLE)).toBeNull();
  });
});
