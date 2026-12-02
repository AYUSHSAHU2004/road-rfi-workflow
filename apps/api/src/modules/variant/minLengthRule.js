import { merge } from '@rfi/shared';
import { unprocessable } from '../../common/errors.js';
import { config } from '../../config.js';
import { findApprovedRanges } from '../rfi/rfi.repo.js';

/**
 * Variant D: an RFI must cover at least MIN_RFI_LENGTH_M, except when it exactly fills a shorter
 * gap between approved stretches of its layer, or when it is a revision that keeps the range of the
 * RFI it came from (for example the remainder of a partial approval).
 */

/** Tells on which sides approved work of the same layer touches the stretch. */
async function touchingSides(trx, { packageId, layerId, from, to }) {
  const near = { packageId, layerId, from: Math.max(from - 1, 0), to: to + 1 };
  const approved = merge(await findApprovedRanges(trx, near));
  return {
    left: approved.some((range) => range.to === from),
    right: approved.some((range) => range.from === to),
  };
}

/** True for a revision with the same range as the RFI it came from. */
async function keepsParentRange(trx, { parentRfiId, from, to }) {
  if (parentRfiId === null || parentRfiId === undefined) return false;
  const parent = await trx('rfis').where({ id: parentRfiId }).first('ch_from', 'ch_to');
  return parent?.ch_from === from && parent?.ch_to === to;
}

/**
 * What the rule says about a stretch, for the live hint of the form.
 * @returns {Promise<{ minLengthM: number, lengthM: number, fillsGap: boolean }>}
 */
export async function describeLength(trx, submission) {
  const lengthM = submission.to - submission.from;
  const minLengthM = config.MIN_RFI_LENGTH_M;
  if (lengthM >= minLengthM) return { minLengthM, lengthM, fillsGap: false };
  const { left, right } = await touchingSides(trx, submission);
  return { minLengthM, lengthM, fillsGap: left && right };
}

/**
 * Throws 422 RFI_TOO_SHORT unless the stretch is long enough or one of the exceptions holds.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, layerId: number, from: number, to: number, parentRfiId?: number }}
 *   submission
 */
export async function checkMinimumLength(trx, submission) {
  const { minLengthM, lengthM, fillsGap } = await describeLength(trx, submission);
  if (lengthM >= minLengthM || fillsGap) return;
  if (await keepsParentRange(trx, submission)) return;

  const { left, right } = await touchingSides(trx, submission);
  const base = `RFI must cover at least ${minLengthM} m (this one is ${lengthM} m)`;
  const message =
    left || right
      ? `${base}. Short RFIs are only allowed when they exactly fill a gap between approved stretches.`
      : base;
  throw unprocessable('RFI_TOO_SHORT', message, { minLengthM, lengthM });
}
