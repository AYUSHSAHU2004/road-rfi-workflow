import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clock } from '../../src/common/clock.js';
import { db } from '../../src/db/knex.js';
import { bearer } from '../helpers/auth.js';
import {
  assignUserToPackage,
  getLayer,
  makePackage,
  makeRfi,
  makeUser,
} from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const app = createApp();

let pkg1;
let pkg2;
let contractor1;
let contractor2;
let engineer;
let admin;

/** Sends a request as a user. */
function call(method, path, user, body) {
  const req = request(app)[method](`/api/v1/rfis${path}`);
  if (user) req.set('Authorization', bearer(user));
  return body === undefined ? req : req.send(body);
}

const list = (user, query = {}) => call('get', '', user).query(query);

const draftInput = (fields) => ({
  packageId: pkg1.id,
  layerCode: 'GSB',
  chFrom: '10+000',
  chTo: '10+500',
  description: 'GSB layer, both sides',
  ...fields,
});

const create = (user, fields) => call('post', '', user, draftInput(fields));

/** Makes every insert into audit_log fail. */
const failOnAudit = () =>
  db.raw(`
    CREATE FUNCTION fail() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'audit is down'; END; $$ LANGUAGE plpgsql;
    CREATE TRIGGER fail BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION fail();`);

/** Makes every change of rfis fail at the commit, after all statements have succeeded. */
const failOnCommit = () =>
  db.raw(`
    CREATE FUNCTION fail() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'commit failed'; END; $$ LANGUAGE plpgsql;
    CREATE CONSTRAINT TRIGGER fail AFTER INSERT OR UPDATE OR DELETE ON rfis
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail();`);

/** Reads the audit rows of an RFI directly, oldest first. */
const auditRows = (id) =>
  db('audit_log')
    .where({ entity: 'rfi', entity_id: String(id) })
    .orderBy('id');

const errorOf = ({ status, body }) => [status, body.code];
const errorFields = ({ body }) => body.details.fields.map(({ field }) => field);

