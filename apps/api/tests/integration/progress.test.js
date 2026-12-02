import { LAYERS } from '@rfi/shared';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { db } from '../../src/db/knex.js';
import { kmDone } from '../../src/modules/progress/progress.service.js';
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

let pkg;
let contractor;
let engineer;

/** Inserts an RFI of the package under test. */
const make = (layer, from, to, status, fields) =>
  makeRfi({ pkg, raisedBy: contractor, layer, from, to, status, ...fields });

const get = (path, user = engineer) =>
  request(app).get(`/api/v1/packages/${path}`).set('Authorization', bearer(user));
const getStrip = async () => (await get(`${pkg.id}/strip`)).body.layers;

/** Metres done of one layer. */
async function doneM(code, asOn) {
  const layers = await kmDone(db, { packageId: pkg.id, asOn });
  return layers.find(({ layer }) => layer.code === code).doneM;
}

/** Segments of one layer as "from-to STATUS". */
async function segmentsOf(code) {
  const { segments } = (await getStrip()).find(({ layer }) => layer.code === code);
  return segments.map(({ fromLabel, toLabel, status }) => `${fromLabel}-${toLabel} ${status}`);
}

const errorOf = ({ status, body }) => [status, body.code];
const errorFields = ({ body }) => body.details.fields.map(({ field }) => field);

beforeEach(async () => {
  await resetDb();
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  pkg = await makePackage({ code: 'PKG-1' });
  contractor = await makeUser({ company_id: pkg.contractor_company_id });
  engineer = await makeUser({ role: 'ENGINEER' });
  await assignUserToPackage(engineer, pkg);
});

afterAll(closeDb);

describe('access', () => {
  const PATHS = ['progress', 'strip', 'strip/rfis?layer=GSB&from=0%2B000&to=1%2B000'];

  test.each(PATHS)('%s is open to everyone who can see the package', async (path) => {
    const pm = await makeUser({ role: 'PM' });
    await assignUserToPackage(pm, pkg);
    const admin = await makeUser({ role: 'ADMIN' });
    for (const user of [contractor, engineer, pm, admin]) {
      expect((await get(`${pkg.id}/${path}`, user)).status).toBe(200);
    }
  });

  test.each(PATHS)('%s answers 404 for others and for unknown packages', async (path) => {
    const otherContractor = await makeUser();
    const otherEngineer = await makeUser({ role: 'ENGINEER' });
    const results = [
      await get(`${pkg.id}/${path}`, otherContractor),
      await get(`${pkg.id}/${path}`, otherEngineer),
      await get(`999999/${path}`),
    ];
    expect(results.map(errorOf)).toEqual(Array(3).fill([404, 'NOT_FOUND']));
  });

  test.each(PATHS)('%s needs a login', async (path) => {
    const res = await request(app).get(`/api/v1/packages/${pkg.id}/${path}`);
    expect(errorOf(res)).toEqual([401, 'UNAUTHENTICATED']);
  });

  test('a bad package id is a validation error', async () => {
    expect(errorOf(await get('abc/strip'))).toEqual([400, 'VALIDATION_ERROR']);
  });
});

