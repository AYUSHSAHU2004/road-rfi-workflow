import { formatChainage } from '@rfi/shared';
import { assertPackageVisible } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { listLayers } from '../layers/layers.repo.js';
import { getLayerByCode } from '../layers/layers.service.js';
import { findPackageById } from '../packages/packages.repo.js';
import { toDto } from '../rfi/rfi.mapper.js';
import { findOnStretch } from '../rfi/rfi.repo.js';
import { findRanges } from './progress.repo.js';
import { buildSegments } from './segments.js';

const withLabels = ({ from, to, status, rfiIds }) => ({
  from,
  to,
  fromLabel: formatChainage(from),
  toLabel: formatChainage(to),
  status,
  rfiIds,
});

/**
 * Builds the strip of a package: for every layer, in build order, its whole length in segments.
 * @param {import('knex').Knex} trx
 * @param {{ packageId: number }} query
 */
export async function strip(trx, { packageId }) {
  const { start_ch: from, end_ch: to } = await findPackageById(trx, packageId);
  const layers = await listLayers(trx);
  const rfis = await findRanges(trx, packageId);

  return layers.map(({ id, code, name, seq }) => {
    const segments = buildSegments(
      { from, to },
      rfis.filter((rfi) => rfi.layerId === id),
    );
    return { layer: { code, name, seq }, segments: segments.map(withLabels) };
  });
}

/** Returns the strip of a package the user may see. */
export async function getStrip(user, packageId) {
  await assertPackageVisible(user, packageId);
  return { packageId, layers: await strip(db, { packageId }) };
}

/** Lists the RFIs on a stretch of one layer, newest first, drafts left out. */
export async function listStripRfis(user, packageId, { layer: layerCode, from, to }) {
  await assertPackageVisible(user, packageId);
  const layer = await getLayerByCode(db, layerCode);
  const rows = await findOnStretch(db, { packageId, layerId: layer.id, from, to });
  return rows.map(toDto);
}
