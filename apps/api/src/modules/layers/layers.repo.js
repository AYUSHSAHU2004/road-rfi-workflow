/** Finds a layer by code, for example "GSB". */
export function findLayerByCode(trx, code) {
  return trx('layers').where({ code }).first();
}