describe('GET progress', () => {
  test('lists every layer from the bottom up', async () => {
    await make('GSB', '10+000', '10+500', 'APPROVED');
    await make('GSB', '10+700', '11+000', 'APPROVED');

    const { body } = await get(`${pkg.id}/progress`);

    expect(body).toMatchObject({ packageId: pkg.id, asOn: null });
    expect(body.layers.map(({ layer }) => layer.code)).toEqual(LAYERS.map(({ code }) => code));
    expect(body.layers[2]).toEqual({
      layer: { code: 'GSB', name: 'Granular Sub-Base', seq: 3 },
      doneM: 800,
      doneKm: 0.8,
      percent: 4,
      atRiskM: 0,
      atRiskKm: 0,
    });
    expect(body.layers[3]).toMatchObject({ doneM: 0, doneKm: 0, percent: 0 });
  });

  test('counts overlapping and touching ranges once', async () => {
    await make('EMB', '0+000', '0+500', 'APPROVED');
    await make('EMB', '0+500', '1+000', 'APPROVED');
    // The database refuses overlapping approvals, so the overlap needs the constraint off.
    await db.raw('ALTER TABLE rfis DROP CONSTRAINT rfis_no_overlap_live');
    await make('EMB', '0+800', '1+200', 'APPROVED');
    expect(await doneM('EMB')).toBe(1200);
  });

  test('counts a partly approved RFI for its range', async () => {
    await make('GSB', '10+000', '10+300', 'PARTLY_APPROVED');
    await make('GSB', '10+300', '10+500', 'REJECTED');
    expect(await doneM('GSB')).toBe(300);
  });

  test.each(['DRAFT', 'SUBMITTED', 'SCHEDULED', 'INSPECTED', 'REJECTED'])(
    'does not count %s',
    async (status) => {
      await make('GSB', '10+000', '10+500', status);
      expect(await doneM('GSB')).toBe(0);
    },
  );

  test('does not mix layers or packages', async () => {
    await make('GSB', '0+000', '1+000', 'APPROVED');
    await makeRfi({ layer: 'GSB', from: '1+000', to: '2+000', status: 'APPROVED' });
    expect([await doneM('GSB'), await doneM('SG')]).toEqual([1000, 0]);
  });

  test('gives the percentage of the package length', async () => {
    pkg = await makePackage({ start: '5+000', end: '8+000' });
    await assignUserToPackage(engineer, pkg);
    await make('EMB', '5+000', '6+000', 'APPROVED');
    const { body } = await get(`${pkg.id}/progress`);
    expect(body.layers[0]).toMatchObject({ doneKm: 1, percent: 33.3 });
  });

  test('keeps three decimals', async () => {
    await make('EMB', '0+000', '12+345', 'APPROVED');
    const { body } = await get(`${pkg.id}/progress`);
    expect(body.layers[0]).toMatchObject({ doneM: 12345, doneKm: 12.345, percent: 61.7 });
  });

  test('asOn counts approvals up to the end of that day in IST', async () => {
    await make('GSB', '0+000', '1+000', 'APPROVED', { decided_at: '2026-03-05T18:29:59.999Z' });
    await make('GSB', '1+000', '3+000', 'APPROVED', { decided_at: '2026-03-05T18:30:00Z' });

    expect(await doneM('GSB', '2026-03-04')).toBe(0);
    expect(await doneM('GSB', '2026-03-05')).toBe(1000);
    expect(await doneM('GSB', '2026-03-06')).toBe(3000);
    expect(await doneM('GSB')).toBe(3000);

    const { body } = await get(`${pkg.id}/progress?asOn=2026-03-05`);
    expect(body.asOn).toBe('2026-03-05');
    expect(body.layers[2].doneKm).toBe(1);
  });

  test.each(['2026-13-01', '2026-02-30', 'yesterday', ''])('refuses asOn=%s', async (asOn) => {
    const res = await get(`${pkg.id}/progress?asOn=${asOn}`);
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(errorFields(res)).toEqual(['asOn']);
  });
});

describe('GET strip', () => {
  test('lists every layer from the bottom up, not started at first', async () => {
    const { body } = await get(`${pkg.id}/strip`);
    expect(body.packageId).toBe(pkg.id);
    expect(body.layers).toHaveLength(6);
    expect(body.layers[0]).toEqual({
      layer: { code: 'EMB', name: 'Embankment', seq: 1 },
      segments: [
        {
          from: 0,
          to: 20000,
          fromLabel: '0+000',
          toLabel: '20+000',
          status: 'NOT_STARTED',
          rfiIds: [],
        },
      ],
    });
  });

  test('PANEL: shows the hole in GSB as not started', async () => {
    const first = await make('GSB', '10+000', '10+500', 'APPROVED');
    await make('GSB', '10+700', '11+000', 'APPROVED');

    expect(await segmentsOf('GSB')).toEqual([
      '0+000-10+000 NOT_STARTED',
      '10+000-10+500 APPROVED',
      '10+500-10+700 NOT_STARTED',
      '10+700-11+000 APPROVED',
      '11+000-20+000 NOT_STARTED',
    ]);
    expect((await getStrip())[2].segments[1].rfiIds).toEqual([first.id]);
  });

  test('a rejected revision under a newer approved one shows as approved', async () => {
    const rejected = await make('WMM', '3+000', '3+500', 'REJECTED', { rfi_no: 'PKG-1/WMM/0006' });
    const approved = await make('WMM', '3+000', '3+500', 'APPROVED', {
      rfi_no: 'PKG-1/WMM/0006',
      revision: 1,
      parent_rfi_id: rejected.id,
    });

    const [, segment] = (await getStrip())[3].segments;
    expect(segment).toMatchObject({
      fromLabel: '3+000',
      toLabel: '3+500',
      status: 'APPROVED',
      rfiIds: [rejected.id, approved.id],
    });
  });

  test('a partly approved RFI and its remainder show as approved and rejected', async () => {
    await make('GSB', '10+000', '10+300', 'PARTLY_APPROVED');
    await make('GSB', '10+300', '10+500', 'REJECTED');
    expect((await segmentsOf('GSB')).slice(1, 3)).toEqual([
      '10+000-10+300 APPROVED',
      '10+300-10+500 REJECTED',
    ]);
  });

  test('drafts do not show', async () => {
    await make('EMB', '0+000', '1+000', 'DRAFT');
    expect(await segmentsOf('EMB')).toEqual(['0+000-20+000 NOT_STARTED']);
  });

  test('every layer covers the whole package without gaps or overlaps', async () => {
    await make('EMB', '0+000', '20+000', 'APPROVED');
    await make('SG', '0+000', '0+001', 'SUBMITTED');
    await make('GSB', '19+999', '20+000', 'REJECTED');
    await make('WMM', '5+000', '6+000', 'INSPECTED');
    await make('WMM', '5+500', '7+000', 'REJECTED');

    for (const { segments } of await getStrip()) {
      expect(segments[0].from).toBe(0);
      segments.slice(1).forEach((segment, i) => expect(segment.from).toBe(segments[i].to));
      expect(segments.reduce((sum, { from, to }) => sum + to - from, 0)).toBe(20000);
    }
  });

  test('the approved segments add up to the km done', async () => {
    await make('GSB', '1+000', '2+000', 'APPROVED');
    await make('GSB', '2+000', '2+400', 'PARTLY_APPROVED');
    await make('GSB', '1+500', '3+000', 'REJECTED');
    const { segments } = (await getStrip())[2];
    const approved = segments.filter(({ status }) => status === 'APPROVED');
    expect(approved.reduce((sum, { from, to }) => sum + to - from, 0)).toBe(await doneM('GSB'));
  });
});

