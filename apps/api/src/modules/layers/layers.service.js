import { badRequest } from '../../common/errors.js';
import { findLayerByCode } from './layers.repo.js';

/** Finds a layer by code, or throws 400 UNKNOWN_LAYER. */
export async function getLayerByCode(trx, code) {
  const layer = await findLayerByCode(trx, code);
  if (!layer) throw badRequest('UNKNOWN_LAYER', `Unknown layer "${code}"`);
  return layer;
}
