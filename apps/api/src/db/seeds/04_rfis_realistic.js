import {
  daysAgo,
  decidedTimes,
  hoursAgo,
  insertRfi,
  loadRefs,
  numberRfis,
  seedOnce,
} from '../seedHelpers.js';

// PKG-1 is the panel package: no WMM, DBM or BC at all, so the panel scenario counts WMM from 0.
// PKG-2 holds the realistic data of all six layers.
//
// Rules kept here: no overlapping live RFIs of one layer; a layer is submitted only after the layer
// below was approved on its whole range; an approved stretch without the next layer was approved
// less than 30 days ago, except on PKG-1 where marked as idle.

/** Approved RFIs: layer, from, to, decided days ago. */
// GSB is idle wherever it is older than 30 days, because PKG-1 has no WMM.
const PKG1_APPROVED = [
  ['EMB', '0+000', '0+500', 178],
  ['EMB', '0+500', '1+000', 176],
  ['EMB', '1+000', '2+000', 172],
  ['EMB', '2+000', '2+500', 168],
  ['EMB', '2+500', '3+000', 164],
  ['EMB', '3+000', '3+500', 158],
  ['EMB', '3+500', '4+000', 152],
  ['EMB', '4+000', '5+000', 145],
  ['EMB', '5+000', '5+500', 135],
  ['EMB', '5+500', '6+000', 125],
  ['EMB', '6+000', '6+500', 112],
  ['EMB', '6+500', '7+000', 104],
  ['EMB', '7+000', '8+000', 95],
  ['SG', '0+000', '1+000', 160],
  ['SG', '1+000', '2+000', 150],
  ['SG', '2+000', '2+500', 146],
  ['SG', '2+500', '3+000', 140],
  ['SG', '3+000', '3+500', 132],
  ['SG', '3+500', '4+000', 124],
  ['SG', '4+000', '5+000', 110],
  ['SG', '5+000', '6+000', 40], // idle: no GSB above
  ['SG', '6+000', '7+000', 75],
  ['SG', '7+000', '8+000', 22],
  ['GSB', '0+000', '0+500', 140],
  ['GSB', '0+500', '1+000', 135],
  ['GSB', '1+000', '1+500', 125],
  ['GSB', '1+500', '2+000', 118],
  ['GSB', '2+000', '2+500', 35], // the idle GSB example
  ['GSB', '2+500', '3+000', 60],
  ['GSB', '3+000', '3+500', 14],
];

const PKG2_APPROVED = [
  ['EMB', '0+000', '2+000', 172],
  ['EMB', '2+000', '4+000', 155],
  ['EMB', '4+000', '5+000', 140],
  ['EMB', '5+000', '6+000', 120],
  ['EMB', '6+000', '7+000', 95],
  ['EMB', '7+000', '8+000', 70],
  ['EMB', '8+000', '9+000', 24],
  ['SG', '0+000', '2+000', 160],
  ['SG', '2+000', '4+000', 130],
  ['SG', '4+000', '5+000', 112],
  ['SG', '5+000', '6+000', 85],
  ['SG', '6+000', '7+000', 20],
  ['GSB', '0+000', '1+000', 140],
  ['GSB', '1+000', '2+000', 120],
  ['GSB', '2+000', '2+500', 100],
  ['GSB', '2+500', '3+500', 60],
  ['GSB', '3+500', '4+000', 26],
  ['GSB', '4+000', '5+000', 16],
  ['WMM', '0+000', '0+500', 105],
  ['WMM', '0+500', '1+000', 100],
  ['WMM', '1+000', '1+500', 70],
  ['WMM', '1+500', '2+000', 21],
  ['WMM', '2+000', '2+500', 19],
  ['WMM', '2+500', '3+000', 17],
  // Variant B demo: approved WMM on GSB 4+000 to 5+000, ready to become at risk when GSB is revoked.
  ['WMM', '4+000', '4+500', 5],
  ['DBM', '0+000', '0+500', 80],
  ['DBM', '0+500', '1+000', 26],
  ['DBM', '1+000', '1+500', 13],
  ['BC', '0+000', '0+500', 45],
];