describe('GET strip/rfis', () => {
  const onStretch = (query, user) =>
    get(`${pkg.id}/strip/rfis?${new URLSearchParams(query)}`, user);
  const at = (day) => new Date(Date.UTC(2026, 0, day));

  test('lists every RFI on the stretch except drafts, newest first', async () => {
    const no = { rfi_no: 'PKG-1/GSB/0042' };
    await make('GSB', '10+000', '10+500', 'REJECTED', { ...no, created_at: at(1) });
    await make('GSB', '10+000', '10+500', 'APPROVED', { ...no, revision: 1, created_at: at(3) });
    await make('GSB', '10+500', '11+000', 'SUBMITTED', { created_at: at(2), rfi_no: 'X' });
    await make('GSB', '10+000', '10+500', 'DRAFT', { created_at: at(4) });
    await make('WMM', '10+000', '10+500', 'SUBMITTED');

    const { status, body } = await onStretch({ layer: 'GSB', from: '10+000', to: '10+501' });

    expect(status).toBe(200);
    expect(body.items.map((rfi) => `${rfi.displayNo} ${rfi.status}`)).toEqual([
      'PKG-1/GSB/0042/R1 APPROVED',
      'X SUBMITTED',
      'PKG-1/GSB/0042 REJECTED',
    ]);
    expect(body.items[0]).toMatchObject({ package: { code: 'PKG-1' }, layer: { code: 'GSB' } });
  });

  test('an RFI that only touches the stretch is not on it', async () => {
    await make('GSB', '10+000', '10+500', 'APPROVED');
    const { body } = await onStretch({ layer: 'GSB', from: '10+500', to: '11+000' });
    expect(body.items).toEqual([]);
  });

  test('accepts an unencoded + in the URL', async () => {
    await make('GSB', '10+000', '10+500', 'APPROVED');
    const { body } = await get(`${pkg.id}/strip/rfis?layer=GSB&from=10+000&to=10+500`);
    expect(body.items).toHaveLength(1);
  });

  test.each([
    [{ from: '10+000', to: '10+500' }, 'layer'],
    [{ layer: 'GSB', to: '10+500' }, 'from'],
    [{ layer: 'GSB', from: '10+000', to: '10' }, 'to'],
    [{ layer: 'GSB', from: '10+500', to: '10+500' }, 'to'],
  ])('refuses %j', async (query, field) => {
    const res = await onStretch(query);
    expect(errorOf(res)).toEqual([400, 'VALIDATION_ERROR']);
    expect(errorFields(res)).toEqual([field]);
  });

  test('refuses an unknown layer', async () => {
    const res = await onStretch({ layer: 'XYZ', from: '10+000', to: '10+500' });
    expect(errorOf(res)).toEqual([400, 'UNKNOWN_LAYER']);
  });
});
