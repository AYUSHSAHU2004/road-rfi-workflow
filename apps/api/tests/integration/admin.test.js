import { LAYERS } from '@rfi/shared';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { db } from '../../src/db/knex.js';
import { bearer } from '../helpers/auth.js';
import {
  assignUserToPackage,
  getLayer,
  makeCompany,
  makePackage,
  makeRfi,
  makeUser,
} from '../helpers/factories.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

let app;
let admin;
let client;
let contractorCompany;

/** Sends a request below /admin, as the admin unless another user is given. */
function call(method, path, body, user = admin) {
  const req = request(app)[method](`/api/v1/admin${path}`);
  req.set('Authorization', bearer(user));
  return body === undefined ? req : req.send(body);
}

const login = (email, password) =>
  request(app).post('/api/v1/auth/login').send({ email, password });

const auditRows = (entity, id) =>
  db('audit_log')
    .where({ entity, entity_id: String(id) })
    .orderBy('id');
const auditChanges = async (entity, id) =>
  (await auditRows(entity, id)).map((row) => [row.action, row.field, row.old_value, row.new_value]);

const errorOf = ({ status, body }) => [status, body.code];
const errorFields = ({ body }) => body.details.fields.map(({ field }) => field);

beforeEach(async () => {
  await resetDb();
  app = createApp();
  client = await makeCompany({ name: 'Client', type: 'CLIENT' });
  contractorCompany = await makeCompany({ name: 'Shree Infra' });
  admin = await makeUser({ name: 'Admin', role: 'ADMIN', company_id: client.id });
});

afterAll(closeDb);

describe('access', () => {
  const ROUTES = [
    ['get', '/companies'],
    ['post', '/companies'],
    ['put', '/companies/1'],
    ['get', '/packages'],
    ['post', '/packages'],
    ['put', '/packages/1'],
    ['get', '/layers'],
    ['post', '/layers'],
    ['put', '/layers/1'],
    ['get', '/users'],
    ['post', '/users'],
    ['put', '/users/1'],
    ['put', '/users/1/packages'],
    ['post', '/users/1/reset-password'],
    ['get', '/audit'],
    ['post', '/reset-demo'],
  ];

  test.each(ROUTES)('%s %s is for admins only', async (method, path) => {
    for (const role of ['CONTRACTOR', 'ENGINEER', 'PM']) {
      const res = await call(method, path, undefined, await makeUser({ role }));
      expect(errorOf(res)).toEqual([403, 'FORBIDDEN_ROLE']);
    }
    expect((await request(app)[method](`/api/v1/admin${path}`)).status).toBe(401);
  });

  test.each(ROUTES.filter(([method]) => method === 'put'))(
    '%s %s of nothing is 404',
    async (_m, path) => {
      const bodies = { companies: { name: 'X' }, packages: { name: 'X' }, layers: { name: 'X' } };
      const body = path.endsWith('/packages') ? { packageIds: [] } : { name: 'X' };
      const [, kind] = path.split('/');
      const res = await call('put', path.replace('1', '999999'), bodies[kind] ?? body);
      expect(errorOf(res)).toEqual([404, 'NOT_FOUND']);
    },
  );
});

