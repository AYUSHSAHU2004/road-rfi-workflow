import { contains, formatRange } from '@rfi/shared';
import { unprocessable } from '../../../common/errors.js';

const invalidPartial = (message) => unprocessable('INVALID_PARTIAL', message);

/**
 * Throws 422 INVALID_PARTIAL unless the approved range is a real part of the RFI's range.
 * @param {{ from: number, to: number }} whole range of the RFI
 * @param {{ from: number, to: number }} approved
 */
export function assertRealPart(whole, approved) {
  if (approved.from >= approved.to) {
    throw invalidPartial('The approved part must end after it starts');
  }
  if (!contains(whole, approved)) {
    throw invalidPartial(`${formatRange(approved)} is outside this RFI (${formatRange(whole)})`);
  }
  if (approved.from === whole.from && approved.to === whole.to) {
    throw invalidPartial("That's the whole range — use Approve instead");
  }
}
