import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clock } from '../../src/common/clock.js';
import { db } from '../../src/db/knex.js';
import { UPLOAD_DIR } from '../../src/modules/attachments/storage.js';
import { bearer } from '../helpers/auth.js';
import { assignUserToPackage, makePackage, makeRfi, makeUser } from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const NOW = new Date('2026-12-01T08:32:00Z');
const MB = 1024 * 1024;
const UUID_NAME = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|pdf|jpe?g)$/;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from('fake image')]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('fake photo')]);
const PDF = Buffer.from('%PDF-1.7 fake report');

const png = (name = 'photo.png') => [PNG, { filename: name, contentType: 'image/png' }];
const pdf = (name = 'report.pdf') => [PDF, { filename: name, contentType: 'application/pdf' }];

const app = createApp();

let pkg;
let contractor;
let contractor2;
let ravi;
let anita;

/** Uploads files, each given as [content, { filename, contentType }]. */
function upload(rfi, user, ...files) {
  const req = request(app)
    .post(`/api/v1/rfis/${rfi.id}/attachments`)
    .set('Authorization', bearer(user));
  files.forEach(([content, options]) => req.attach('files', content, options));
  return req;
}

const call = (method, path, user) =>
  request(app)[method](`/api/v1${path}`).set('Authorization', bearer(user));
const list = (rfi, user) => call('get', `/rfis/${rfi.id}/attachments`, user);
const download = (id, user) => call('get', `/attachments/${id}/download`, user).buffer(true);
const remove = (id, user) => call('delete', `/attachments/${id}`, user);

/** Uploads one PNG and returns its id. */
async function uploadOne(rfi, user = contractor) {
  const { body } = await upload(rfi, user, png());
  return body.items[0].id;
}

const make = (status, fields) =>
  makeRfi({
    pkg,
    raisedBy: contractor,
    status,
    assigned_engineer_id: ['DRAFT', 'SUBMITTED'].includes(status) ? null : ravi.id,
    ...fields,
  });

const storedFiles = () => readdir(UPLOAD_DIR).catch(() => []);
const countRows = async () => (await db('rfi_attachments').count().first()).count;
const auditRows = (id) =>
  db('audit_log')
    .where({ entity: 'rfi', entity_id: String(id) })
    .orderBy('id');
const errorOf = ({ status, body }) => [status, body.code];

beforeEach(async () => {
  await resetDb();
  await rm(UPLOAD_DIR, { recursive: true, force: true });
  clock.setNow(NOW);
  pkg = await makePackage({ code: 'PKG-1' });
  contractor = await makeUser({ name: 'Suresh', company_id: pkg.contractor_company_id });
  contractor2 = await makeUser();
  ravi = await makeUser({ name: 'Ravi Kumar', role: 'ENGINEER' });
  anita = await makeUser({ role: 'ENGINEER' });
  await Promise.all([ravi, anita].map((user) => assignUserToPackage(user, pkg)));
});

afterEach(() => clock.reset());
afterAll(async () => {
  await rm(UPLOAD_DIR, { recursive: true, force: true });
  await closeDb();
});

