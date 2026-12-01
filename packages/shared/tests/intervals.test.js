import {
  clip,
  contains,
  gaps,
  intersects,
  merge,
  normalize,
  splitAt,
  subtract,
  totalLength,
} from '../src/index.js';

/** Builds a range. */
const r = (from, to) => ({ from, to });

/** Builds ranges from [from, to] pairs. */
const rs = (...pairs) => pairs.map(([from, to]) => r(from, to));

describe('normalize', () => {
  test.each([
    ['nothing', [], []],
    ['valid ranges in their order', rs([500, 700], [0, 100]), rs([500, 700], [0, 100])],
    ['empty and reversed ranges', rs([5, 5], [9, 3], [0, 1]), rs([0, 1])],
  ])('%s', (_name, input, expected) => {
    expect(normalize(input)).toEqual(expected);
  });

  test('returns copies with only from and to', () => {
    const input = [{ from: 0, to: 500, id: 7 }];
    const [copy] = normalize(input);
    expect(copy).toStrictEqual(r(0, 500));
    expect(copy).not.toBe(input[0]);
  });
});

describe('merge', () => {
  test.each([
    ['empty', [], []],
    ['single', rs([0, 500]), rs([0, 500])],
    ['overlapping', rs([0, 500], [300, 800]), rs([0, 800])],
    ['touching', rs([0, 500], [500, 700]), rs([0, 700])],
    ['one metre apart', rs([0, 500], [501, 700]), rs([0, 500], [501, 700])],
    ['nested', rs([0, 1000], [200, 300]), rs([0, 1000])],
    ['nested, then overlapping the outer', rs([0, 1000], [200, 300], [900, 1200]), rs([0, 1200])],
    ['same start', rs([0, 300], [0, 900]), rs([0, 900])],
    ['unsorted', rs([900, 1000], [0, 100], [100, 200]), rs([0, 200], [900, 1000])],
    [
      'numeric order, not text order',
      rs([10000, 11000], [9000, 9500]),
      rs([9000, 9500], [10000, 11000]),
    ],
    ['duplicates', rs([0, 500], [0, 500]), rs([0, 500])],
    ['invalid ranges dropped', rs([0, 500], [600, 600], [900, 700]), rs([0, 500])],
    ['an empty range does not bridge', rs([0, 5], [5, 5], [6, 9]), rs([0, 5], [6, 9])],
  ])('%s', (_name, input, expected) => {
    expect(merge(input)).toEqual(expected);
  });

  test('does not change its input', () => {
    const input = rs([500, 900], [0, 600]);
    const before = structuredClone(input);
    merge(input);
    expect(input).toEqual(before);
  });
});

describe('clip', () => {
  test.each([
    ['inside', r(200, 300), r(0, 1000), r(200, 300)],
    ['larger on both sides', r(0, 1000), r(200, 300), r(200, 300)],
    ['over the left edge', r(0, 500), r(300, 800), r(300, 500)],
    ['over the right edge', r(500, 900), r(300, 800), r(500, 800)],
    ['equal', r(0, 500), r(0, 500), r(0, 500)],
    ['touching', r(0, 500), r(500, 800), null],
    ['apart', r(0, 100), r(500, 800), null],
    ['empty range', r(400, 400), r(0, 800), null],
  ])('%s', (_name, range, bounds, expected) => {
    expect(clip(range, bounds)).toEqual(expected);
  });
});

describe('gaps', () => {
  const target = r(10000, 11000);

  test.each([
    ['panel case', rs([10000, 10500], [10700, 11000]), rs([10500, 10700])],
    ['fully covered', rs([10000, 11000]), []],
    ['fully covered by touching parts', rs([10500, 11000], [10000, 10500]), []],
    ['fully covered from outside', rs([9000, 12000]), []],
    ['nothing covered', [], [target]],
    ['covered only elsewhere', rs([0, 5000], [12000, 13000]), [target]],
    ['covered parts that only touch the target', rs([9000, 10000], [11000, 12000]), [target]],
    ['holes at the start and end', rs([10200, 10800]), rs([10000, 10200], [10800, 11000])],
    ['covered beyond the target', rs([9500, 10300], [10600, 11500]), rs([10300, 10600])],
    [
      'multiple holes in order, unsorted input',
      rs([10800, 10900], [10100, 10300], [10500, 10600]),
      rs([10000, 10100], [10300, 10500], [10600, 10800], [10900, 11000]),
    ],
    ['one-metre hole', rs([10000, 10500], [10501, 11000]), rs([10500, 10501])],
  ])('%s', (_name, covered, expected) => {
    expect(gaps(covered, target)).toEqual(expected);
  });

  test('an empty target has no gaps', () => {
    expect(gaps([], r(500, 500))).toEqual([]);
  });

  test('does not change its input', () => {
    const covered = rs([10700, 11500], [9000, 10500]);
    const before = structuredClone(covered);
    gaps(covered, target);
    expect(covered).toEqual(before);
  });
});