/** RFIs still in the workflow. "waiting" marks those older than 48 hours without a next step. */
const inProgress = () => [
  { pkg: 'PKG-1', layer: 'EMB', from: '12+000', to: '12+500', ...submitted(60) }, // waiting
  { pkg: 'PKG-1', layer: 'EMB', from: '12+500', to: '13+000', ...inspected(5) },
  { pkg: 'PKG-1', layer: 'EMB', from: '13+000', to: '13+500', status: 'DRAFT' },
  { pkg: 'PKG-1', layer: 'GSB', from: '4+500', to: '5+000', ...scheduled(120, 96) }, // waiting
  { pkg: 'PKG-1', layer: 'GSB', from: '6+000', to: '6+500', ...submitted(72) }, // waiting
  { pkg: 'PKG-1', layer: 'GSB', from: '6+500', to: '7+000', ...inspected(8) },
  { pkg: 'PKG-1', layer: 'GSB', from: '7+000', to: '7+500', ...submitted(10) },
  { pkg: 'PKG-2', layer: 'EMB', from: '9+000', to: '10+000', ...submitted(12) },
  { pkg: 'PKG-2', layer: 'SG', from: '7+000', to: '8+000', ...inspected(6) },
  { pkg: 'PKG-2', layer: 'GSB', from: '5+000', to: '5+500', ...inspected(9) },
  { pkg: 'PKG-2', layer: 'GSB', from: '5+500', to: '6+000', ...submitted(20) },
  { pkg: 'PKG-2', layer: 'WMM', from: '4+500', to: '5+000', ...submitted(6) }, // variant B demo
  { pkg: 'PKG-2', layer: 'DBM', from: '1+500', to: '2+000', ...scheduled(30, -20) },
  { pkg: 'PKG-2', layer: 'BC', from: '0+500', to: '1+000', status: 'DRAFT' },
];

const submitted = (hours) => ({
  status: 'SUBMITTED',
  times: { submitted_at: hoursAgo(hours) },
});

/** Scheduled for a visit a number of hours ago; a negative number is an upcoming visit. */
const scheduled = (submittedHours, visitHours) => ({
  status: 'SCHEDULED',
  engineer: 'engineer1',
  times: { submitted_at: hoursAgo(submittedHours), scheduled_at: hoursAgo(visitHours) },
});

const inspected = (hours) => ({
  status: 'INSPECTED',
  engineer: 'engineer1',
  times: {
    submitted_at: hoursAgo(hours + 40),
    scheduled_at: hoursAgo(hours),
    inspected_at: hoursAgo(hours),
  },
});

const decided = (status, days, engineer) => ({ status, engineer, times: decidedTimes(days) });

/** Returns the spec fields of a new revision of the given RFI. */
const revisionOf = (parent) => ({ revision: parent.revision + 1, parent_rfi_id: parent.id });

/** Inserts approved RFIs, sharing the decisions among the engineers of the package. */
async function insertApproved(insert, pkg, engineers, rows) {
  for (const [i, [layer, from, to, days]] of rows.entries()) {
    const engineer = engineers[i % engineers.length];
    await insert({ pkg, layer, from, to, ...decided('APPROVED', days, engineer) });
  }
}

/** Three rejected RFIs: one left open, one resubmitted and approved, one resubmitted and waiting. */
async function insertRejected(insert) {
  await insert({
    pkg: 'PKG-1',
    layer: 'EMB',
    from: '14+000',
    to: '14+500',
    ...decided('REJECTED', 9, 'engineer2'),
    reject_reason: 'Field density below 95% at 14+200; recompact and test again.',
  });

  const gsb = { pkg: 'PKG-1', layer: 'GSB', from: '4+000', to: '4+500' };
  const rejectedGsb = await insert({
    ...gsb,
    ...decided('REJECTED', 20, 'engineer1'),
    reject_reason: 'Oversized aggregate found; gradation outside limits.',
  });
  await insert({ ...gsb, ...decided('APPROVED', 12, 'engineer1'), ...revisionOf(rejectedGsb) });

  const wmm = { pkg: 'PKG-2', layer: 'WMM', from: '3+000', to: '3+500' };
  const rejectedWmm = await insert({
    ...wmm,
    ...decided('REJECTED', 5, 'engineer1'),
    reject_reason: 'Layer thickness 20 mm short at 3+150.',
  });
  await insert({ ...wmm, ...submitted(20), ...revisionOf(rejectedWmm) });
}

/** GSB 3+500 to 4+000, partly approved: the rest became a rejected revision. */
async function insertPartlyApproved(insert) {
  const spec = { pkg: 'PKG-1', layer: 'GSB', ...decided('PARTLY_APPROVED', 11, 'engineer2') };
  const approvedPart = await insert({ ...spec, from: '3+500', to: '3+800' });
  await insert({
    ...spec,
    from: '3+800',
    to: '4+000',
    status: 'REJECTED',
    reject_reason: 'Surface levels out of tolerance from 3+800 to 4+000.',
    version: 1,
    created_at: daysAgo(11),
    ...revisionOf(approvedPart),
  });
}

/** About 80 believable RFIs on both packages, then the numbers of all seeded RFIs. */
export const seed = seedOnce('rfi_number_seq', async (trx) => {
  const refs = await loadRefs(trx);
  const insert = (spec) => insertRfi(trx, refs, spec);

  await insertApproved(insert, 'PKG-1', ['engineer1', 'engineer2'], PKG1_APPROVED);
  await insertApproved(insert, 'PKG-2', ['engineer1'], PKG2_APPROVED);
  for (const spec of inProgress()) await insert(spec);
  await insertRejected(insert);
  await insertPartlyApproved(insert);
  await numberRfis(trx);
});