describe('upload', () => {
  test('stores a PNG and a PDF and lists them', async () => {
    const rfi = await make('DRAFT');
    const res = await upload(rfi, contractor, png(), pdf());

    expect(res.status).toBe(201);
    const expected = [
      {
        id: expect.any(Number),
        originalName: 'photo.png',
        mime: 'image/png',
        sizeBytes: PNG.length,
        uploadedBy: { id: contractor.id, name: 'Suresh' },
        uploadedAt: NOW.toISOString(),
      },
      expect.objectContaining({ originalName: 'report.pdf', mime: 'application/pdf' }),
    ];
    expect(res.body).toEqual({ items: expected });
    expect((await list(rfi, contractor)).body).toEqual({ items: expected, canUpload: true });
  });

  test('stores the files under random names', async () => {
    const rfi = await make('DRAFT');
    await upload(rfi, contractor, png('../../evil.png'), pdf('A.PDF'));

    const names = await storedFiles();
    expect(names).toHaveLength(2);
    names.forEach((name) => expect(name).toMatch(UUID_NAME));
    expect((await db('rfi_attachments').pluck('stored_name')).sort()).toEqual(names.sort());
    expect(await db('rfi_attachments').pluck('original_name')).toEqual(['evil.png', 'A.PDF']);
  });

  test('accepts a JPEG', async () => {
    const rfi = await make('DRAFT');
    const jpeg = [JPEG, { filename: 'site.JPG', contentType: 'image/jpeg' }];
    expect((await upload(rfi, contractor, jpeg)).status).toBe(201);
  });

  test('audits each file in the trail of the RFI', async () => {
    const rfi = await make('DRAFT');
    const { body } = await upload(rfi, contractor, png(), pdf());

    const rows = await auditRows(rfi.id);
    expect(rows.map((row) => [row.action, row.field, row.actor_id])).toEqual(
      Array(2).fill(['CREATE', 'attachment', contractor.id]),
    );
    expect(rows[0].new_value).toEqual({
      id: body.items[0].id,
      originalName: 'photo.png',
      mime: 'image/png',
      sizeBytes: PNG.length,
    });
  });

  test.each([
    [
      'an .exe',
      [Buffer.from('MZ'), { filename: 'a.exe', contentType: 'application/x-msdownload' }],
    ],
    ['a text file', [Buffer.from('hi'), { filename: 'a.txt', contentType: 'text/plain' }]],
    ['an SVG', [Buffer.from('<svg/>'), { filename: 'a.svg', contentType: 'image/svg+xml' }]],
    ['an .exe that claims to be a PNG', [PNG, { filename: 'a.exe', contentType: 'image/png' }]],
    ['a renamed .exe', [Buffer.from('MZ..'), { filename: 'a.png', contentType: 'image/png' }]],
    ['HTML named PDF', [Buffer.from('<p>'), { filename: 'a.pdf', contentType: 'application/pdf' }]],
    ['an empty file', [Buffer.alloc(0), { filename: 'a.png', contentType: 'image/png' }]],
  ])('refuses %s and keeps nothing', async (_name, file) => {
    const rfi = await make('DRAFT');
    const res = await upload(rfi, contractor, png(), file);

    expect(errorOf(res)).toEqual([400, 'FILE_TYPE']);
    expect(res.body.message).toContain(file[1].filename);
    expect(await storedFiles()).toEqual([]);
    expect(await countRows()).toBe(0);
  });

  test('accepts 10 MB and refuses one byte more', async () => {
    const rfi = await make('DRAFT');
    const ofSize = (size) => [
      Buffer.concat([PNG, Buffer.alloc(size - PNG.length)]),
      { filename: 'big.png', contentType: 'image/png' },
    ];

    const tooLarge = await upload(rfi, contractor, ofSize(10 * MB + 1));
    expect(errorOf(tooLarge)).toEqual([413, 'FILE_TOO_LARGE']);
    expect(tooLarge.body.message).toBe('A file may have at most 10 MB');
    expect(await storedFiles()).toEqual([]);

    expect((await upload(rfi, contractor, ofSize(10 * MB))).status).toBe(201);
  });

  test('accepts 5 files and refuses a sixth', async () => {
    const rfi = await make('DRAFT');
    const six = await upload(rfi, contractor, ...Array(6).fill(png()));
    expect(errorOf(six)).toEqual([400, 'INVALID_UPLOAD']);
    expect(await storedFiles()).toEqual([]);

    expect((await upload(rfi, contractor, ...Array(5).fill(png()))).body.items).toHaveLength(5);
  });

  test('refuses no files, another field, JSON and a broken body', async () => {
    const rfi = await make('DRAFT');
    const post = () => call('post', `/rfis/${rfi.id}/attachments`, contractor);
    const results = [
      await post().field('note', 'x'),
      await post().attach('other', PNG, { filename: 'a.png', contentType: 'image/png' }),
      await post().send({ files: [] }),
      await post().set('Content-Type', 'multipart/form-data; boundary=x').send('--x\r\nbroken'),
      await post().set('Content-Type', 'multipart/form-data').send('x'),
    ];
    expect(results.map(errorOf)).toEqual([
      [400, 'NO_FILES'],
      [400, 'INVALID_UPLOAD'],
      [400, 'NO_FILES'],
      [400, 'INVALID_UPLOAD'],
      [400, 'INVALID_UPLOAD'],
    ]);
    expect(await storedFiles()).toEqual([]);
  });

  test('removes the files when saving the rows fails', async () => {
    const rfi = await make('DRAFT');
    await db.raw(`
      CREATE FUNCTION fail() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'audit is down'; END; $$ LANGUAGE plpgsql;
      CREATE TRIGGER fail BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail();`);

    expect((await upload(rfi, contractor, png(), pdf())).status).toBe(500);

    expect(await storedFiles()).toEqual([]);
    expect(await countRows()).toBe(0);
  });

  test('an RFI has at most 20 files; files over the limit are refused and not kept', async () => {
    const rfi = await make('DRAFT');
    const rows = Array.from({ length: 19 }, (_, i) => ({
      rfi_id: rfi.id,
      original_name: `old-${i}.png`,
      stored_name: `old-${i}.png`,
      mime: 'image/png',
      size_bytes: 10,
      uploaded_by: contractor.id,
    }));
    await db('rfi_attachments').insert(rows);

    const res = await upload(rfi, contractor, png('a.png'), png('b.png'));
    expect(errorOf(res)).toEqual([422, 'TOO_MANY_FILES']);
    expect(res.body.message).toBe('An RFI can have at most 20 files; 1 more can be added');
    expect(await storedFiles()).toEqual([]);
    expect((await upload(rfi, contractor, png())).status).toBe(201);
    expect(await countRows()).toBe(20);
  });
});

