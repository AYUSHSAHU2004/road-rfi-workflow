/**
 * Reads the plan CSV. Cells are split at commas and trimmed; quotes have no meaning, because no
 * value can contain a comma.
 */
const HEADER = ['package', 'layer', 'month', 'planned_km'];

/** trim() also removes the byte order mark that Excel writes first. */
const toCells = (line) => line.split(',').map((cell) => cell.trim());

/**
 * @typedef {object} PlanRow
 * @property {number} line where the row stands in the file
 * @property {string} package
 * @property {string} layer
 * @property {string} month
 * @property {string} plannedKm
 */

/** Turns one line into a row, or an error when it does not have one cell per column. */
function toRow({ text, line }) {
  const cells = toCells(text);
  if (cells.length !== HEADER.length) {
    return { line, errors: [`expected ${HEADER.length} columns, found ${cells.length}`] };
  }
  const [pkg, layer, month, plannedKm] = cells;
  return { line, package: pkg, layer, month, plannedKm };
}

/**
 * Parses the text of a plan CSV. Blank lines are skipped, line numbers are those of the file.
 * @param {string} text
 * @returns {{ rows: PlanRow[], problems: Array<{ line: number, errors: string[] }> }}
 */
export function parsePlanCsv(text) {
  const lines = text
    .split(/\r\n|\n|\r/)
    .map((line, i) => ({ text: line, line: i + 1 }))
    .filter((line) => line.text.trim() !== '');

  const [header, ...body] = lines;
  if (!header || toCells(header.text).join() !== HEADER.join()) {
    const errors = [`the first line must be ${HEADER.join()}`];
    return { rows: [], problems: [{ line: header?.line ?? 1, errors }] };
  }
  const parsed = body.map(toRow);
  return {
    rows: parsed.filter((row) => !row.errors),
    problems: parsed.filter((row) => row.errors),
  };
}