describe('companies', () => {
  test('are created, listed and changed, with audit', async () => {
    const created = await call('post', '/companies', {
      name: ' Bharat Roadways ',
      type: 'CONTRACTOR',
    });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      id: expect.any(Number),
      name: 'Bharat Roadways',
      type: 'CONTRACTOR',
    });
    const { id } = created.body;

    const updated = await call('put', `/companies/${id}`, { name: 'Bharat Ltd', type: 'CLIENT' });
    expect(updated.body).toEqual({ id, name: 'Bharat Ltd', type: 'CLIENT' });

    const { body } = await call('get', '/companies');
    expect(body.items.map(({ name }) => name)).toEqual(['Bharat Ltd', 'Client', 'Shree Infra']);
    const [creation, ...changes] = await auditChanges('company', id);
    expect(creation[0]).toBe('CREATE');
    expect(creation[3]).toMatchObject({ name: 'Bharat Roadways', type: 'CONTRACTOR' });
    expect(changes).toEqual([
      ['UPDATE', 'name', 'Bharat Roadways', 'Bharat Ltd'],
      ['UPDATE', 'type', 'CONTRACTOR', 'CLIENT'],
    ]);
  });

  test('the name is unique', async () => {
    const res = await call('post', '/companies', { name: 'Client', type: 'CLIENT' });
    expect(errorOf(res)).toEqual([409, 'DUPLICATE']);
    expect(res.body.message).toBe('A company with this name already exists');
  });

  test('the type is fixed once there are users or packages', async () => {
    await makePackage({ contractor_company_id: contractorCompany.id });
    const results = [
      await call('put', `/companies/${contractorCompany.id}`, { type: 'CLIENT' }),
      await call('put', `/companies/${client.id}`, { type: 'CONTRACTOR' }),
    ];
    expect(results.map(errorOf)).toEqual(Array(2).fill([409, 'COMPANY_IN_USE']));
    const same = await call('put', `/companies/${client.id}`, { type: 'CLIENT', name: 'NHAI' });
    expect(same.status).toBe(200);
  });

  test.each([
    [{ name: '', type: 'CLIENT' }, ['name']],
    [{ name: 'X', type: 'OTHER' }, ['type']],
    [{}, ['name', 'type']],
  ])('refuses %j', async (body, fields) => {
    expect(errorFields(await call('post', '/companies', body))).toEqual(fields);
  });

  test('an update without fields is refused', async () => {
    const res = await call('put', `/companies/${client.id}`, {});
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
  });
});

describe('packages', () => {
  const input = (fields) => ({
    code: 'PKG-9',
    name: 'Section Z',
    startCh: '0+000',
    endCh: '20+000',
    contractorCompanyId: contractorCompany.id,
    ...fields,
  });

  test('are created, listed and changed, with audit', async () => {
    const created = await call('post', '/packages', input());
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      code: 'PKG-9',
      startCh: 0,
      endChLabel: '20+000',
      contractorCompany: { id: contractorCompany.id, name: 'Shree Infra' },
    });
    const { id } = created.body;

    const updated = await call('put', `/packages/${id}`, { name: 'Section Y', endCh: '25+500' });
    expect(updated.body).toMatchObject({ name: 'Section Y', endCh: 25500, endChLabel: '25+500' });
    expect((await call('get', '/packages')).body.items).toEqual([updated.body]);
    expect((await auditChanges('package', id)).slice(1)).toEqual([
      ['UPDATE', 'name', 'Section Z', 'Section Y'],
      ['UPDATE', 'end_ch', 20000, 25500],
    ]);
  });

  test('the code is unique', async () => {
    await makePackage({ code: 'PKG-9' });
    const res = await call('post', '/packages', input());
    expect(errorOf(res)).toEqual([409, 'DUPLICATE']);
    expect(res.body.message).toBe('A package with this code already exists');
  });

  test.each([
    [{ code: 'pkg 9' }, ['code']],
    [{ code: 'PKG/9' }, ['code']],
    [{ startCh: '5' }, ['startCh']],
    [{ startCh: '20+000' }, ['endCh']],
    [{ contractorCompanyId: 'x' }, ['contractorCompanyId']],
  ])('refuses %j', async (fields, expected) => {
    const res = await call('post', '/packages', input(fields));
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(errorFields(res)).toEqual(expected);
  });

  test('the company must be a contractor', async () => {
    const results = [
      await call('post', '/packages', input({ contractorCompanyId: client.id })),
      await call('post', '/packages', input({ contractorCompanyId: 999999 })),
    ];
    expect(results.map(errorOf)).toEqual([
      [422, 'NOT_A_CONTRACTOR'],
      [400, 'UNKNOWN_COMPANY'],
    ]);
  });

  describe('with RFIs', () => {
    let pkg;

    beforeEach(async () => {
      pkg = await makePackage({ code: 'PKG-1', contractor_company_id: contractorCompany.id });
      await makeRfi({ pkg, from: '1+000', to: '2+000', rfi_no: 'PKG-1/GSB/0001' });
      await makeRfi({ pkg, from: '15+000', to: '16+000', status: 'DRAFT' });
    });

    const update = (body) => call('put', `/packages/${pkg.id}`, body);

    test.each([
      [{ startCh: '1+001' }, 'PKG-1/GSB/0001'],
      [{ endCh: '15+999' }, /^DRAFT-\d+$/],
    ])('bounds %j that leave an RFI outside are refused', async (body, displayNo) => {
      const res = await update(body);
      expect(errorOf(res)).toEqual([409, 'RFIS_OUTSIDE']);
      expect(res.body.details.count).toBe(1);
      expect(res.body.details.rfis[0].displayNo).toMatch(displayNo);
      expect(res.body.message).toContain(res.body.details.rfis[0].displayNo);
      expect(await db('packages').where({ id: pkg.id }).first()).toEqual(pkg);
      expect(await auditRows('package', pkg.id)).toEqual([]);
    });

    test('bounds that still hold every RFI are fine', async () => {
      const res = await update({ startCh: '1+000', endCh: '16+000' });
      expect(res.body).toMatchObject({ startCh: 1000, endCh: 16000 });
      expect((await update({ startCh: '0+000', endCh: '30+000' })).status).toBe(200);
    });

    test('rejected RFIs count too', async () => {
      await makeRfi({ pkg, from: '18+000', to: '19+000', status: 'REJECTED' });
      expect(errorOf(await update({ endCh: '17+000' }))).toEqual([409, 'RFIS_OUTSIDE']);
    });

    test('code and contractor cannot change any more, the name can', async () => {
      const other = await makeCompany();
      const results = [
        await update({ code: 'PKG-7' }),
        await update({ contractorCompanyId: other.id }),
      ];
      expect(results.map(errorOf)).toEqual(Array(2).fill([409, 'PACKAGE_HAS_RFIS']));
      expect((await update({ code: 'PKG-1', name: 'New name' })).body.name).toBe('New name');
    });

    test('reversed bounds are refused, also when only one end is given', async () => {
      expect(errorFields(await update({ startCh: '20+000' }))).toEqual(['endCh']);
      expect(errorFields(await update({ endCh: '0+000' }))).toEqual(['endCh']);
    });
  });
});

