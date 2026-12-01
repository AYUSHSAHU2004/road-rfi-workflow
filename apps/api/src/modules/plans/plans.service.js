import { monthOf } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { unprocessable } from '../../common/errors.js';
import { listVisiblePackages, visiblePackageIds } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { record } from '../audit/audit.service.js';
import { listLayers } from '../layers/layers.repo.js';
import { parsePlanCsv } from './planCsv.js';
import { findPlanProblems } from './planRules.js';
import * as repo from './plans.repo.js';

const ENTITY = 'plan';
const MAX_ROWS = 5000;

const keyOf = (row) => [row.package_id, row.layer_id, row.month].join();

const idsByCode = (rows) => new Map(rows.map((row) => [row.code, row.id]));

/** Throws 422 with every problem when there is any. */
function assertNoProblems(problems) {
  if (problems.length === 0) return;
  const rows = [...problems].sort((a, b) => a.line - b.line);
  const count = rows.length === 1 ? '1 row has' : `${rows.length} rows have`;
  throw unprocessable('PLAN_INVALID', `${count} errors. Nothing was saved.`, { rows });
}

/** Throws 422 when a plan has no rows or too many. */
function assertRowCount(rows) {
  if (rows.length === 0) assertNoProblems([{ line: 1, errors: ['the plan has no rows'] }]);
  if (rows.length > MAX_ROWS) {
    assertNoProblems([{ line: 1, errors: [`the plan has more than ${MAX_ROWS} rows`] }]);
  }
}

/** Builds the audit entry of one new or changed plan value. */
function toAuditEntry(row, { before, names, user, requestId }) {
  const context = { entity: ENTITY, entityId: row.id, actorId: user.id, requestId };
  if (before) {
    const values = { oldValue: before.planned_km, newValue: row.planned_km };
    return { ...context, ...values, action: 'UPDATE', field: 'planned_km' };
  }
  const { package: pkg, layer, month } = names.get(keyOf(row));
  const newValue = { package: pkg, layer, month, plannedKm: row.planned_km };
  return { ...context, action: 'CREATE', newValue };
}

/** Saves the new and changed values of checked rows and audits each of them. */
async function saveRows(trx, { rows, known, user, requestId }) {
  const now = clock.now();
  const names = new Map();
  const wanted = rows.map((row) => {
    const values = {
      package_id: known.packages.get(row.package),
      layer_id: known.layers.get(row.layer),
      month: `${row.month}-01`,
      planned_km: Number(row.plannedKm),
    };
    names.set(keyOf(values), row);
    return { ...values, uploaded_by: user.id, uploaded_at: now };
  });

  const packageIds = [...new Set(wanted.map((row) => row.package_id))];
  const stored = await repo.findByPackages(trx, packageIds);
  const storedByKey = new Map(stored.map((row) => [keyOf(row), row]));
  const changed = wanted.filter(
    (row) => storedByKey.get(keyOf(row))?.planned_km !== row.planned_km,
  );
  if (changed.length > 0) {
    const saved = await repo.upsert(trx, changed);
    const entries = saved.map((row) =>
      toAuditEntry(row, { before: storedByKey.get(keyOf(row)), names, user, requestId }),
    );
    await record(trx, entries);
  }

  const updated = changed.filter((row) => storedByKey.has(keyOf(row))).length;
  return {
    inserted: changed.length - updated,
    updated,
    unchanged: wanted.length - changed.length,
  };
}

/**
 * Saves a plan: all rows or, if any is invalid, none.
 * @param {object} user req.user
 * @param {{ rows: import('./planCsv.js').PlanRow[], problems: object[] }} plan
 * @param {string} requestId
 */
function savePlan(user, { rows, problems }, requestId) {
  return db.transaction(async (trx) => {
    const known = {
      packages: idsByCode(await listVisiblePackages(user, trx)),
      layers: idsByCode(await listLayers(trx)),
    };
    assertNoProblems([...problems, ...findPlanProblems(rows, known)]);
    assertRowCount(rows);

    await repo.lockPlans(trx);
    return saveRows(trx, { rows, known, user, requestId });
  });
}

/** Saves the plan of an uploaded CSV file. */
export function uploadCsv(user, buffer, requestId) {
  return savePlan(user, parsePlanCsv(buffer.toString('utf8')), requestId);
}

/** Saves the plan of the edit grid. Line numbers count its rows from 1. */
export function uploadRows(user, input, requestId) {
  const rows = input.map((row, i) => ({ ...row, line: i + 1, plannedKm: String(row.plannedKm) }));
  return savePlan(user, { rows, problems: [] }, requestId);
}

/** Lists plan values of the packages the user may see. */
export async function listPlans(user, query) {
  const rows = await repo.listPlans(db, query, await visiblePackageIds(user));
  return rows.map((row) => ({
    id: row.id,
    package: { id: row.package_id, code: row.package_code },
    layer: { code: row.layer_code, name: row.layer_name, seq: row.layer_seq },
    month: monthOf(row.month),
    plannedKm: row.planned_km,
    uploadedBy: { id: row.uploaded_by, name: row.uploaded_by_name },
    uploadedAt: row.uploaded_at,
  }));
}
