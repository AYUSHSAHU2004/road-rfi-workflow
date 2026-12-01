import { parsePlanCsv } from '../../src/modules/plans/planCsv.js';
import { findPlanProblems } from '../../src/modules/plans/planRules.js';

const HEADER = 'package,layer,month,planned_km';
const ROW = { line: 2, package: 'PKG-1', layer: 'GSB', month: '2026-09', plannedKm: '1.5' };
const HEADER_ERROR = `the first line must be ${HEADER}`;

describe('parsePlanCsv', () => {
  test.each([
    ['LF', `${HEADER}\nPKG-1,GSB,2026-09,1.5\n`],
    ['CRLF', `${HEADER}\r\nPKG-1,GSB,2026-09,1.5\r\n`],
    ['no line break at the end', `${HEADER}\nPKG-1,GSB,2026-09,1.5`],
    [
      'a byte order mark, as Excel writes it',
      `${String.fromCharCode(0xfeff)}${HEADER}\nPKG-1,GSB,2026-09,1.5`,
    ],
    ['spaces around cells', ` package , layer,month ,planned_km\n PKG-1 ,GSB , 2026-09, 1.5 `],
  ])('reads %s', (_name, text) => {
    expect(parsePlanCsv(text)).toEqual({ rows: [ROW], problems: [] });
  });

  test('skips blank lines and keeps the line numbers of the file', () => {
    const { rows } = parsePlanCsv(
      `\n${HEADER}\n\nPKG-1,GSB,2026-09,1\n   \nPKG-1,SG,2026-09,2\n\n`,
    );
    expect(rows.map(({ line, layer }) => [line, layer])).toEqual([
      [4, 'GSB'],
      [6, 'SG'],
    ]);
  });

  test.each([
    ['', 1],
    ['   \n ', 1],
    ['PKG-1,GSB,2026-09,1.5', 1],
    ['layer,package,month,planned_km', 1],
    ['package,layer,month', 1],
    ['Package,Layer,Month,Planned_km', 1],
    ['package;layer;month;planned_km', 1],
    [`\n\nwrong`, 3],
  ])('refuses the header of %j', (text, line) => {
    expect(parsePlanCsv(text)).toEqual({ rows: [], problems: [{ line, errors: [HEADER_ERROR] }] });
  });

  test('reports rows with too few or too many cells', () => {
    const { rows, problems } = parsePlanCsv(`${HEADER}\na,b,c\nPKG-1,GSB,2026-09,1.5\na,b,c,d,e`);
    expect(rows).toHaveLength(1);
    expect(problems).toEqual([
      { line: 2, errors: ['expected 4 columns, found 3'] },
      { line: 4, errors: ['expected 4 columns, found 5'] },
    ]);
  });

  test('a header without rows is empty', () => {
    expect(parsePlanCsv(HEADER)).toEqual({ rows: [], problems: [] });
  });
});

describe('findPlanProblems', () => {
  const known = { packages: new Map([['PKG-1', 1]]), layers: new Map([['GSB', 3]]) };
  const errorsOf = (fields) => findPlanProblems([{ ...ROW, ...fields }], known)[0]?.errors ?? [];

  test.each(['0', '1', '1.5', '1.234', '0.001', '99999.999'])('accepts %s km', (plannedKm) => {
    expect(errorsOf({ plannedKm })).toEqual([]);
  });

  test.each([
    '',
    '-1',
    '1.2345',
    'abc',
    '1e2',
    '1,5',
    '.5',
    '5.',
    '+1',
    'NaN',
    '100000',
    'Infinity',
  ])('refuses %j km', (plannedKm) => {
    expect(errorsOf({ plannedKm })).toEqual([
      `planned_km '${plannedKm}' is not a number from 0 to 99999.999 with at most 3 decimals`,
    ]);
  });

  test.each(['2026-01', '2026-12', '2099-06'])('accepts month %s', (month) => {
    expect(errorsOf({ month })).toEqual([]);
  });

  test.each(['2026-13', '2026-00', '2026-9', '26-09', '2026-09-01', '1999-01', ''])(
    'refuses month %j',
    (month) => {
      expect(errorsOf({ month })).toEqual([`month '${month}' is not a month like 2026-09`]);
    },
  );

  test('reports every error of a row', () => {
    expect(errorsOf({ package: 'PKG-9', layer: 'XYZ', month: 'x', plannedKm: 'y' })).toHaveLength(
      4,
    );
    expect(errorsOf({ layer: 'XYZ' })).toEqual(["layer 'XYZ' does not exist"]);
    expect(errorsOf({ package: 'pkg-1' })).toEqual(["package 'pkg-1' does not exist"]);
  });

  test('reports duplicates with the line they repeat', () => {
    const rows = [ROW, { ...ROW, line: 3, month: '2026-10' }, { ...ROW, line: 4, plannedKm: '9' }];
    expect(findPlanProblems(rows, known)).toEqual([
      { line: 4, errors: ['same package, layer and month as line 2'] },
    ]);
  });
});
