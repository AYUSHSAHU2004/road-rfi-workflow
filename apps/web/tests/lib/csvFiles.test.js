import { readFocus, focusParam, zoomTo } from '../../src/components/strip/stripFocus.js';
import { ZOOM_LEVELS } from '../../src/components/strip/stripScale.js';
import { toCsv } from '../../src/lib/csv.js';
import { parsePlanCsv, planTemplate } from '../../src/lib/planCsv.js';

describe('toCsv', () => {
  test('writes a header and quotes cells that need it', () => {
    const columns = [
      { header: 'name', value: (row) => row.name },
      { header: 'note', value: (row) => row.note },
    ];
    const rows = [
      { name: 'GSB', note: 'plain' },
      { name: 'a,b', note: 'say "hi"' },
      { name: null, note: 'two\nlines' },
    ];
    expect(toCsv(columns, rows)).toBe(
      'name,note\r\nGSB,plain\r\n"a,b","say ""hi"""\r\n,"two\nlines"\r\n',
    );
  });
});

describe('parsePlanCsv', () => {
  test('counts lines like the API: blank ones are skipped but keep their number', () => {
    const text =
      '﻿package,layer,month,planned_km\r\nPKG-1,GSB,2026-07,1.5\r\n\r\n PKG-1 , WMM ,2026-07, 2 \r\n';
    expect(parsePlanCsv(text)).toEqual({
      rows: [
        { line: 2, package: 'PKG-1', layer: 'GSB', month: '2026-07', plannedKm: '1.5' },
        { line: 4, package: 'PKG-1', layer: 'WMM', month: '2026-07', plannedKm: '2' },
      ],
      problems: [],
    });
  });

  test('a row with the wrong number of cells is a problem of its line', () => {
    const { rows, problems } = parsePlanCsv('package,layer,month,planned_km\nPKG-1,GSB,2026-07\n');
    expect(rows).toHaveLength(1);
    expect(problems).toEqual([{ line: 2, errors: ['expected 4 columns, found 3'] }]);
  });

  test('a wrong header is a problem of the first line', () => {
    expect(parsePlanCsv('pkg,layer\nPKG-1,GSB\n')).toEqual({
      rows: [],
      problems: [{ line: 1, errors: ['the first line must be package,layer,month,planned_km'] }],
    });
    expect(parsePlanCsv('').problems[0].line).toBe(1);
  });

  test('the template reads back as one row per layer', () => {
    const { rows, problems } = parsePlanCsv(planTemplate('PKG-1', ['EMB', 'SG'], '2026-08'));
    expect(problems).toEqual([]);
    expect(rows.map((row) => `${row.package} ${row.layer} ${row.month} ${row.plannedKm}`)).toEqual([
      'PKG-1 EMB 2026-08 1.000',
      'PKG-1 SG 2026-08 1.000',
    ]);
  });
});

describe('strip focus', () => {
  const BOUNDS = { from: 0, to: 20000 };

  test('reads and writes the stretch of the address', () => {
    expect(readFocus('GSB:0+000-3+000')).toEqual({ layer: 'GSB', from: 0, to: 3000 });
    expect(focusParam({ layer: 'SG', from: 5000, to: 6000 })).toBe('SG:5+000-6+000');
    ['GSB:3+000-0+000', 'GSB:0+00-1+000', 'gsb:0+000-1+000', 'GSB', '', null].forEach((text) =>
      expect(readFocus(text)).toBeNull(),
    );
  });

  test.each([
    [{ from: 10500, to: 10700 }, '1km', 10100],
    [{ from: 5000, to: 6000 }, '1km', 5000],
    [{ from: 0, to: 3000 }, '5km', 0],
    [{ from: 19000, to: 19500 }, '1km', 18750],
    [{ from: 2000, to: 12000 }, 'package', 0],
    [{ from: 19800, to: 20000 }, '1km', 19000],
  ])('%j zooms to %s with the window from %i', (focus, key, start) => {
    const { zoom, start: from } = zoomTo(focus, BOUNDS);
    expect(zoom).toBe(ZOOM_LEVELS.find((level) => level.key === key));
    expect(from).toBe(start);
  });
});
