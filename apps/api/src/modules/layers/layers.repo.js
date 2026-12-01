/** Lists all layers from the bottom up. */
export function listLayers(trx) {
  return trx('layers').orderBy('seq');
}

/** Finds a layer by its place in the build order; 1 is the bottom. */
export function findLayerBySeq(trx, seq) {
  return trx('layers').where({ seq }).first();
}

/** Finds a layer by code, for example "GSB". */
export function findLayerByCode(trx, code) {
  return trx('layers').where({ code }).first();
}