describe('layers', () => {
  let gsb;

  beforeEach(async () => {
    await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
    gsb = await getLayer('GSB');
  });

  const codes = async () => (await call('get', '/layers')).body.items.map(({ code }) => code);

  test('can be renamed and get curing hours, with audit', async () => {
    const res = await call('put', `/layers/${gsb.id}`, { name: 'Sub-base', curingHours: 48 });
    expect(res.body).toEqual({
      id: gsb.id,
      code: 'GSB',
      name: 'Sub-base',
      seq: 3,
      curingHours: 48,
    });
    expect(await auditChanges('layer', gsb.id)).toEqual([
      ['UPDATE', 'name', 'Granular Sub-Base', 'Sub-base'],
      ['UPDATE', 'curing_hours', null, 48],
    ]);
    const cleared = await call('put', `/layers/${gsb.id}`, { curingHours: null });
    expect(cleared.body.curingHours).toBeNull();
  });

  test('can be reordered and added while there are no RFIs', async () => {
    const moved = await call('put', `/layers/${gsb.id}`, { seq: 2 });
    expect(moved.body.seq).toBe(2);
    expect(await codes()).toEqual(['EMB', 'GSB', 'SG', 'WMM', 'DBM', 'BC']);
    expect(await auditChanges('layer', gsb.id)).toEqual([['UPDATE', 'seq', 3, 2]]);
    const sg = await getLayer('SG');
    expect(await auditChanges('layer', sg.id)).toEqual([['UPDATE', 'seq', 2, 3]]);

    const added = await call('post', '/layers', { code: 'SMA', name: 'Stone Mastic Asphalt' });
    expect([added.status, added.body.seq]).toEqual([201, 7]);
  });

  test('cannot be reordered or added once there are RFIs, not even drafts', async () => {
    await makeRfi({ status: 'DRAFT' });
    const results = [
      await call('put', `/layers/${gsb.id}`, { seq: 2, name: 'Renamed' }),
      await call('post', '/layers', { code: 'SMA', name: 'X' }),
    ];
    expect(results.map(errorOf)).toEqual(Array(2).fill([409, 'LAYERS_FIXED']));
    expect(await codes()).toEqual(LAYERS.map(({ code }) => code));
    expect((await getLayer('GSB')).name).toBe('Granular Sub-Base');
    expect((await call('put', `/layers/${gsb.id}`, { seq: 3, name: 'OK' })).status).toBe(200);
  });

  test('a place without a layer, a taken code and bad hours are refused', async () => {
    const results = [
      await call('put', `/layers/${gsb.id}`, { seq: 9 }),
      await call('post', '/layers', { code: 'GSB', name: 'X' }),
      await call('put', `/layers/${gsb.id}`, { curingHours: -1 }),
    ];
    expect(results.map(errorOf)).toEqual([
      [400, 'VALIDATION_ERROR'],
      [409, 'DUPLICATE'],
      [400, 'VALIDATION_ERROR'],
    ]);
  });
});

