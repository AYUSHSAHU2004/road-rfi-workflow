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

/** Finds and locks a layer by id. */
export function lockLayer(trx, id) {
  return trx('layers').where({ id }).forUpdate().first();
}

/** Moves a layer to place 0, which no layer keeps, so two layers can change places. */
export function parkLayer(trx, id) {
  return trx('layers').where({ id }).update({ seq: 0 });
}
