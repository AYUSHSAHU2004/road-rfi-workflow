import { AppError } from '../../common/errors.js';
import { assertPackageVisible } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { getLayerByCode } from '../layers/layers.service.js';
import { findVisible } from '../rfi/rfi.access.js';
import { lockSubmits } from '../rfi/rfi.repo.js';
import { checkLayerBelowApproved } from '../rfi/rules/layerRule.js';
import { checkNoOverlap } from '../rfi/rules/overlapRule.js';
import { checkMinimumLength, describeLength } from './minLengthRule.js';
import { isVariantEnabled } from './variantSettings.js';

/**
 * A stretch to submit.
 * @typedef {object} Submission
 * @property {number} packageId
 * @property {number} layerId
 * @property {number} layerSeq
 * @property {number} from
 * @property {number} to
 * @property {number} [excludeId] the RFI itself, which must not count as overlapping
 * @property {number | null} [parentRfiId]
 */

/** The rules of a submit, in order. Variant D only runs while it is switched on. */
async function rulesFor(trx) {
  const rules = [
    (submission) =>
      checkLayerBelowApproved(trx, { ...submission, layer: { seq: submission.layerSeq } }),
  ];
  if (await isVariantEnabled(trx, 'D')) {
    rules.push((submission) => checkMinimumLength(trx, submission));
  }
  return rules;
}

/**
 * Throws the first rule a submit breaks: the layer below, the minimum length (variant D), then
 * overlaps. With lock, simultaneous submits of the same package and layer wait for each other
 * before the overlap check.
 * @param {import('knex').Knex} trx
 * @param {Submission} submission
 * @param {{ lock?: boolean }} [options]
 */
export async function validateSubmission(trx, submission, { lock = false } = {}) {
  for (const rule of await rulesFor(trx)) await rule(submission);
  if (lock) await lockSubmits(trx, submission);
  await checkNoOverlap(trx, submission);
}

/** Runs a rule and returns its refusal instead of throwing it. */
async function problemOf(rule) {
  try {
    await rule();
    return null;
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    return { code: err.code, message: err.message, details: err.details ?? {} };
  }
}

/**
 * Tells everything a submit would refuse, without locking or saving anything: for the live check
 * of the form.
 * @param {Submission} submission
 */
export async function findSubmissionProblems(trx, submission) {
  const rules = [...(await rulesFor(trx)), (s) => checkNoOverlap(trx, s)];
  const problems = [];
  for (const rule of rules) {
    const problem = await problemOf(() => rule(submission));
    if (problem) problems.push(problem);
  }
  const length = (await isVariantEnabled(trx, 'D')) ? await describeLength(trx, submission) : null;
  return { problems, minimumLength: length };
}

/**
 * POST /rfis/check: what a submit of this stretch would say now.
 * @param {object} user req.user
 * @param {{ packageId: number, layerCode: string, chFrom: number, chTo: number, rfiId?: number }}
 *   input rfiId is the draft being edited, if any
 */
export async function checkSubmission(user, { packageId, layerCode, chFrom, chTo, rfiId }) {
  await assertPackageVisible(user, packageId);
  const layer = await getLayerByCode(db, layerCode);
  const draft = rfiId === undefined ? null : await findVisible(db, user, rfiId);
  const submission = {
    packageId,
    layerId: layer.id,
    layerSeq: layer.seq,
    from: chFrom,
    to: chTo,
    excludeId: draft?.id ?? 0,
    parentRfiId: draft?.parent_rfi_id ?? null,
  };
  return { lengthM: chTo - chFrom, ...(await findSubmissionProblems(db, submission)) };
}
