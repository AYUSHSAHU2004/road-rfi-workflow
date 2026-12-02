import { LAYERS } from '@rfi/shared';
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

const NOW = new Date('2026-06-15T06:00:00Z'); // 11:30 IST
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const app = createApp();

let pkg;
let pm;

const hoursAgo = (hours) => new Date(NOW.getTime() - hours * HOUR_MS);
const daysAgo = (days) => new Date(NOW.getTime() - days * DAY_MS);

const make = (layer, from, to, status, fields) =>
  makeRfi({ pkg, layer, from, to, status, ...fields });
const approve = (layer, from, to, decidedAt) =>
  make(layer, from, to, 'APPROVED', { decided_at: decidedAt });

/** Inserts plan rows of one layer from { month: km }. */
async function plan(layer, kmByMonth) {
  const { id: layerId } = await getLayer(layer);
  await db('monthly_plans').insert(
    Object.entries(kmByMonth).map(([month, km]) => ({
      package_id: pkg.id,
      layer_id: layerId,
      month: `${month}-01`,
      planned_km: km,
      uploaded_by: pm.id,
    })),
  );
}

const get = (path, user = pm) =>
  request(app).get(`/api/v1/packages/${pkg.id}/${path}`).set('Authorization', bearer(user));
const errorOf = ({ status, body }) => [status, body.code];

beforeEach(async () => {
  await resetDb();
  clock.setNow(NOW);
  await Promise.all(LAYERS.map(({ code }) => getLayer(code)));
  pkg = await makePackage({ code: 'PKG-1' });
  pm = await makeUser({ role: 'PM' });
  await assignUserToPackage(pm, pkg);
});

afterEach(() => clock.reset());
afterAll(closeDb);

describe('access', () => {
  test.each(['planned-vs-actual', 'stuck'])('%s is for PM, admin and engineer', async (path) => {
    const engineer = await makeUser({ role: 'ENGINEER' });
    await assignUserToPackage(engineer, pkg);
    const admin = await makeUser({ role: 'ADMIN' });
    const contractor = await makeUser({ company_id: pkg.contractor_company_id });
    const otherPm = await makeUser({ role: 'PM' });

    const users = [pm, engineer, admin, contractor, otherPm];
    const results = await Promise.all(users.map((user) => get(path, user)));
    expect(results.map(errorOf)).toEqual([
      [200, undefined],
      [200, undefined],
      [200, undefined],
      [403, 'FORBIDDEN_ROLE'],
      [404, 'NOT_FOUND'],
    ]);
    const anonymous = await request(app).get(`/api/v1/packages/${pkg.id}/${path}`);
    expect(anonymous.status).toBe(401);
  });
});