describe('subtract', () => {
  test.each([
    ['middle cut', rs([0, 900]), rs([300, 500]), rs([0, 300], [500, 900])],
    ['cut at the start', rs([0, 900]), rs([0, 300]), rs([300, 900])],
    ['cut at the end', rs([0, 900]), rs([300, 900]), rs([0, 300])],
    ['full cut', rs([0, 900]), rs([0, 900]), []],
    ['larger cut', rs([100, 900]), rs([0, 2000]), []],
    ['no overlap', rs([0, 500]), rs([700, 900]), rs([0, 500])],
    ['touching on both sides', rs([500, 700]), rs([0, 500], [700, 900]), rs([500, 700])],
    ['nothing removed', rs([0, 500]), [], rs([0, 500])],
    ['nothing to cut', [], rs([0, 500]), []],
    [
      'several cuts',
      rs([0, 1000]),
      rs([600, 700], [100, 200]),
      rs([0, 100], [200, 600], [700, 1000]),
    ],
    ['one cut over two ranges', rs([0, 300], [500, 900]), rs([200, 600]), rs([0, 200], [600, 900])],
    [
      'cuts before, over and between several ranges',
      rs([100, 200], [300, 400], [500, 600]),
      rs([0, 50], [150, 350], [380, 520], [700, 800]),
      rs([100, 150], [350, 380], [520, 600]),
    ],
    [
      'both lists merged first',
      rs([0, 500], [400, 900]),
      rs([300, 450], [450, 600]),
      rs([0, 300], [600, 900]),
    ],
  ])('%s', (_name, ranges, removed, expected) => {
    expect(subtract(ranges, removed)).toEqual(expected);
  });
});

describe('totalLength', () => {
  test.each([
    ['empty', [], 0],
    ['overlapping', rs([0, 500], [300, 800]), 800],
    ['touching', rs([0, 500], [500, 700]), 700],
    ['apart', rs([0, 500], [600, 700]), 600],
    ['duplicates', rs([0, 500], [0, 500]), 500],
    ['invalid ranges', rs([500, 0], [5, 5]), 0],
  ])('%s', (_name, ranges, expected) => {
    expect(totalLength(ranges)).toBe(expected);
  });
});

describe('intersects', () => {
  test.each([
    ['overlapping', r(0, 500), r(499, 800), true],
    ['nested', r(0, 500), r(100, 200), true],
    ['equal', r(0, 500), r(0, 500), true],
    ['touching', r(0, 500), r(500, 800), false],
    ['apart', r(0, 500), r(600, 800), false],
    ['empty range inside', r(0, 500), r(100, 100), false],
  ])('%s', (_name, a, b, expected) => {
    expect(intersects(a, b)).toBe(expected);
    expect(intersects(b, a)).toBe(expected);
  });
});

describe('contains', () => {
  test.each([
    ['inside', r(0, 500), r(100, 200), true],
    ['equal', r(0, 500), r(0, 500), true],
    ['sharing one edge', r(0, 500), r(400, 500), true],
    ['over the right edge', r(0, 500), r(400, 501), false],
    ['over the left edge', r(100, 500), r(99, 200), false],
    ['inner larger', r(100, 200), r(0, 500), false],
    ['touching', r(0, 500), r(500, 600), false],
    ['empty inner', r(0, 500), r(100, 100), false],
  ])('%s', (_name, outer, inner, expected) => {
    expect(contains(outer, inner)).toBe(expected);
  });
});

describe('splitAt', () => {
  test.each([
    ['no points', [], rs([0, 900])],
    ['one point', [300], rs([0, 300], [300, 900])],
    ['unsorted points', [600, 300], rs([0, 300], [300, 600], [600, 900])],
    ['duplicate points', [300, 300], rs([0, 300], [300, 900])],
    ['points on the edges', [0, 900], rs([0, 900])],
    ['points outside', [-100, 1000], rs([0, 900])],
  ])('%s', (_name, points, expected) => {
    expect(splitAt(r(0, 900), points)).toEqual(expected);
  });

  test('an empty range has no pieces', () => {
    expect(splitAt(r(500, 500), [500])).toEqual([]);
  });

  test('does not change the points', () => {
    const points = [600, 300];
    splitAt(r(0, 900), points);
    expect(points).toEqual([600, 300]);
  });
});
