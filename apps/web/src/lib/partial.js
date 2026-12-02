import { contains, subtract } from '@rfi/shared';
import { formatRange } from './chainage.js';

/**
 * Says why a part cannot be approved on its own. The API checks it again.
 * @param {{ from: number | null, to: number | null }} part
 * @param {{ from: number, to: number }} whole range of the RFI
 * @returns {string | null} null when the part can be approved
 */
export function findPartProblem(part, whole) {
  if (part.from === null || part.to === null) {
    return 'Enter where the approved part starts and ends';
  }
  if (part.to <= part.from) return 'The approved part must end after it starts';
  if (!contains(whole, part)) return `The approved part must lie within ${formatRange(whole)}`;
  if (part.from === whole.from && part.to === whole.to) {
    return 'That is the whole RFI — use Approve instead';
  }
  return null;
}

/**
 * Tells what a partial approval does: which part is approved and which revisions the rest becomes.
 * @param {{ from: number, to: number }} part a part without problem
 * @param {{ from: number, to: number }} whole
 * @param {number} nextRevision number of the first new revision
 * @example
 * describePartial({ from: 10000, to: 10300 }, { from: 10000, to: 10500 }, 1)
 * // '10+000 to 10+300 will be approved. 10+300 to 10+500 becomes R1 for the contractor.'
 */
export function describePartial(part, whole, nextRevision) {
  const rest = subtract([whole], [part]).map(
    (piece, i) => `${formatRange(piece)} becomes R${nextRevision + i}`,
  );
  return `${formatRange(part)} will be approved. ${rest.join(' and ')} for the contractor.`;
}
