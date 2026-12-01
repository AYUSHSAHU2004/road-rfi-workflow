import { badRequest, conflict, notFound, validationError } from '../../common/errors.js';
import { db } from '../../db/knex.js';
import { insertAudited, updateAudited } from '../audit/auditedWrites.js';
import { hasRfis } from '../rfi/rfi.repo.js';
import * as repo from './layers.repo.js';

const writeContext = (user, requestId) => ({
  table: 'layers',
  entity: 'layer',
  actorId: user.id,
  requestId,
});

const toDto = (row) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  seq: row.seq,
  curingHours: row.curing_hours,
});

/** Finds a layer by code, or throws 400 UNKNOWN_LAYER. */
export async function getLayerByCode(trx, code) {
  const layer = await repo.findLayerByCode(trx, code);
  if (!layer) throw badRequest('UNKNOWN_LAYER', `Unknown layer "${code}"`);
  return layer;
}

/** Lists the layers from the bottom up. */
export async function listLayers() {
  const rows = await repo.listLayers(db);
  return rows.map(toDto);
}

/** Throws 409 when there are RFIs, because their rules depend on the order of the layers. */
async function assertNoRfis(trx) {
  if (await hasRfis(trx)) {
    throw conflict('LAYERS_FIXED', 'Layers cannot be added or reordered once there are RFIs');
  }
}

/** Adds a layer on top of the others. Admin only. */
export function addLayer(user, { code, name, curingHours }, requestId) {
  return db.transaction(async (trx) => {
    await assertNoRfis(trx);
    const top = (await repo.listLayers(trx)).at(-1);
    const values = { code, name, curing_hours: curingHours, seq: (top?.seq ?? 0) + 1 };
    return toDto(await insertAudited(trx, writeContext(user, requestId), values));
  });
}

/** Lets two layers change places. */
async function swapPlaces(trx, context, layer, seq) {
  await assertNoRfis(trx);
  const other = await repo.findLayerBySeq(trx, seq);
  if (!other) throw validationError([{ field: 'seq', message: 'is not the place of a layer' }]);
  await repo.parkLayer(trx, other.id);
  await updateAudited(trx, context, layer, { seq });
  await updateAudited(trx, context, other, { seq: layer.seq });
}

/** Changes name, curing hours or place of a layer. Admin only. */
export function updateLayer(user, id, { name, curingHours, seq }, requestId) {
  return db.transaction(async (trx) => {
    const before = await repo.lockLayer(trx, id);
    if (!before) throw notFound('NOT_FOUND', 'Not found');

    const context = writeContext(user, requestId);
    await updateAudited(trx, context, before, { name, curing_hours: curingHours });
    if (seq !== undefined && seq !== before.seq) await swapPlaces(trx, context, before, seq);
    return toDto(await repo.lockLayer(trx, id));
  });
}
