import { assertPackageVisible, visiblePackageIds } from '../../src/common/scope.js';
import { db } from '../../src/db/knex.js';
import { makeCompany, makePackage } from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

// Like the demo data: two packages of two contractors, one engineer on both, one on the first only.
let shree;
let bharat;
let pkg1;
let pkg2;

const contractor = (company) => ({ role: 'CONTRACTOR', companyId: company.id, packageIds: [] });
const client = (role, ...packages) => ({
  role,
  companyId: 0,
  packageIds: packages.map((pkg) => pkg.id),
});

beforeAll(async () => {
  await resetDb();
  shree = await makeCompany();
  bharat = await makeCompany();
  pkg1 = await makePackage({ code: 'PKG-A', contractor_company_id: shree.id });
  pkg2 = await makePackage({ code: 'PKG-B', contractor_company_id: bharat.id });
});

afterAll(closeDb);

describe('visiblePackageIds', () => {
  test.each([
    ['contractor of PKG-1', () => contractor(shree), () => [pkg1.id]],
    ['contractor of PKG-2', () => contractor(bharat), () => [pkg2.id]],
    ['contractor without a package', () => contractor({ id: 999999 }), () => []],
    ['engineer on both', () => client('ENGINEER', pkg1, pkg2), () => [pkg1.id, pkg2.id]],
    ['engineer on one', () => client('ENGINEER', pkg1), () => [pkg1.id]],
    ['engineer without a package', () => client('ENGINEER'), () => []],
    ['PM on one', () => client('PM', pkg2), () => [pkg2.id]],
    ['admin', () => client('ADMIN'), () => [pkg1.id, pkg2.id]],
  ])('%s', async (_name, makeActor, expected) => {
    expect(await visiblePackageIds(makeActor())).toEqual(expected());
  });

  test('a contractor does not gain packages of others by being assigned to them', async () => {
    const actor = { ...contractor(shree), packageIds: [pkg2.id] };
    expect(await visiblePackageIds(actor)).toEqual([pkg1.id]);
  });

  test('runs inside a transaction', async () => {
    const trx = await db.transaction();
    await trx('packages').insert({
      code: 'PKG-C',
      name: 'Not committed',
      contractor_company_id: shree.id,
    });
    const inside = await visiblePackageIds(contractor(shree), trx);
    const outside = await visiblePackageIds(contractor(shree));
    await trx.rollback();

    expect(inside).toHaveLength(2);
    expect(outside).toHaveLength(1);
  });
});

describe('assertPackageVisible', () => {
  test('passes for a visible package', async () => {
    await expect(assertPackageVisible(contractor(shree), pkg1.id)).resolves.toBeUndefined();
  });

  test.each([
    ['a package of someone else', () => pkg2.id],
    ['a package that does not exist', () => 999999],
  ])('answers 404 for %s', async (_name, packageId) => {
    await expect(assertPackageVisible(contractor(shree), packageId())).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Not found',
    });
  });
});