describe('users', () => {
  const input = (fields) => ({
    name: 'Ravi Kumar',
    email: 'Ravi@Demo.com',
    role: 'ENGINEER',
    companyId: client.id,
    ...fields,
  });

  test('a new user logs in with the temporary password', async () => {
    const { status, body } = await call('post', '/users', input());
    expect(status).toBe(201);
    expect(body).toEqual({
      user: {
        id: expect.any(Number),
        name: 'Ravi Kumar',
        email: 'ravi@demo.com',
        role: 'ENGINEER',
        active: true,
        company: { id: client.id, name: 'Client', type: 'CLIENT' },
        packages: [],
      },
      temporaryPassword: expect.stringMatching(/^[\w-]{16}$/),
    });
    const session = await login('ravi@demo.com', body.temporaryPassword);
    expect(session.body.user).toMatchObject({ id: body.user.id, role: 'ENGINEER' });
  });

  test('passwords differ and never reach the audit log', async () => {
    const first = await call('post', '/users', input());
    const second = await call('post', '/users', input({ email: 'b@demo.com' }));
    const reset = await call('post', `/users/${first.body.user.id}/reset-password`);
    const passwords = [first, second, reset].map(({ body }) => body.temporaryPassword);
    expect(new Set(passwords).size).toBe(3);

    const log = JSON.stringify(await db('audit_log').select());
    const hashes = await db('users').pluck('password_hash');
    [...passwords, ...hashes].forEach((secret) => expect(log).not.toContain(secret));
    expect(log).not.toContain('password_hash');
  });

  test('reset-password replaces the old one', async () => {
    const { body } = await call('post', '/users', input());
    const reset = await call('post', `/users/${body.user.id}/reset-password`);
    expect(reset.status).toBe(200);
    expect((await login('ravi@demo.com', body.temporaryPassword)).status).toBe(401);
    expect((await login('ravi@demo.com', reset.body.temporaryPassword)).status).toBe(200);
    const [, resetRow] = await auditRows('user', body.user.id);
    expect(resetRow).toMatchObject({ action: 'RESET_PASSWORD', actor_id: admin.id });
    expect((await call('post', '/users/999999/reset-password')).status).toBe(404);
  });

  test('the email is unique, whatever its case', async () => {
    await call('post', '/users', input());
    const res = await call('post', '/users', input({ email: 'RAVI@demo.com' }));
    expect(errorOf(res)).toEqual([409, 'DUPLICATE']);
    expect(res.body.message).toBe('A user with this email already exists');
  });

  test.each([
    [{ email: 'nope' }, ['email']],
    [{ role: 'GUEST' }, ['role']],
    [{ name: ' ' }, ['name']],
    [{ companyId: undefined }, ['companyId']],
  ])('refuses %j', async (fields, expected) => {
    expect(errorFields(await call('post', '/users', input(fields)))).toEqual(expected);
  });

  test('the company must fit the role', async () => {
    const results = [
      await call('post', '/users', input({ companyId: contractorCompany.id })),
      await call('post', '/users', input({ role: 'CONTRACTOR' })),
      await call('post', '/users', input({ companyId: 999999 })),
    ];
    expect(results.map(errorOf)).toEqual([
      [422, 'COMPANY_ROLE_MISMATCH'],
      [422, 'COMPANY_ROLE_MISMATCH'],
      [400, 'UNKNOWN_COMPANY'],
    ]);
    const valid = input({ role: 'CONTRACTOR', companyId: contractorCompany.id });
    expect((await call('post', '/users', valid)).status).toBe(201);
  });

  test('are changed with audit; unchanged values write nothing', async () => {
    const user = await makeUser({ name: 'Old', role: 'ENGINEER', company_id: client.id });
    const res = await call('put', `/users/${user.id}`, { name: 'New', role: 'PM', active: true });
    expect(res.body).toMatchObject({ name: 'New', role: 'PM', active: true });
    expect(await auditChanges('user', user.id)).toEqual([
      ['UPDATE', 'name', 'Old', 'New'],
      ['UPDATE', 'role', 'ENGINEER', 'PM'],
    ]);
  });

  test('a role that does not fit the company is refused, together with it it works', async () => {
    const user = await makeUser({ role: 'ENGINEER', company_id: client.id });
    const update = (body) => call('put', `/users/${user.id}`, body);
    expect(errorOf(await update({ role: 'CONTRACTOR' }))).toEqual([422, 'COMPANY_ROLE_MISMATCH']);
    const both = await update({ role: 'CONTRACTOR', companyId: contractorCompany.id });
    expect(both.body).toMatchObject({ role: 'CONTRACTOR', company: { name: 'Shree Infra' } });
  });

  test('a deactivated user can neither log in nor go on; activating helps', async () => {
    const { body } = await call('post', '/users', input());
    const { user, temporaryPassword } = body;
    const { body: session } = await login(user.email, temporaryPassword);
    const getMe = () =>
      request(app).get('/api/v1/me').set('Authorization', `Bearer ${session.accessToken}`);
    expect((await getMe()).status).toBe(200);

    await call('put', `/users/${user.id}`, { active: false });

    expect(errorOf(await login(user.email, temporaryPassword))).toEqual([401, 'ACCOUNT_DISABLED']);
    expect(errorOf(await getMe())).toEqual([401, 'ACCOUNT_DISABLED']);
    await call('put', `/users/${user.id}`, { active: true });
    expect((await login(user.email, temporaryPassword)).status).toBe(200);
  });

  test('admins cannot lock themselves out, but others can be changed', async () => {
    const results = [
      await call('put', `/users/${admin.id}`, { active: false }),
      await call('put', `/users/${admin.id}`, { role: 'PM' }),
    ];
    expect(results.map(errorOf)).toEqual([
      [409, 'CANNOT_DEACTIVATE_SELF'],
      [409, 'CANNOT_CHANGE_OWN_ROLE'],
    ]);
    const self = { name: 'Admin 2', active: true, role: 'ADMIN' };
    expect((await call('put', `/users/${admin.id}`, self)).body.name).toBe('Admin 2');
    const other = await makeUser({ role: 'ADMIN', company_id: client.id });
    expect((await call('put', `/users/${other.id}`, { active: false })).status).toBe(200);
  });

  describe('package assignment', () => {
    let pkgs;
    let engineer;

    beforeEach(async () => {
      pkgs = [];
      for (const code of ['PKG-1', 'PKG-2', 'PKG-3']) pkgs.push(await makePackage({ code }));
      engineer = await makeUser({ role: 'ENGINEER', company_id: client.id });
      await assignUserToPackage(engineer, pkgs[0]);
      await assignUserToPackage(engineer, pkgs[1]);
    });

    const assign = (...ids) => call('put', `/users/${engineer.id}/packages`, { packageIds: ids });
    const codesOf = ({ body }) => body.packages.map(({ code }) => code);

    test('replaces the old packages and counts at once', async () => {
      const res = await assign(pkgs[2].id, pkgs[1].id);
      expect(codesOf(res)).toEqual(['PKG-2', 'PKG-3']);
      const mine = await request(app)
        .get('/api/v1/packages')
        .set('Authorization', bearer(engineer));
      expect(mine.body.items.map(({ code }) => code)).toEqual(['PKG-2', 'PKG-3']);
      expect(await auditChanges('user', engineer.id)).toEqual([
        ['UPDATE', 'packages', ['PKG-1', 'PKG-2'], ['PKG-2', 'PKG-3']],
      ]);
    });

    test('can be empty, and repeated ids count once', async () => {
      expect(codesOf(await assign())).toEqual([]);
      expect(codesOf(await assign(pkgs[0].id, pkgs[0].id))).toEqual(['PKG-1']);
    });

    test('the same packages write no audit', async () => {
      await assign(pkgs[1].id, pkgs[0].id);
      expect(await auditRows('user', engineer.id)).toEqual([]);
    });

    test('an unknown package changes nothing', async () => {
      expect(errorOf(await assign(pkgs[2].id, 999999))).toEqual([400, 'UNKNOWN_PACKAGE']);
      const rows = await db('user_packages').where({ user_id: engineer.id });
      expect(rows).toHaveLength(2);
    });
  });

  describe('list', () => {
    beforeEach(async () => {
      const pkg = await makePackage({ code: 'PKG-1' });
      const anita = await makeUser({ name: 'Anita', role: 'ENGINEER', company_id: client.id });
      await assignUserToPackage(anita, pkg);
      await makeUser({ name: 'Suresh', company_id: contractorCompany.id, email: 's_x@demo.com' });
      await makeUser({ name: 'Zubin', role: 'ENGINEER', company_id: client.id, active: false });
    });

    const names = async (query) => {
      const { body } = await call('get', `/users?${new URLSearchParams(query)}`);
      return body.items.map(({ name }) => name);
    };

    test('filters by role, company, state and text', async () => {
      expect(await names({})).toEqual(['Admin', 'Anita', 'Suresh', 'Zubin']);
      expect(await names({ role: 'ENGINEER' })).toEqual(['Anita', 'Zubin']);
      expect(await names({ companyId: contractorCompany.id })).toEqual(['Suresh']);
      expect(await names({ active: 'false' })).toEqual(['Zubin']);
      expect(await names({ active: 'true', role: 'ENGINEER' })).toEqual(['Anita']);
      expect(await names({ q: 'ANI' })).toEqual(['Anita']);
      expect(await names({ q: 's_x@' })).toEqual(['Suresh']);
      expect(await names({ q: '%' })).toEqual([]);
      expect(await names({ q: 'demo.com', role: 'ENGINEER' })).toEqual([]);
    });

    test('shows the assignments and no password hash', async () => {
      const { body, text } = await call('get', '/users?q=anita');
      expect(body.items[0].packages).toEqual([{ id: expect.any(Number), code: 'PKG-1' }]);
      expect(text).not.toContain('hash');
    });

    test('refuses bad filters', async () => {
      expect(errorFields(await call('get', '/users?role=X&active=maybe'))).toEqual([
        'role',
        'active',
      ]);
    });
  });
});