describe('who may upload', () => {
  const ALLOWED = {
    contractor: ['DRAFT', 'SUBMITTED'],
    ravi: ['SCHEDULED', 'INSPECTED'],
  };
  const STATUSES = [
    'DRAFT',
    'SUBMITTED',
    'SCHEDULED',
    'INSPECTED',
    'APPROVED',
    'REJECTED',
    'PARTLY_APPROVED',
  ];

  test.each(STATUSES)('%s', async (status) => {
    const rfi = await make(status);
    for (const [name, user] of Object.entries({ contractor, ravi })) {
      const isAllowed = ALLOWED[name].includes(status);
      const res = await upload(rfi, user, png());
      expect([name, ...errorOf(res)]).toEqual(
        isAllowed ? [name, 201, undefined] : [name, 409, 'ATTACHMENTS_CLOSED'],
      );
      expect((await list(rfi, user)).body.canUpload).toBe(isAllowed);
    }
  });

  test('explains why not', async () => {
    const res = await upload(await make('APPROVED'), ravi, png());
    expect(res.body.message).toBe(
      'ENGINEER can change attachments only while the RFI is SCHEDULED or INSPECTED; it is APPROVED',
    );
  });

  test('refuses an engineer who is not assigned', async () => {
    const res = await upload(await make('INSPECTED'), anita, png());
    expect(errorOf(res)).toEqual([403, 'NOT_ASSIGNED']);
    expect(res.body.message).toBe('This RFI is assigned to Ravi Kumar');
  });

  test.each(['PM', 'ADMIN'])('refuses %s', async (role) => {
    const user = await makeUser({ role });
    await assignUserToPackage(user, pkg);
    const rfi = await make('DRAFT');
    expect(errorOf(await upload(rfi, user, png()))).toEqual([403, 'FORBIDDEN_ROLE']);
    expect((await list(rfi, user)).body.canUpload).toBe(false);
  });

  test('a refused upload is not stored', async () => {
    await upload(await make('APPROVED'), contractor, png());
    expect(await storedFiles()).toEqual([]);
  });
});

describe('visibility', () => {
  test('another contractor gets 404 for everything', async () => {
    const rfi = await make('DRAFT');
    const id = await uploadOne(rfi);
    const results = [
      await list(rfi, contractor2),
      await upload(rfi, contractor2, png()),
      await download(id, contractor2),
      await remove(id, contractor2),
      await download(999999, contractor),
      await remove(999999, contractor),
    ];
    expect(results.map((res) => [res.status, JSON.parse(res.text).code])).toEqual(
      Array(6).fill([404, 'NOT_FOUND']),
    );
    expect(await countRows()).toBe(1);
  });

  test.each([
    ['get', '/rfis/1/attachments'],
    ['post', '/rfis/1/attachments'],
    ['get', '/attachments/1/download'],
    ['delete', '/attachments/1'],
  ])('%s %s needs a login', async (method, path) => {
    const res = await request(app)[method](`/api/v1${path}`);
    expect(errorOf(res)).toEqual([401, 'UNAUTHENTICATED']);
  });

  test('files are not served without the download route', async () => {
    await uploadOne(await make('DRAFT'));
    const [name] = await storedFiles();
    const paths = [`/uploads/${name}`, `/${name}`, `/api/v1/attachments/${name}`];
    for (const path of paths) expect((await request(app).get(path)).status).toBe(404);
  });
});

