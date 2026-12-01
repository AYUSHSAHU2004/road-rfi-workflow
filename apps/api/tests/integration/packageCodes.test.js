import { db } from '../../src/db/knex.js';
import { makePackage, makeRfi } from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const MIGRATION = { name: '013_package_codes.js' };

const codes = () => db('packages').orderBy('id').pluck('code');
const numbers = () => db('rfis').orderBy('id').pluck('rfi_no');

beforeEach(resetDb);
afterAll(closeDb);

describe('migration 013_package_codes', () => {
  test('runs on an empty database, in both directions', async () => {
    await db.migrate.down(MIGRATION);
    await db.migrate.up(MIGRATION);
    expect(await codes()).toEqual([]);
  });

  test('renames old packages and numbers, and nothing else', async () => {
    await db.migrate.down(MIGRATION);
    const pkg1 = await makePackage({ code: 'PKG1' });
    const pkg2 = await makePackage({ code: 'PKG2' });
    const pkg10 = await makePackage({ code: 'PKG10' });
    await makeRfi({ pkg: pkg1, rfi_no: 'PKG1/GSB/0042', status: 'REJECTED' });
    await makeRfi({ pkg: pkg1, rfi_no: 'PKG1/GSB/0042', revision: 1 });
    await makeRfi({ pkg: pkg2, rfi_no: 'PKG2/EMB/0001' });
    await makeRfi({ pkg: pkg10, rfi_no: 'PKG10/GSB/0001' });
    await makeRfi({ pkg: pkg10, rfi_no: 'XPKG1/GSB/PKG1/1', layer: 'WMM' });
    await makeRfi({ pkg: pkg1, status: 'DRAFT' });
    const before = await db('rfis').orderBy('id');

    await db.migrate.up(MIGRATION);

    expect(await codes()).toEqual(['PKG-1', 'PKG-2', 'PKG10']);
    expect(await numbers()).toEqual([
      'PKG-1/GSB/0042',
      'PKG-1/GSB/0042',
      'PKG-2/EMB/0001',
      'PKG10/GSB/0001',
      'XPKG1/GSB/PKG1/1',
      null,
    ]);

    await db.migrate.down(MIGRATION);

    expect(await codes()).toEqual(['PKG1', 'PKG2', 'PKG10']);
    expect(await db('rfis').orderBy('id')).toEqual(before);
  });
});