beforeEach(async () => {
  await resetDb();
  await Promise.all(['GSB', 'WMM'].map(getLayer));
  pkg1 = await makePackage({ code: 'PKG-1' });
  pkg2 = await makePackage({ code: 'PKG-2' });
  contractor1 = await makeUser({ name: 'Suresh', company_id: pkg1.contractor_company_id });
  contractor2 = await makeUser({ company_id: pkg2.contractor_company_id });
  engineer = await makeUser({ name: 'Ravi', role: 'ENGINEER' });
  admin = await makeUser({ role: 'ADMIN' });
  await assignUserToPackage(engineer, pkg1);
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('access', () => {
  test.each([
    ['get', ''],
    ['get', '/1'],
    ['get', '/1/audit'],
    ['post', ''],
    ['put', '/1'],
    ['delete', '/1'],
  ])('%s %s needs a login', async (method, path) => {
    expect(errorOf(await call(method, path))).toEqual([401, 'UNAUTHENTICATED']);
  });

  test.each(['ENGINEER', 'PM', 'ADMIN'])('%s cannot write', async (role) => {
    const user = await makeUser({ role });
    await assignUserToPackage(user, pkg1);
    const draft = await makeRfi({ pkg: pkg1, status: 'DRAFT' });

    const results = await Promise.all([
      create(user),
      call('put', `/${draft.id}`, user, { description: 'x' }),
      call('delete', `/${draft.id}`, user),
    ]);
    expect(results.map(errorOf)).toEqual(Array(3).fill([403, 'FORBIDDEN_ROLE']));
    expect(await db('rfis').count().first()).toEqual({ count: 1 });
  });

  test('another contractor gets 404 for everything, like for an unknown id', async () => {
    const draft = await makeRfi({ pkg: pkg1, status: 'DRAFT' });
    for (const id of [draft.id, 999999]) {
      const results = [
        await call('get', `/${id}`, contractor2),
        await call('get', `/${id}/audit`, contractor2),
        await call('put', `/${id}`, contractor2, { description: 'x' }),
        await call('delete', `/${id}`, contractor2),
      ];
      expect(results.map((res) => [res.status, res.body])).toEqual(
        Array(4).fill([404, { code: 'NOT_FOUND', message: 'Not found', details: {} }]),
      );
    }
    expect((await list(contractor2)).body).toMatchObject({ items: [], total: 0 });
  });

  test('an engineer of another package gets 404', async () => {
    const rfi = await makeRfi({ pkg: pkg2 });
    expect((await call('get', `/${rfi.id}`, engineer)).status).toBe(404);
    expect((await call('get', `/${rfi.id}`, admin)).status).toBe(200);
  });

  test('a bad id is a validation error', async () => {
    expect(errorOf(await call('get', '/abc', engineer))).toEqual([400, 'VALIDATION_ERROR']);
  });
});

describe('POST /rfis', () => {
  test('creates a draft', async () => {
    const now = new Date('2026-03-05T09:00:00Z');
    clock.setNow(now);

    const res = await create(contractor1);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      rfiNo: null,
      revision: 0,
      displayNo: `DRAFT-${res.body.id}`,
      status: 'DRAFT',
      chFrom: 10000,
      chTo: 10500,
      chFromLabel: '10+000',
      chToLabel: '10+500',
      lengthM: 500,
      package: { id: pkg1.id, code: 'PKG-1' },
      layer: { code: 'GSB', name: 'Granular Sub-Base', seq: 3 },
      description: 'GSB layer, both sides',
      raisedBy: { id: contractor1.id, name: 'Suresh' },
      assignedEngineer: null,
      decidedBy: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      submittedAt: null,
      scheduledAt: null,
      inspectedAt: null,
      decidedAt: null,
      scheduleNote: null,
      inspectionNotes: null,
      decisionRemarks: null,
      rejectReason: null,
      parentRfiId: null,
      actionNeeded: false,
      overdue: false,
      atRisk: false,
      atRiskReason: null,
      atRiskSince: null,
      revokedAt: null,
      revokedBy: null,
      revokeReason: null,
      labTestRef: null,
      version: 1,
    });
  });

  test('writes one CREATE audit row with the whole row', async () => {
    const res = await create(contractor1).set('X-Request-Id', 'req-7');

    const rows = await auditRows(res.body.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'CREATE',
      field: null,
      old_value: null,
      actor_id: contractor1.id,
      request_id: 'req-7',
      new_value: { id: res.body.id, status: 'DRAFT', ch_from: 10000, package_id: pkg1.id },
    });
  });

  test('saves neither the RFI nor the audit row when the audit fails', async () => {
    await failOnAudit();

    expect(errorOf(await create(contractor1))).toEqual([500, 'INTERNAL_ERROR']);

    expect(await db('rfis').count().first()).toEqual({ count: 0 });
    expect(await db('audit_log').count().first()).toEqual({ count: 0 });
  });

  test('saves neither the RFI nor the audit row when the commit fails', async () => {
    await failOnCommit();

    expect(errorOf(await create(contractor1))).toEqual([500, 'INTERNAL_ERROR']);

    expect(await db('rfis').count().first()).toEqual({ count: 0 });
    expect(await db('audit_log').count().first()).toEqual({ count: 0 });
  });

  test('allows drafts that overlap other RFIs or have no layer below', async () => {
    await makeRfi({ pkg: pkg1, from: '10+000', to: '10+500' });
    expect((await create(contractor1)).status).toBe(201);
    expect((await create(contractor1, { layerCode: 'WMM' })).status).toBe(201);
  });

  test.each([
    ['chFrom', { chFrom: '10+5000' }],
    ['chTo', { chTo: 'abc' }],
    ['chTo', { chTo: 10500 }],
    ['chTo', { chFrom: '10+500', chTo: '10+500' }],
    ['chTo', { chFrom: '10+500', chTo: '10+000' }],
    ['packageId', { packageId: '1' }],
    ['packageId', { packageId: -1 }],
    ['layerCode', { layerCode: ' ' }],
    ['description', { description: '  ' }],
    ['description', { description: 'x'.repeat(2001) }],
    ['description', { description: undefined }],
  ])('names the invalid field %s: %j', async (field, fields) => {
    const res = await create(contractor1, fields);
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(errorFields(res)).toEqual([field]);
  });

  test('names every invalid field', async () => {
    const res = await create(contractor1, { chFrom: 'x', chTo: 'y', description: '' });
    expect(errorFields(res).sort()).toEqual(['chFrom', 'chTo', 'description']);
  });

  test('refuses a character that cannot be stored', async () => {
    const res = await create(contractor1, { description: 'a\u0000b' });
    expect(errorOf(res)).toEqual([400, 'INVALID_TEXT']);
  });

  test('refuses an unknown layer', async () => {
    const res = await create(contractor1, { layerCode: 'XYZ' });
    expect(errorOf(res)).toEqual([400, 'UNKNOWN_LAYER']);
    expect(res.body.message).toBe('Unknown layer "XYZ"');
  });

  test.each([
    ['of another contractor', () => pkg2.id],
    ['that does not exist', () => 999999],
  ])('answers 404 for a package %s', async (_name, packageId) => {
    const res = await create(contractor1, { packageId: packageId() });
    expect(errorOf(res)).toEqual([404, 'NOT_FOUND']);
  });

  test('refuses a range outside the package', async () => {
    const res = await create(contractor1, { chFrom: '10+000', chTo: '21+000' });
    expect(errorOf(res)).toEqual([422, 'OUT_OF_PACKAGE']);
    expect(res.body.message).toBe('10+000 to 21+000 is outside PKG-1 (0+000 to 20+000)');
  });

  test('allows the whole package', async () => {
    const res = await create(contractor1, { chFrom: '0+000', chTo: '20+000' });
    expect(res.status).toBe(201);
  });
});