describe('planned vs actual', () => {
  /** The comparison of one layer. */
  async function compare(code) {
    const { body } = await get('planned-vs-actual');
    return body.layers.find(({ layer }) => layer.code === code);
  }

  const show = ({ points }) =>
    points.map((p) => `${p.month} ${p.plannedKm} ${p.plannedCumKm} ${p.actualCumKm}`);

  test('adds up plan and approvals by month; future months have no actual', async () => {
    await plan('EMB', { '2026-04': 1, '2026-05': 1.5, '2026-07': 2 });
    await approve('EMB', '0+000', '0+800', '2026-04-20T06:00:00Z');
    await approve('EMB', '0+800', '2+000', '2026-06-01T06:00:00Z');

    const emb = await compare('EMB');

    expect(show(emb)).toEqual([
      '2026-04 1 1 0.8',
      '2026-05 1.5 2.5 0.8',
      '2026-06 0 2.5 2',
      '2026-07 2 4.5 null',
    ]);
    expect(emb.layer).toEqual({ code: 'EMB', name: 'Embankment', seq: 1 });
    expect(emb).toMatchObject({ todayPlannedKm: 2.5, todayActualKm: 2 });
  });

  test('an approval after the end of a month in IST does not count in it', async () => {
    await plan('EMB', { '2026-04': 1, '2026-05': 1 });
    await approve('EMB', '0+000', '0+400', '2026-04-30T18:29:59.999Z');
    await approve('EMB', '0+400', '1+000', '2026-04-30T18:30:00Z');
    expect(show(await compare('EMB'))).toEqual(['2026-04 1 1 0.4', '2026-05 1 2 1']);
  });

  test('counts partly approved, not rejected or submitted, and overlaps once', async () => {
    await plan('GSB', { '2026-06': 1 });
    await make('GSB', '0+000', '0+300', 'PARTLY_APPROVED', { decided_at: daysAgo(1) });
    await make('GSB', '0+300', '0+500', 'REJECTED', { decided_at: daysAgo(1) });
    await make('GSB', '0+500', '0+900', 'SUBMITTED');
    expect((await compare('GSB')).todayActualKm).toBe(0.3);
  });

  test('all layers have the same months, from an earlier approval if there is one', async () => {
    await plan('SG', { '2026-05': 1, '2026-06': 1 });
    await approve('EMB', '0+000', '1+000', '2026-03-10T06:00:00Z');

    const { body } = await get('planned-vs-actual');
    const months = ['2026-03', '2026-04', '2026-05', '2026-06'];
    for (const layer of body.layers) {
      expect(layer.points.map(({ month }) => month)).toEqual(months);
    }
    expect(body.layers.map(({ layer }) => layer.code)).toEqual(LAYERS.map(({ code }) => code));
    expect(body).toMatchObject({ packageId: pkg.id, today: '2026-06-15', asOn: '2026-06-15' });
  });

  test.each([
    // 3 km in June is 100 m per day, so 1.5 km are planned by the end of 15 June.
    ['behind', '0+900', 'BEHIND', 6],
    ['on track', '1+500', 'ON_TRACK', 0],
    ['ahead', '2+000', 'AHEAD', -5],
    ['ahead of the whole plan', '3+001', 'AHEAD_OF_PLAN', null],
  ])('%s', async (_name, to, status, daysBehind) => {
    await plan('EMB', { '2026-06': 3 });
    await approve('EMB', '0+000', to, daysAgo(1));
    expect(await compare('EMB')).toMatchObject({ todayPlannedKm: 1.5, status, daysBehind });
  });

  test('a layer without a plan, and a package without anything', async () => {
    expect((await get('planned-vs-actual')).body.layers[0]).toEqual({
      layer: { code: 'EMB', name: 'Embankment', seq: 1 },
      points: [],
      todayPlannedKm: 0,
      todayActualKm: 0,
      daysBehind: null,
      status: 'NO_PLAN',
    });
    await approve('EMB', '0+000', '1+000', daysAgo(20));
    expect(show(await compare('EMB'))).toEqual(['2026-05 0 0 1', '2026-06 0 0 1']);
  });

  test('"today" is the IST day of the clock', async () => {
    await plan('EMB', { '2026-06': 3 });
    clock.setNow(new Date('2026-06-15T18:30:00Z'));
    const { body } = await get('planned-vs-actual', pm);
    expect(body.today).toBe('2026-06-16');
    expect(body.layers[0].todayPlannedKm).toBe(1.6);
  });
});

