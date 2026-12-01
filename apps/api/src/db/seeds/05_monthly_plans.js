import { clock } from '../../common/clock.js';
import { loadRefs, seedOnce } from '../seedHelpers.js';

const IST_OFFSET_MS = 5.5 * 3_600_000;
const FIRST_MONTH_OFFSET = -6;

/**
 * Planned km per month: the last 6 months, the current month, the next 3 months.
 * Against the seeded approvals PKG-1 is on track for EMB and SG and behind for GSB; its upper layers
 * start next month. PKG-2 has all six layers: on track for EMB, behind for GSB, ahead for BC.
 */
const PLANS = {
  'PKG-1': {
    EMB: [2.5, 2.5, 2, 2, 2, 0.6, 0.4, 1.5, 1.5, 1.5],
    SG: [1.5, 2, 2, 2, 2, 1.5, 0.5, 1.5, 1.5, 1.5],
    GSB: [1, 1, 1.5, 1.5, 1.5, 1, 0.5, 2, 2, 2],
    WMM: [0, 0, 0, 0, 0, 0, 0, 1, 1.5, 2],
    DBM: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1.5],
    BC: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  },
  'PKG-2': {
    EMB: [3, 1.5, 1, 1, 1, 1, 0.5, 1.5, 1.5, 1.5],
    SG: [2, 1.5, 1.5, 1, 0.5, 0.5, 0.5, 1.5, 1.5, 1.5],
    GSB: [0.5, 1, 1.5, 1, 1, 1, 0.5, 1.5, 1.5, 1.5],
    WMM: [0, 0, 1, 0.5, 0.5, 0.5, 0.3, 1, 1, 1.5],
    DBM: [0, 0, 0.3, 0.3, 0.3, 0.4, 0.1, 1, 1, 1],
    BC: [0, 0, 0, 0, 0.1, 0.15, 0.05, 0.5, 0.5, 1],
  },
};

/** Returns the first day of the month a number of months from now (IST), as "YYYY-MM-DD". */
function monthStart(offset) {
  const ist = new Date(clock.now().getTime() + IST_OFFSET_MS);
  const first = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + offset, 1);
  return new Date(first).toISOString().slice(0, 10);
}

/** Monthly plans of both packages, uploaded by the PM. */
export const seed = seedOnce('monthly_plans', async (trx) => {
  const { users, packages, layers } = await loadRefs(trx);

  const rows = Object.entries(PLANS).flatMap(([pkg, plans]) =>
    Object.entries(plans).flatMap(([layer, kmPerMonth]) =>
      kmPerMonth.map((planned_km, i) => ({
        package_id: packages[pkg].id,
        layer_id: layers[layer].id,
        month: monthStart(FIRST_MONTH_OFFSET + i),
        planned_km,
        uploaded_by: users.pm.id,
        uploaded_at: clock.now(),
      })),
    ),
  );
  await trx('monthly_plans').insert(rows);
});
