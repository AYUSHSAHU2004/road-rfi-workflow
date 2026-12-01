import { ROLES } from '@rfi/shared';
import { clock } from '../../common/clock.js';
import { badRequest, conflict, notFound, unprocessable } from '../../common/errors.js';
import { createTemporaryPassword, hashPassword } from '../../common/passwords.js';
import { assertPackageVisible, visiblePackageIds } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { record } from '../audit/audit.service.js';
import { insertAudited, updateAudited } from '../audit/auditedWrites.js';
import { findCompanyById } from '../companies/companies.repo.js';
import * as repo from './users.repo.js';

const ENTITY = 'user';

const writeContext = (user, requestId) => ({
  table: 'users',
  entity: ENTITY,
  actorId: user.id,
  requestId,
});

/** Turns users into what the admin screens show, with the packages they are assigned to. */
async function toDtos(trx, users) {
  const assignments = await repo.listAssignments(
    trx,
    users.map((user) => user.id),
  );
  return users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    company: { id: user.companyId, name: user.companyName, type: user.companyType },
    packages: assignments
      .filter(({ userId }) => userId === user.id)
      .map(({ id, code }) => ({ id, code })),
  }));
}

async function findDto(trx, id) {
  const [dto] = await toDtos(trx, [await repo.findById(id, trx)]);
  return dto;
}

async function lockUser(trx, id) {
  const user = await repo.lockUser(trx, id);
  if (!user) throw notFound('NOT_FOUND', 'Not found');
  return user;
}

/** Throws unless the company exists and fits the role. */
async function assertCompanyFits(trx, role, companyId) {
  const company = await findCompanyById(trx, companyId);
  if (!company) throw badRequest('UNKNOWN_COMPANY', `Unknown company ${companyId}`);
  const neededType = role === ROLES.CONTRACTOR ? 'CONTRACTOR' : 'CLIENT';
  if (company.type !== neededType) {
    throw unprocessable(
      'COMPANY_ROLE_MISMATCH',
      `${company.name} is a ${company.type} company, but ${role} needs a ${neededType} company`,
    );
  }
}

/** Throws 409 when admins would lock themselves out. */
function assertNotSelfLockout(admin, id, { active, role }) {
  if (admin.id !== id) return;
  if (active === false) {
    throw conflict('CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account');
  }
  if (role !== undefined && role !== ROLES.ADMIN) {
    throw conflict('CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role');
  }
}

/** Lists users with their companies and assignments. */
export async function listUsers(query) {
  return toDtos(db, await repo.listUsers(db, query));
}

/**
 * Creates a user with a temporary password, which is returned only here.
 * @returns {Promise<{ user: object, temporaryPassword: string }>}
 */
export function createUser(admin, { name, email, role, companyId }, requestId) {
  return db.transaction(async (trx) => {
    await assertCompanyFits(trx, role, companyId);
    const temporaryPassword = createTemporaryPassword();
    const now = clock.now();
    const values = {
      name,
      email,
      role,
      company_id: companyId,
      password_hash: await hashPassword(temporaryPassword),
      created_at: now,
      updated_at: now,
    };
    const context = writeContext(admin, requestId);
    const { id } = await insertAudited(trx, context, values, ['password_hash']);
    return { user: await findDto(trx, id), temporaryPassword };
  });
}

/** Changes a user. */
export function updateUser(admin, id, input, requestId) {
  return db.transaction(async (trx) => {
    const before = await lockUser(trx, id);
    assertNotSelfLockout(admin, id, input);
    const { role = before.role, companyId = before.company_id } = input;
    await assertCompanyFits(trx, role, companyId);

    const values = {
      name: input.name,
      role: input.role,
      company_id: input.companyId,
      active: input.active,
    };
    const context = writeContext(admin, requestId);
    await updateAudited(trx, context, before, values, { updated_at: clock.now() });
    return findDto(trx, id);
  });
}

/** Replaces the packages a user is assigned to. */
export function assignPackages(admin, id, { packageIds }, requestId) {
  return db.transaction(async (trx) => {
    await lockUser(trx, id);
    const known = await visiblePackageIds(admin, trx);
    const unknown = packageIds.find((packageId) => !known.includes(packageId));
    if (unknown !== undefined) throw badRequest('UNKNOWN_PACKAGE', `Unknown package ${unknown}`);

    const codesOf = async () => (await repo.listAssignments(trx, [id])).map(({ code }) => code);
    const oldValue = await codesOf();
    await repo.replaceAssignments(trx, id, [...new Set(packageIds)]);
    const newValue = await codesOf();
    if (oldValue.join() !== newValue.join()) {
      const change = { action: 'UPDATE', field: 'packages', oldValue, newValue };
      const who = { actorId: admin.id, requestId };
      await record(trx, { entity: ENTITY, entityId: id, ...change, ...who });
    }
    return findDto(trx, id);
  });
}

/**
 * Gives a user a new temporary password, which is returned only here.
 * @returns {Promise<{ temporaryPassword: string }>}
 */
export function resetPassword(admin, id, requestId) {
  return db.transaction(async (trx) => {
    await lockUser(trx, id);
    const temporaryPassword = createTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    await repo.setPassword(trx, id, passwordHash, clock.now());
    const who = { actorId: admin.id, requestId };
    await record(trx, { entity: ENTITY, entityId: id, action: 'RESET_PASSWORD', ...who });
    return { temporaryPassword };
  });
}

/** Lists the active engineers of a package the user may see. */
export async function listEngineers(user, packageId) {
  await assertPackageVisible(user, packageId);
  return repo.listEngineers(db, packageId);
}