describe('planned vs actual as on a day', () => {
  beforeEach(async () => {
    await plan('EMB', { '2026-04': 3, '2026-05': 3, '2026-06': 3 });
    await approve('EMB', '0+000', '2+000', '2026-04-20T06:00:00Z');
    await approve('EMB', '2+000', '5+000', '2026-05-31T18:29:59.999Z');
    await approve('EMB', '5+000', '9+000', '2026-06-10T06:00:00Z');
  });
  const emb = async (query) => {
    const { body } = await get(`planned-vs-actual?asOn=${query}`);
    return { ...body, emb: body.layers[0] };
  };

  test('counts approvals until the end of the day and compares with the plan of that day', async () => {
    const { today, asOn, emb: layer } = await emb('2026-05-31');
    expect([today, asOn]).toEqual(['2026-06-15', '2026-05-31']);
    // 3 km in April and 3 km in May: 6 km planned by 31 May, 5 km approved.
    expect(layer).toMatchObject({ todayPlannedKm: 6, todayActualKm: 5, status: 'BEHIND' });
    // The plan reaches 5 km on 21 May: 3 km in April, then 3 km spread over the 31 days of May.
    expect(layer.daysBehind).toBe(10);
  });

  test('keeps the months but has no actual after the month of the day', async () => {
    const { emb: layer } = await emb('2026-05-20');
    expect(layer.points.map((p) => [p.month, p.plannedCumKm, p.actualCumKm])).toEqual([
      ['2026-04', 3, 2],
      ['2026-05', 6, 2],
      ['2026-06', 9, null],
    ]);
  });

  test('today is the same as no day', async () => {
    const withDay = (await get('planned-vs-actual?asOn=2026-06-15')).body;
    const without = (await get('planned-vs-actual')).body;
    expect(withDay).toEqual(without);
    expect(withDay.layers[0].todayActualKm).toBe(9);
  });

  test.each([
    ['2026-06-16', 400, 'AS_ON_IN_FUTURE'],
    ['2026-02-30', 400, 'VALIDATION_ERROR'],
    ['yesterday', 400, 'VALIDATION_ERROR'],
  ])('asOn=%s is refused', async (day, status, code) => {
    expect(errorOf(await get(`planned-vs-actual?asOn=${day}`))).toEqual([status, code]);
  });
});