describe('audit viewer', () => {
  const at = (iso) => new Date(iso);
  let ravi;

  const search = (query = {}) => call('get', `/audit?${new URLSearchParams(query)}`);
  const idsOf = ({ body }) => body.items.map(({ entityId }) => entityId);

  beforeEach(async () => {
    ravi = await makeUser({ name: 'Ravi Kumar', role: 'ENGINEER' });
    await db('audit_log').insert([
      {
        entity: 'rfi',
        entity_id: 'a',
        action: 'CREATE',
        actor_id: admin.id,
        at: at('2026-03-04T18:29:59Z'),
      },
      {
        entity: 'rfi',
        entity_id: 'b',
        action: 'UPDATE',
        actor_id: ravi.id,
        at: at('2026-03-04T18:30:00Z'),
        field: 'x',
        new_value: '1',
      },
      {
        entity: 'user',
        entity_id: 'c',
        action: 'LOGIN',
        actor_id: ravi.id,
        at: at('2026-03-05T18:29:59Z'),
        request_id: 'r',
      },
      {
        entity: 'rfi',
        entity_id: 'd',
        action: 'UPDATE',
        actor_id: null,
        at: at('2026-03-05T18:30:00Z'),
      },
    ]);
  });

  test('lists everything newest first, with the names of the actors', async () => {
    const { body } = await search();
    expect(body).toMatchObject({ page: 1, pageSize: 20, total: 4 });
    expect(idsOf({ body })).toEqual(['d', 'c', 'b', 'a']);
    expect(body.items[1]).toEqual({
      entity: 'user',
      entityId: 'c',
      id: expect.any(Number),
      action: 'LOGIN',
      field: null,
      oldValue: null,
      newValue: null,
      actor: { id: ravi.id, name: 'Ravi Kumar' },
      requestId: 'r',
      at: '2026-03-05T18:29:59.000Z',
    });
    expect(body.items[0].actor).toBeNull();
    expect(body.items[2].newValue).toBe(1);
  });

  test('filters, with IST days that include both ends', async () => {
    const find = async (query) => idsOf(await search(query)).join('');
    expect(await find({ entity: 'rfi' })).toBe('dba');
    expect(await find({ entity: 'rfi', entityId: 'b' })).toBe('b');
    expect(await find({ actorId: ravi.id })).toBe('cb');
    expect(await find({ action: 'UPDATE' })).toBe('db');
    expect(await find({ from: '2026-03-05' })).toBe('dcb');
    expect(await find({ to: '2026-03-05' })).toBe('cba');
    expect(await find({ from: '2026-03-05', to: '2026-03-05' })).toBe('cb');
    expect(await find({ entity: 'rfi', actorId: ravi.id, action: 'UPDATE' })).toBe('b');
    expect(await find({ entity: 'nothing' })).toBe('');
  });

  test('pages', async () => {
    const first = await search({ pageSize: 3 });
    const second = await search({ pageSize: 3, page: 2 });
    expect([idsOf(first).join(''), idsOf(second).join('')]).toEqual(['dcb', 'a']);
    expect(second.body).toMatchObject({ page: 2, pageSize: 3, total: 4 });
  });

  test.each([
    [{ from: '5 March' }, 'from'],
    [{ from: '2026-03-06', to: '2026-03-05' }, 'to'],
    [{ actorId: 'x' }, 'actorId'],
    [{ pageSize: 101 }, 'pageSize'],
  ])('refuses %j', async (query, field) => {
    expect(errorFields(await search(query))).toEqual([field]);
  });

  test('has no way to change the log', async () => {
    for (const method of ['post', 'put', 'delete', 'patch']) {
      expect((await call(method, '/audit', {})).status).toBe(404);
    }
  });
});

test('nothing is saved when the commit of an admin change fails', async () => {
  const fail = (table) => `
    CREATE CONSTRAINT TRIGGER fail_${table} AFTER INSERT OR UPDATE ON ${table}
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail();`;
  await db.raw(`
    CREATE FUNCTION fail() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'commit failed'; END; $$ LANGUAGE plpgsql;
    ${['companies', 'users', 'packages', 'layers'].map(fail).join('\n')}`);

  const results = [
    await call('post', '/companies', { name: 'X', type: 'CLIENT' }),
    await call('put', `/companies/${client.id}`, { name: 'Y' }),
    await call('post', `/users/${admin.id}/reset-password`),
    await call('post', '/layers', { code: 'X', name: 'X' }),
  ];
  expect(results.map(({ status }) => status)).toEqual(Array(4).fill(500));
  expect(await db('audit_log').select()).toEqual([]);
});

test('reset-demo does not exist unless DEMO_MODE is on', async () => {
  const res = await call('post', '/reset-demo', { confirm: 'RESET' });
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ code: 'NOT_FOUND', message: 'Route not found', details: {} });
  expect(await db('users').where({ id: admin.id }).first()).toBeDefined();
});
