import { decidedTimes, insertRfi, loadRefs, seedOnce } from '../seedHelpers.js';

/** The panel set-up: GSB has a hole from 10+500 to 10+700, and WMM has nothing above it. */
const APPROVED = [
  { layer: 'EMB', from: '8+000', to: '12+000', days: 60 },
  { layer: 'SG', from: '8+000', to: '12+000', days: 20 },
  { layer: 'GSB', from: '10+000', to: '10+500', days: 5 },
  { layer: 'GSB', from: '10+700', to: '11+000', days: 5 },
];

/** RFIs of the panel scenario on PKG-1. Numbers are added by the next seed, in date order. */
export const seed = seedOnce('rfis', async (trx) => {
  const refs = await loadRefs(trx);
  for (const { days, ...spec } of APPROVED) {
    await insertRfi(trx, refs, {
      ...spec,
      pkg: 'PKG-1',
      status: 'APPROVED',
      engineer: 'engineer1',
      times: decidedTimes(days),
    });
  }
});
