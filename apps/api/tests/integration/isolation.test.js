/**
 * Data isolation: a user logged in with the demo data calls every GET route with the ids of a
 * package they are not part of, and gets nothing of it: 404, 403 for a route of another role, or a
 * list without its rows. Never data.
 *
 * Demo packages: PKG-1 has contractor1, engineer1, engineer2 and pm; PKG-2 has contractor2,
 * engineer1 and pm.
 */
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { db } from '../../src/db/knex.js';
import { seedDatabase } from '../../src/db/seedHelpers.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const app = createApp();
const ERROR_KEYS = ['code', 'details', 'message'];

/** Logs a demo user in and returns functions that send requests as that user. */
async function logIn(login) {
  const { body } = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: `${login}@demo.com`, password: 'demo123' });
  const authorization = `Bearer ${body.accessToken}`;
  return {
    user: body.user,
    get: (path) => request(app).get(`/api/v1${path}`).set('Authorization', authorization),
    post: (path, data) =>
      request(app).post(`/api/v1${path}`).set('Authorization', authorization).send(data),
  };
}

/** Ids that belong to one package: the package, an RFI, a file and the stretch of the RFI. */
async function foreignIds(packageCode) {
  const pkg = await db('packages').where({ code: packageCode }).first();
  const rfi = await db('rfis')
    .join('layers', 'layers.id', 'rfis.layer_id')
    .where({ package_id: pkg.id })
    .whereNotNull('rfi_no')
    .first('rfis.id', 'rfis.ch_from', 'layers.code as layer');
  const [file] = await db('rfi_attachments')
    .insert({
      rfi_id: rfi.id,
      original_name: 'secret.pdf',
      stored_name: `${rfi.id}-secret.pdf`,
      mime: 'application/pdf',
      size_bytes: 10,
      uploaded_by: (await db('users').first('id')).id,
    })
    .returning('id');
  return { pkg, rfi, fileId: file.id };
}

/** The GET routes that take ids or a package, with the ids of the other package. */
function routesFor({ pkg, rfi, fileId }) {
  const stretch = `layer=${rfi.layer}&from=0+000&to=20+000`;
  return [
    `/packages/${pkg.id}`,
    `/packages/${pkg.id}/progress`,
    `/packages/${pkg.id}/strip`,
    `/packages/${pkg.id}/strip/rfis?${stretch}`,
    `/packages/${pkg.id}/planned-vs-actual`,
    `/packages/${pkg.id}/stuck`,
    `/packages/${pkg.id}/summary`,
    `/engineers?packageId=${pkg.id}`,
    `/rfis/${rfi.id}`,
    `/rfis/${rfi.id}/audit`,
    `/rfis/${rfi.id}/attachments`,
    `/attachments/${fileId}/download`,
  ];
}

/** Lists that filter by package: they answer, but without a row of the other package. */
const listsFor = ({ pkg }) => [
  [`/rfis?packageId=${pkg.id}`, (body) => body.items],
  ['/rfis?pageSize=100', (body) => body.items.filter((row) => row.package.id === pkg.id)],
  ['/packages', (body) => body.items.filter((row) => row.id === pkg.id)],
  ['/me', (body) => body.packages.filter((row) => row.id === pkg.id)],
];

/** Lists of the management roles. */
const managementListsFor = ({ pkg }) => [
  [`/plans?packageId=${pkg.id}`, (body) => body.items],
  ['/plans', (body) => body.items.filter((row) => row.package.id === pkg.id)],
];

beforeAll(async () => {
  await resetDb();
  await seedDatabase(db);
});
afterAll(closeDb);

describe.each([
  ['contractor2', 'PKG-1'],
  ['engineer2', 'PKG-2'],
  ['contractor1', 'PKG-2'],
])('%s and the data of %s', (login, packageCode) => {
  let session;
  let ids;

  beforeAll(async () => {
    session = await logIn(login);
    ids = await foreignIds(packageCode);
  });

  test('is logged in and does not have the package', () => {
    expect(session.user.packages.map(({ code }) => code)).not.toContain(packageCode);
  });

  test('every GET route with its ids answers 404 or 403, never data', async () => {
    for (const path of routesFor(ids)) {
      const res = await session.get(path);
      const isRoleRefusal = session.user.role === 'CONTRACTOR' && res.status === 403;
      const expected = isRoleRefusal ? [403, 'FORBIDDEN_ROLE'] : [404, 'NOT_FOUND'];
      expect([path, res.status, res.body.code]).toEqual([path, ...expected]);
      expect([path, Object.keys(res.body).sort()]).toEqual([path, ERROR_KEYS]);
    }
  });

  test('lists leave the package out', async () => {
    const lists = [
      ...listsFor(ids),
      ...(session.user.role === 'CONTRACTOR' ? [] : managementListsFor(ids)),
    ];
    for (const [path, rowsOf] of lists) {
      const res = await session.get(path);
      expect([path, res.status]).toEqual([path, 200]);
      expect([path, rowsOf(res.body)]).toEqual([path, []]);
    }
  });

  test('changes to its RFI answer 404 as well', async () => {
    const action = session.user.role === 'ENGINEER' ? 'approve' : 'resubmit';
    const res = await session.post(`/rfis/${ids.rfi.id}/${action}`, { version: 1 });
    expect([res.status, res.body.code]).toEqual([404, 'NOT_FOUND']);
  });
});