describe('stuck: idle', () => {
  const idle = async () => (await get('stuck')).body.idle;
  const show = (piece) =>
    `${piece.layer.code}>${piece.nextLayer.code} ${piece.fromLabel}-${piece.toLabel} ${piece.daysIdle}`;

  test('lists the parts without an RFI of the next layer', async () => {
    await approve('SG', '5+000', '6+000', daysAgo(40));
    await make('GSB', '5+200', '5+400', 'SUBMITTED', { submitted_at: hoursAgo(1) });

    const pieces = await idle();

    expect(pieces.map(show)).toEqual(['SG>GSB 5+000-5+200 40', 'SG>GSB 5+400-6+000 40']);
    expect(pieces[0]).toEqual({
      layer: { code: 'SG', name: 'Subgrade', seq: 2 },
      nextLayer: { code: 'GSB', name: 'Granular Sub-Base', seq: 3 },
      from: 5000,
      to: 5200,
      fromLabel: '5+000',
      toLabel: '5+200',
      approvedOn: daysAgo(40).toISOString(),
      daysIdle: 40,
    });
  });

  test('30 days are idle, a moment less is not', async () => {
    await approve('SG', '0+000', '1+000', daysAgo(30));
    await approve('SG', '2+000', '3+000', new Date(daysAgo(30).getTime() + 1));
    await approve('SG', '4+000', '5+000', daysAgo(10));
    expect((await idle()).map(show)).toEqual(['SG>GSB 0+000-1+000 30']);
  });

  test.each(['SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'REJECTED', 'PARTLY_APPROVED'])(
    'a %s RFI of the next layer ends idleness',
    async (status) => {
      await approve('SG', '5+000', '6+000', daysAgo(40));
      await make('GSB', '5+000', '6+000', status, { decided_at: daysAgo(1) });
      expect(await idle()).toEqual([]);
    },
  );

  test('a draft of the next layer does not', async () => {
    await approve('SG', '5+000', '6+000', daysAgo(40));
    await make('GSB', '5+000', '6+000', 'DRAFT');
    expect(await idle()).toHaveLength(1);
  });

  test('only the layer directly above counts', async () => {
    await approve('SG', '5+000', '6+000', daysAgo(40));
    await make('WMM', '5+000', '6+000', 'SUBMITTED');
    await make('EMB', '5+000', '6+000', 'SUBMITTED');
    expect((await idle()).map(show)).toEqual(['SG>GSB 5+000-6+000 40']);
  });

  test('BC is never idle', async () => {
    await approve('BC', '0+000', '1+000', daysAgo(400));
    expect(await idle()).toEqual([]);
  });

  test('other packages do not matter', async () => {
    await approve('SG', '5+000', '6+000', daysAgo(40));
    await makeRfi({ layer: 'GSB', from: '5+000', to: '6+000' });
    await makeRfi({
      layer: 'SG',
      from: '7+000',
      to: '8+000',
      status: 'APPROVED',
      decided_at: daysAgo(90),
    });
    expect(await idle()).toHaveLength(1);
  });

  test('neighbours are one piece, dated by the latest approval; longest idle first', async () => {
    await approve('SG', '5+000', '6+000', daysAgo(40));
    await approve('EMB', '0+000', '1+000', daysAgo(90));
    await approve('EMB', '1+000', '2+000', daysAgo(50.5));
    expect((await idle()).map(show)).toEqual(['EMB>SG 0+000-2+000 50', 'SG>GSB 5+000-6+000 40']);
  });
});

describe('stuck: waiting', () => {
  const waiting = async () => (await get('stuck')).body.waiting;

  test('lists submitted and scheduled RFIs after 48 hours, longest first', async () => {
    const engineer = await makeUser({ name: 'Ravi Kumar', role: 'ENGINEER' });
    await make('EMB', '0+000', '1+000', 'SUBMITTED', { submitted_at: hoursAgo(50.5) });
    const scheduled = await make('GSB', '1+000', '2+000', 'SCHEDULED', {
      rfi_no: 'PKG-1/GSB/0012',
      submitted_at: hoursAgo(120),
      scheduled_at: hoursAgo(96),
      assigned_engineer_id: engineer.id,
    });
    await make('EMB', '2+000', '3+000', 'SUBMITTED', { submitted_at: hoursAgo(10) });

    const rows = await waiting();

    expect(rows.map((row) => [row.layer.code, row.hoursWaiting])).toEqual([
      ['GSB', 120],
      ['EMB', 50],
    ]);
    expect(rows[0]).toEqual({
      id: scheduled.id,
      displayNo: 'PKG-1/GSB/0012',
      layer: { code: 'GSB', name: 'Granular Sub-Base', seq: 3 },
      from: 1000,
      to: 2000,
      fromLabel: '1+000',
      toLabel: '2+000',
      status: 'SCHEDULED',
      submittedAt: hoursAgo(120).toISOString(),
      scheduledAt: hoursAgo(96).toISOString(),
      hoursWaiting: 120,
      assignedEngineer: { id: engineer.id, name: 'Ravi Kumar' },
    });
    expect(rows[1].assignedEngineer).toBeNull();
  });

  test('48 hours are waiting, a moment less is not', async () => {
    await make('EMB', '0+000', '1+000', 'SUBMITTED', { submitted_at: hoursAgo(48) });
    await make('EMB', '1+000', '2+000', 'SUBMITTED', {
      submitted_at: new Date(hoursAgo(48).getTime() + 1),
    });
    expect(await waiting()).toHaveLength(1);
  });

  test.each(['DRAFT', 'INSPECTED', 'APPROVED', 'REJECTED', 'PARTLY_APPROVED'])(
    '%s is not waiting',
    async (status) => {
      await make('EMB', '0+000', '1+000', status, { submitted_at: hoursAgo(100) });
      expect(await waiting()).toEqual([]);
    },
  );

  test('other packages do not matter', async () => {
    await makeRfi({ submitted_at: hoursAgo(100) });
    expect(await waiting()).toEqual([]);
  });

  test('names the limits it used', async () => {
    expect((await get('stuck')).body).toMatchObject({ idleDays: 30, waitingHours: 48 });
  });
});