describe('download', () => {
  test('sends the file inline with its type and name', async () => {
    const rfi = await make('DRAFT');
    const { body } = await upload(rfi, contractor, png(), pdf());

    const image = await download(body.items[0].id, ravi);
    expect(image.status).toBe(200);
    expect(image.body).toEqual(PNG);
    expect(image.headers).toMatchObject({
      'content-type': 'image/png',
      'content-disposition': `inline; filename="photo.png"; filename*=UTF-8''photo.png`,
      'cache-control': 'private, no-cache',
      'x-content-type-options': 'nosniff',
    });

    const report = await download(body.items[1].id, ravi);
    expect(report.headers['content-type']).toBe('application/pdf');
  });

  test.each([
    [
      'रिपोर्ट 1.png',
      `filename="_______ 1.png"; filename*=UTF-8''${encodeURIComponent('रिपोर्ट 1.png')}`,
    ],
    ["it's (1).png", `filename="it's (1).png"; filename*=UTF-8''it%27s%20%281%29.png`],
  ])('keeps the name %s', async (name, disposition) => {
    const { body } = await upload(await make('DRAFT'), contractor, png(name));
    expect(body.items[0].originalName).toBe(name);
    const res = await download(body.items[0].id, contractor);
    expect(res.headers['content-disposition']).toBe(`inline; ${disposition}`);
  });

  test('a file that is gone is a clear 404', async () => {
    const id = await uploadOne(await make('DRAFT'));
    const [name] = await storedFiles();
    await rm(join(UPLOAD_DIR, name));
    const res = await call('get', `/attachments/${id}/download`, contractor);
    expect(errorOf(res)).toEqual([404, 'FILE_MISSING']);
  });
});

describe('delete', () => {
  test('removes row and file, and audits it', async () => {
    const rfi = await make('DRAFT');
    const id = await uploadOne(rfi);

    expect((await remove(id, contractor)).status).toBe(204);

    expect(await countRows()).toBe(0);
    expect(await storedFiles()).toEqual([]);
    const [, deletion] = await auditRows(rfi.id);
    expect(deletion).toMatchObject({
      action: 'DELETE',
      field: 'attachment',
      new_value: null,
      old_value: { id, originalName: 'photo.png' },
      actor_id: contractor.id,
    });
    expect((await remove(id, contractor)).status).toBe(404);
  });

  test('only the uploader may', async () => {
    const colleague = await makeUser({ company_id: contractor.company_id });
    const id = await uploadOne(await make('DRAFT'));
    for (const user of [colleague, ravi]) {
      const res = await remove(id, user);
      expect(errorOf(res)).toEqual([403, 'NOT_UPLOADER']);
      expect(res.body.message).toBe('Only Suresh can delete this file');
    }
    expect(await storedFiles()).toHaveLength(1);
  });

  test('only while the uploader could still add files', async () => {
    const rfi = await make('DRAFT');
    const id = await uploadOne(rfi);
    await db('rfis').where({ id: rfi.id }).update({ status: 'SCHEDULED' });

    expect(errorOf(await remove(id, contractor))).toEqual([409, 'ATTACHMENTS_CLOSED']);
    expect(await storedFiles()).toHaveLength(1);
  });

  test('an engineer may delete their own file until the decision', async () => {
    const rfi = await make('INSPECTED');
    const id = await uploadOne(rfi, ravi);
    expect((await remove(id, ravi)).status).toBe(204);
  });

  test('deleting a draft deletes its attachments', async () => {
    const rfi = await make('DRAFT');
    await upload(rfi, contractor, png(), pdf());

    expect((await call('delete', `/rfis/${rfi.id}`, contractor)).status).toBe(204);

    expect(await countRows()).toBe(0);
    expect(await storedFiles()).toEqual([]);
    expect((await auditRows(rfi.id)).map((row) => `${row.action} ${row.field}`)).toEqual([
      'CREATE attachment',
      'CREATE attachment',
      'DELETE attachment',
      'DELETE attachment',
      'DELETE null',
    ]);
  });
});
