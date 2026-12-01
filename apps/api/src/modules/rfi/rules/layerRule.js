import { formatChainage, formatRange, gaps } from '@rfi/shared';
import { unprocessable } from '../../../common/errors.js';
import { findLayerBySeq } from '../../layers/layers.repo.js';
import { findApprovedRanges } from '../rfi.repo.js';

const BOTTOM_LAYER_SEQ = 1;

const withLabels = ({ from, to }) => ({
  from,
  to,
  fromLabel: formatChainage(from),
  toLabel: formatChainage(to),
});

/**
 * Throws 422 LAYER_NOT_READY unless the layer directly below is approved on the whole stretch.
 * The bottom layer needs nothing below it.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number, layer: { seq: number }, from: number, to: number }} stretch
 */
export async function checkLayerBelowApproved(trx, { packageId, layer, from, to }) {
  if (layer.seq === BOTTOM_LAYER_SEQ) return;

  const below = await findLayerBySeq(trx, layer.seq - 1);
  const approved = await findApprovedRanges(trx, { packageId, layerId: below.id, from, to });
  const missing = gaps(approved, { from, to });
  if (missing.length === 0) return;

  throw unprocessable(
    'LAYER_NOT_READY',
    `${below.code} not approved on ${missing.map(formatRange).join(', ')}`,
    { layer: below.code, missing: missing.map(withLabels) },
  );
}
