import { conflict, notFound } from '../../common/errors.js';
import { db } from '../../db/knex.js';
import { insertAudited, updateAudited } from '../audit/auditedWrites.js';
import * as repo from './companies.repo.js';

const writeContext = (user, requestId) => ({
  table: 'companies',
  entity: 'company',
  actorId: user.id,
  requestId,
});

const toDto = ({ id, name, type }) => ({ id, name, type });

/** Lists all companies. Admin only, like everything here. */
export async function listCompanies() {
  const rows = await repo.listCompanies(db);
  return rows.map(toDto);
}

/** Creates a company. */
export function createCompany(user, { name, type }, requestId) {
  return db.transaction(async (trx) =>
    toDto(await insertAudited(trx, writeContext(user, requestId), { name, type })),
  );
}

/** Changes a company. Its type is fixed once it has users or packages. */
export function updateCompany(user, id, { name, type }, requestId) {
  return db.transaction(async (trx) => {
    const before = await repo.lockCompany(trx, id);
    if (!before) throw notFound('NOT_FOUND', 'Not found');

    const isOtherType = type !== undefined && type !== before.type;
    if (isOtherType && (await repo.isCompanyInUse(trx, id))) {
      throw conflict(
        'COMPANY_IN_USE',
        `${before.name} has users or packages, so its type is fixed`,
      );
    }
    await updateAudited(trx, writeContext(user, requestId), before, { name, type });
    return toDto(await repo.findCompanyById(trx, id));
  });
}