describe('PUT /rfis/:id', () => {
  const update = (id, body, user = contractor1) => call('put', `/${id}`, user, body);

  test('changes the given fields and audits each of them', async () => {
    const { body: draft } = await create(contractor1);
    const later = new Date('2030-01-01T00:00:00Z');
    clock.setNow(later);

    const header = bearer(contractor1);
    const res = await call('put', `/${draft.id}`, null, {
      layerCode: 'WMM',
      chTo: '11+000',
      description: draft.description,
    }).set('Authorization', header);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      layer: { code: 'WMM' },
      chFrom: 10000,
      chToLabel: '11+000',
      description: draft.description,
      version: 2,
      updatedAt: later.toISOString(),
      createdAt: draft.createdAt,
    });

    const rows = (await auditRows(draft.id)).filter((row) => row.action === 'UPDATE');
    expect(rows.map((row) => [row.field, row.old_value, row.new_value])).toEqual([
      ['layer_id', (await getLayer('GSB')).id, (await getLayer('WMM')).id],
      ['ch_to', 10500, 11000],
    ]);
    expect(rows.every((row) => row.actor_id === contractor1.id)).toBe(true);
  });

  test('changes nothing when the values are the same', async () => {
    const { body: draft } = await create(contractor1);
    const res = await update(draft.id, { chFrom: '10+000', description: draft.description });

    expect(res.body).toEqual(draft);
    expect(await auditRows(draft.id)).toHaveLength(1);
  });

  test('a colleague of the same company may edit', async () => {
    const { body: draft } = await create(contractor1);
    const colleague = await makeUser({ company_id: contractor1.company_id });
    const res = await update(draft.id, { description: 'Edited' }, colleague);

    expect(res.body).toMatchObject({ description: 'Edited', raisedBy: { name: 'Suresh' } });
  });

  test('saves nothing when the audit fails', async () => {
    const { body: draft } = await create(contractor1);
    await failOnAudit();

    expect((await update(draft.id, { description: 'Edited' })).status).toBe(500);
    expect((await call('delete', `/${draft.id}`, contractor1)).status).toBe(500);
    expect((await call('get', `/${draft.id}`, contractor1)).body).toMatchObject(draft);
  });

  test('writes no audit rows when the commit of an edit or deletion fails', async () => {
    const { body: draft } = await create(contractor1);
    await failOnCommit();

    expect((await update(draft.id, { description: 'Edited' })).status).toBe(500);
    expect((await call('delete', `/${draft.id}`, contractor1)).status).toBe(500);
    expect((await auditRows(draft.id)).map((row) => row.action)).toEqual(['CREATE']);
  });

  test.each(['SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'REJECTED', 'PARTLY_APPROVED'])(
    'refuses to edit or delete a %s RFI',
    async (status) => {
      const rfi = await makeRfi({ pkg: pkg1, status });
      const results = [
        await update(rfi.id, { description: 'x' }),
        await call('delete', `/${rfi.id}`, contractor1),
      ];
      expect(results.map(errorOf)).toEqual(Array(2).fill([409, 'NOT_EDITABLE']));
      expect(results[0].body.message).toBe('Only drafts can be edited');
      expect(await db('rfis').where({ id: rfi.id }).first()).toEqual(rfi);
    },
  );

  test.each([
    ['nothing', {}],
    ['unknown fields only', { status: 'APPROVED' }],
  ])('refuses %s', async (_name, body) => {
    const { body: draft } = await create(contractor1);
    expect(errorOf(await update(draft.id, body))).toEqual([400, 'VALIDATION_ERROR']);
  });

  test('refuses one end that does not fit the stored other end', async () => {
    const { body: draft } = await create(contractor1);
    for (const body of [{ chTo: '10+000' }, { chFrom: '10+500' }]) {
      const res = await update(draft.id, body);
      expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
      expect(errorFields(res)).toEqual(['chTo']);
    }
  });

  test('checks package, layer and range like a new draft', async () => {
    const { body: draft } = await create(contractor1);
    const results = [
      await update(draft.id, { packageId: pkg2.id }),
      await update(draft.id, { layerCode: 'XYZ' }),
      await update(draft.id, { chTo: '20+001' }),
    ];
    expect(results.map(errorOf)).toEqual([
      [404, 'NOT_FOUND'],
      [400, 'UNKNOWN_LAYER'],
      [422, 'OUT_OF_PACKAGE'],
    ]);
    expect(await auditRows(draft.id)).toHaveLength(1);
  });

  test('refuses fields that clients may not set, and changes nothing (Phase 24)', async () => {
    const { body: draft } = await create(contractor1);
    const res = await update(draft.id, { description: 'x', status: 'APPROVED', version: 99 });
    expect([res.status, res.body.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect(res.body.details.fields).toEqual([
      { field: 'status', message: 'is not a known field' },
      { field: 'version', message: 'is not a known field' },
    ]);
    const { body } = await call('get', `/${draft.id}`, contractor1);
    expect(body).toMatchObject({ status: 'DRAFT', version: 1, description: draft.description });
  });
});

describe('DELETE /rfis/:id', () => {
  test('deletes a draft and keeps the old row in the audit log', async () => {
    const { body: draft } = await create(contractor1);

    const res = await call('delete', `/${draft.id}`, contractor1);

    expect(res.status).toBe(204);
    expect((await call('get', `/${draft.id}`, contractor1)).status).toBe(404);
    const [, deletion] = await auditRows(draft.id);
    expect(deletion).toMatchObject({
      action: 'DELETE',
      new_value: null,
      old_value: { id: draft.id, description: draft.description },
      actor_id: contractor1.id,
    });
  });

  test('deleting twice answers 404', async () => {
    const { body: draft } = await create(contractor1);
    await call('delete', `/${draft.id}`, contractor1);
    expect((await call('delete', `/${draft.id}`, contractor1)).status).toBe(404);
  });
});

describe('GET /rfis/:id', () => {
  test('includes all revisions and the parent', async () => {
    const no = { pkg: pkg1, rfi_no: 'PKG-1/GSB/0042' };
    const first = await makeRfi({ ...no, status: 'REJECTED', reject_reason: 'Too thin' });
    const second = await makeRfi({ ...no, revision: 1, parent_rfi_id: first.id });

    const { body } = await call('get', `/${second.id}`, engineer);

    expect(body).toMatchObject({ displayNo: 'PKG-1/GSB/0042/R1', parentRfiId: first.id });
    expect(body.revisionChain.map((rfi) => [rfi.displayNo, rfi.status])).toEqual([
      ['PKG-1/GSB/0042', 'REJECTED'],
      ['PKG-1/GSB/0042/R1', 'SUBMITTED'],
    ]);
    expect(body.parent).toEqual({
      id: first.id,
      rfiNo: 'PKG-1/GSB/0042',
      revision: 0,
      displayNo: 'PKG-1/GSB/0042',
      status: 'REJECTED',
      chFrom: 10000,
      chTo: 10500,
      chFromLabel: '10+000',
      chToLabel: '10+500',
      lengthM: 500,
    });
  });

  test('a draft has no revisions and no parent', async () => {
    const draft = await makeRfi({ pkg: pkg1, status: 'DRAFT' });
    await makeRfi({ pkg: pkg1, status: 'DRAFT' });
    const { body } = await call('get', `/${draft.id}`, contractor1);
    expect(body).toMatchObject({ revisionChain: [], parent: null });
  });

  test('names the engineer and who decided', async () => {
    const rfi = await makeRfi({
      pkg: pkg1,
      status: 'APPROVED',
      assigned_engineer_id: engineer.id,
      decided_by: engineer.id,
      decided_at: new Date('2026-03-05T09:00:00Z'),
    });
    const { body } = await call('get', `/${rfi.id}`, contractor1);
    expect(body).toMatchObject({
      assignedEngineer: { id: engineer.id, name: 'Ravi' },
      decidedBy: { id: engineer.id, name: 'Ravi' },
      decidedAt: '2026-03-05T09:00:00.000Z',
    });
  });
});

describe('GET /rfis', () => {
  const day = (number) => new Date(Date.UTC(2026, 0, number));
  const labels = ({ body }) =>
    body.items.map((rfi) => `${rfi.layer.code} ${rfi.chFromLabel} ${rfi.status}`);

  beforeEach(async () => {
    const rows = [
      { pkg: pkg1, layer: 'GSB', from: '0+000', to: '1+000', status: 'APPROVED', day: 1 },
      { pkg: pkg1, layer: 'GSB', from: '1+000', to: '2+000', status: 'SUBMITTED', day: 3 },
      { pkg: pkg1, layer: 'WMM', from: '0+000', to: '0+500', status: 'REJECTED', day: 2 },
      { pkg: pkg1, layer: 'WMM', from: '0+000', to: '0+500', status: 'DRAFT' },
      { pkg: pkg2, layer: 'GSB', from: '0+000', to: '1+000', status: 'SUBMITTED', day: 4 },
    ];
    for (const { day: number, ...row } of rows) {
      await makeRfi({ ...row, submitted_at: number ? day(number) : null });
    }
  });

  test('is scoped to the visible packages, newest submission first, drafts last', async () => {
    const expected = ['GSB 1+000 SUBMITTED', 'WMM 0+000 REJECTED', 'GSB 0+000 APPROVED'];
    expected.push('WMM 0+000 DRAFT');
    expect(labels(await list(contractor1))).toEqual(expected);
    expect(labels(await list(engineer))).toEqual(expected);
    expect((await list(contractor2)).body.total).toBe(1);
    expect((await list(admin)).body.total).toBe(5);
    expect((await list(await makeUser({ role: 'PM' }))).body.total).toBe(0);
  });

  test.each([
    [{ layerCode: 'GSB' }, 2],
    [{ layerCode: 'NOPE' }, 0],
    [{ status: 'SUBMITTED' }, 1],
    [{ status: 'SUBMITTED, REJECTED' }, 2],
    [{ status: 'DRAFT', layerCode: 'WMM' }, 1],
    [{ from: '0+500', to: '1+000' }, 1],
    [{ from: '0+999', to: '1+001' }, 2],
    [{ from: '1+000' }, 1],
    [{ to: '1+000' }, 3],
    [{ from: '2+000' }, 0],
  ])('filter %j finds %i', async (query, total) => {
    const { body } = await list(contractor1, query);
    expect(body.total).toBe(total);
    expect(body.items).toHaveLength(total);
  });

  test('filters by package without widening the scope', async () => {
    expect((await list(admin, { packageId: pkg2.id })).body.total).toBe(1);
    expect((await list(contractor1, { packageId: pkg2.id })).body).toMatchObject({
      items: [],
      total: 0,
    });
  });

  test('accepts an unencoded + in the URL', async () => {
    const res = await call('get', '?from=1+000', contractor1);
    expect(labels(res)).toEqual(['GSB 1+000 SUBMITTED']);
  });

  test('searches the number people see', async () => {
    await makeRfi({ pkg: pkg1, rfi_no: 'PKG-1/GSB/0042', revision: 1, status: 'REJECTED' });
    const draft = await makeRfi({ pkg: pkg1, status: 'DRAFT' });
    const total = async (q) => (await list(contractor1, { q })).body.total;

    expect(await total('gsb/0042')).toBe(1);
    expect(await total('0042/R1')).toBe(1);
    expect(await total(`draft-${draft.id}`)).toBe(1);
    expect(await total('%')).toBe(0);
    expect(await total('_')).toBe(0);
    expect(await total("'; drop table rfis; --")).toBe(0);
    expect(await total('')).toBe(6);
  });

  test('pages through the results without gaps or repeats', async () => {
    const pages = await Promise.all(
      [1, 2, 3].map((page) => list(contractor1, { page, pageSize: 3, sort: 'status:asc' })),
    );
    expect(pages.map(({ body }) => [body.page, body.pageSize, body.total])).toEqual([
      [1, 3, 4],
      [2, 3, 4],
      [3, 3, 4],
    ]);
    expect(pages.map(({ body }) => body.items.length)).toEqual([3, 1, 0]);
    const ids = pages.flatMap(({ body }) => body.items.map((rfi) => rfi.id));
    expect(new Set(ids).size).toBe(4);
  });

  test('sorts by the given column', async () => {
    const asc = labels(await list(contractor1, { sort: 'ch_from:asc', layerCode: 'GSB' }));
    const desc = labels(await list(contractor1, { sort: 'ch_from:desc', layerCode: 'GSB' }));
    expect(asc).toEqual(['GSB 0+000 APPROVED', 'GSB 1+000 SUBMITTED']);
    expect(desc).toEqual([...asc].reverse());
  });

  test('tells which rejected RFIs need action and can list them first', async () => {
    const resubmitted = await makeRfi({
      pkg: pkg1,
      from: '5+000',
      to: '6+000',
      status: 'REJECTED',
      rfi_no: 'PKG-1/GSB/0042',
      submitted_at: day(20),
    });
    await makeRfi({
      pkg: pkg1,
      from: '5+000',
      to: '6+000',
      status: 'DRAFT',
      rfi_no: 'PKG-1/GSB/0042',
      revision: 1,
      parent_rfi_id: resubmitted.id,
    });

    const { body } = await list(contractor1, { sort: 'action_needed:desc' });

    const show = (rfi) => `${rfi.layer.code} ${rfi.chFromLabel} ${rfi.status} ${rfi.actionNeeded}`;
    expect(body.items.map(show)).toEqual([
      'WMM 0+000 REJECTED true',
      'GSB 5+000 REJECTED false',
      'GSB 1+000 SUBMITTED false',
      'GSB 0+000 APPROVED false',
      'GSB 5+000 DRAFT false',
      'WMM 0+000 DRAFT false',
    ]);
  });

  test('tells which RFIs wait too long for their inspection and can list them first', async () => {
    clock.setNow(new Date(Date.UTC(2026, 0, 5)));
    const scheduled = { status: 'SCHEDULED', assigned_engineer_id: engineer.id };
    await makeRfi({ pkg: pkg1, from: '3+000', to: '4+000', ...scheduled, submitted_at: day(2) });
    await makeRfi({ pkg: pkg1, from: '4+000', to: '5+000', ...scheduled, submitted_at: day(4) });
    await makeRfi({
      pkg: pkg1,
      from: '5+000',
      to: '6+000',
      status: 'INSPECTED',
      submitted_at: day(1),
    });

    const { body } = await list(engineer, { sort: 'overdue:desc' });

    const show = (rfi) => `${rfi.layer.code} ${rfi.chFromLabel} ${rfi.status} ${rfi.overdue}`;
    expect(body.items.map(show)).toEqual([
      'GSB 3+000 SCHEDULED true',
      'GSB 1+000 SUBMITTED true',
      'GSB 0+000 APPROVED false',
      'GSB 5+000 INSPECTED false',
      'WMM 0+000 REJECTED false',
      'GSB 4+000 SCHEDULED false',
      'WMM 0+000 DRAFT false',
    ]);
  });

  test('an RFI is overdue exactly WAITING_HOURS after its submit', async () => {
    const rfi = await makeRfi({ pkg: pkg1, from: '3+000', to: '4+000', submitted_at: day(2) });
    const overdueAt = async (date) => {
      clock.setNow(date);
      return (await call('get', `/${rfi.id}`, engineer)).body.overdue;
    };
    expect(await overdueAt(new Date(day(4).getTime() - 1))).toBe(false);
    expect(await overdueAt(day(4))).toBe(true);
  });

  test('assignedTo=me keeps the RFIs of the engineer who asks', async () => {
    const other = await makeUser({ name: 'Anita', role: 'ENGINEER' });
    await assignUserToPackage(other, pkg1);
    const assigned = { status: 'SCHEDULED', submitted_at: day(2) };
    await makeRfi({
      pkg: pkg1,
      from: '3+000',
      to: '4+000',
      ...assigned,
      assigned_engineer_id: engineer.id,
    });
    await makeRfi({
      pkg: pkg1,
      from: '4+000',
      to: '5+000',
      ...assigned,
      assigned_engineer_id: other.id,
    });

    expect(labels(await list(engineer, { assignedTo: 'me' }))).toEqual(['GSB 3+000 SCHEDULED']);
    expect(labels(await list(other, { assignedTo: 'me' }))).toEqual(['GSB 4+000 SCHEDULED']);
    expect((await list(contractor1, { assignedTo: 'me' })).body.total).toBe(0);
    const res = await list(engineer, { assignedTo: 'someone' });
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
  });

  test('uses pages of 20 by default', async () => {
    expect((await list(contractor1)).body).toMatchObject({ page: 1, pageSize: 20, total: 4 });
  });

  test.each([
    [{ status: 'NOPE' }, 'status.0'],
    [{ from: '5+00' }, 'from'],
    [{ from: '2+000', to: '1+000' }, 'to'],
    [{ page: 0 }, 'page'],
    [{ pageSize: 101 }, 'pageSize'],
    [{ sort: 'password_hash:asc' }, 'sort'],
    [{ packageId: 'x' }, 'packageId'],
  ])('refuses %j', async (query, field) => {
    const res = await list(contractor1, query);
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(errorFields(res)).toEqual([field]);
  });
});

describe('GET /rfis/:id/audit', () => {
  test('returns the changes newest first with the names of the actors', async () => {
    const { body: draft } = await create(contractor1);
    const colleague = await makeUser({ name: 'Meena', company_id: contractor1.company_id });
    await call('put', `/${draft.id}`, colleague, { chFrom: '10+100', description: 'Edited' });

    const { body } = await call('get', `/${draft.id}/audit`, engineer);

    expect(body.items.map((item) => [item.action, item.field, item.actor.name])).toEqual([
      ['UPDATE', 'description', 'Meena'],
      ['UPDATE', 'ch_from', 'Meena'],
      ['CREATE', null, 'Suresh'],
    ]);
    expect(body.items[1]).toMatchObject({ oldValue: 10000, newValue: 10100 });
  });

  test('does not mix in other records', async () => {
    const { body: first } = await create(contractor1);
    await create(contractor1);
    await db('audit_log').insert({
      entity: 'user',
      entity_id: String(first.id),
      action: 'LOGIN',
    });
    const { body } = await call('get', `/${first.id}/audit`, contractor1);
    expect(body.items).toHaveLength(1);
  });
});

test('two edits at the same time are applied one after the other', async () => {
  const { body: draft } = await create(contractor1);
  await Promise.all([
    call('put', `/${draft.id}`, contractor1, { description: 'A' }),
    call('put', `/${draft.id}`, contractor1, { chTo: '10+800' }),
  ]);
  const { body } = await call('get', `/${draft.id}`, contractor1);
  expect(body).toMatchObject({ description: 'A', chTo: 10800, version: 3 });
});
