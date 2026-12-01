const MONTH_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])$/;
const KM_PATTERN = /^\d+(\.\d{1,3})?$/;
const MAX_KM = 99999.999;

const isValidKm = (text) => KM_PATTERN.test(text) && Number(text) <= MAX_KM;

/** Says what is wrong with the values of one row. */
function findValueErrors(row, { packages, layers }) {
  const checks = [
    [packages.has(row.package), `package '${row.package}' does not exist`],
    [layers.has(row.layer), `layer '${row.layer}' does not exist`],
    [MONTH_PATTERN.test(row.month), `month '${row.month}' is not a month like 2026-09`],
    [
      isValidKm(row.plannedKm),
      `planned_km '${row.plannedKm}' is not a number from 0 to ${MAX_KM} with at most 3 decimals`,
    ],
  ];
  return checks.filter(([isValid]) => !isValid).map(([, message]) => message);
}

const keyOf = (row) => [row.package, row.layer, row.month].join();

/**
 * Checks every row of a plan on its own and for duplicates.
 * @param {import('./planCsv.js').PlanRow[]} rows
 * @param {{ packages: Map<string, number>, layers: Map<string, number> }} known ids by code; only
 *   packages the user may see, so others look like packages that do not exist
 * @returns {Array<{ line: number, errors: string[] }>} only rows with errors
 */
export function findPlanProblems(rows, known) {
  const firstLines = new Map();
  const problems = rows.map((row) => {
    const errors = findValueErrors(row, known);
    const firstLine = firstLines.get(keyOf(row));
    if (firstLine === undefined) firstLines.set(keyOf(row), row.line);
    else errors.push(`same package, layer and month as line ${firstLine}`);
    return { line: row.line, errors };
  });
  return problems.filter(({ errors }) => errors.length > 0);
}
