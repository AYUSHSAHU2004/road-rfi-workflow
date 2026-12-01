import {
  ChainageError,
  formatChainage,
  formatRange,
  isValidChainage,
  parseChainage,
} from '../src/index.js';

const VALID = [
  ['0+000', 0],
  ['0+001', 1],
  ['12+030', 12030],
  ['20+000', 20000],
  ['999+999', 999999],
  ['  12+030  ', 12030],
];

const INVALID = [
  '12+1000',
  '12+30',
  '-1+000',
  '12300',
  '',
  '   ',
  null,
  undefined,
  'abc',
  '12+3a0',
  '1000+000',
  '+500',
  '12+',
  '12 + 030',
  '12+-30',
  '12+030+000',
  '12.5+000',
  12030,
  ['12+030'],
];

describe('parseChainage', () => {
  test.each(VALID)('%j -> %i', (text, metres) => {
    expect(parseChainage(text)).toBe(metres);
  });

  test.each(INVALID.map((text) => [text]))('rejects %j', (text) => {
    expect(() => parseChainage(text)).toThrow(ChainageError);
    expect(() => parseChainage(text)).toThrow(
      expect.objectContaining({ name: 'ChainageError', code: 'INVALID_CHAINAGE' }),
    );
  });

  test('explains what is wrong and how to fix it', () => {
    expect(() => parseChainage('12+30')).toThrow(
      'Invalid chainage "12+30": use km+m with exactly 3 metre digits, like 12+030',
    );
    expect(() => parseChainage(null)).toThrow('Invalid chainage ""');
  });
});

describe('formatChainage', () => {
  test.each([
    [0, '0+000'],
    [1, '0+001'],
    [999, '0+999'],
    [1000, '1+000'],
    [12030, '12+030'],
    [20000, '20+000'],
  ])('%i -> %s', (metres, text) => {
    expect(formatChainage(metres)).toBe(text);
  });

  test.each([[0], [1], [999], [1000], [12030], [20000]])('round trip of %i', (metres) => {
    expect(parseChainage(formatChainage(metres))).toBe(metres);
  });

  test.each([[-1], [1.5], [NaN], [Infinity], ['12030'], [null], [undefined]])(
    'rejects %p',
    (metres) => {
      expect(() => formatChainage(metres)).toThrow(RangeError);
    },
  );
});

describe('formatRange', () => {
  test.each([
    [{ from: 10500, to: 10700 }, '10+500 to 10+700'],
    [{ from: 0, to: 20000 }, '0+000 to 20+000'],
  ])('%j -> %s', (range, text) => {
    expect(formatRange(range)).toBe(text);
  });
});

describe('isValidChainage', () => {
  test.each(VALID)('accepts %j', (text) => {
    expect(isValidChainage(text)).toBe(true);
  });

  test.each(INVALID.map((text) => [text]))('refuses %j', (text) => {
    expect(isValidChainage(text)).toBe(false);
  });
});
