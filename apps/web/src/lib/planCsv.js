import { toCsv } from './csv.js';

/** Header of a plan file, the same as the API wants. */
export const PLAN_HEADER = ['package', 'layer', 'month', 'planned_km'];

/**
 * Reads a plan file for the preview, the way the API counts its lines: blank lines are left out,
 * line numbers are those of the file. Trimming the cells also removes the byte order mark that
 * Excel puts in front. The API checks the values.
 * @param {string} text
 * @returns {{
 *   rows: Array<{ line: number, package: string, layer: string, month: string, plannedKm: string }>,
 *   problems: Array<{ line: number, errors: string[] }>,
 * }}
 */
export function parsePlanCsv(text) {
  const lines = text
    .split(/\r\n|\n|\r/)
    .map((line, i) => ({ cells: line.split(',').map((cell) => cell.trim()), line: i + 1 }))
    .filter(({ cells }) => cells.join('') !== '');
  const [header, ...body] = lines;
  if (!header || header.cells.join() !== PLAN_HEADER.join()) {
    return {
      rows: [],
      problems: [{ line: header?.line ?? 1, errors: [`the first line must be ${PLAN_HEADER}`] }],
    };
  }
  const rows = body.map(({ cells, line }) => {
    const [pkg = '', layer = '', month = '', plannedKm = ''] = cells;
    return { line, package: pkg, layer, month, plannedKm };
  });
  const problems = body
    .filter(({ cells }) => cells.length !== PLAN_HEADER.length)
    .map(({ line, cells }) => ({
      line,
      errors: [`expected ${PLAN_HEADER.length} columns, found ${cells.length}`],
    }));
  return { rows, problems };
}

/**
 * A template to fill in: the header and one row per layer for a month.
 * @param {string} packageCode
 * @param {string[]} layerCodes
 * @param {string} month "YYYY-MM"
 */
export function planTemplate(packageCode, layerCodes, month) {
  const columns = [
    { header: 'package', value: () => packageCode },
    { header: 'layer', value: (code) => code },
    { header: 'month', value: () => month },
    { header: 'planned_km', value: () => '1.000' },
  ];
  return toCsv(columns, layerCodes);
}
