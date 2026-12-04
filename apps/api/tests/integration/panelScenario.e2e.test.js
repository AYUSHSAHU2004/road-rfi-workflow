/**
 * The panel's scenario, step by step, through the HTTP API only and as the demo users.
 * Run just this file with: npm run test:panel
 *
 * It runs on the full demo data, exactly like the live demo: PKG-1 is the panel package and has no
 * WMM, so WMM is counted from zero. It runs twice: with the default variant switches and with the
 * minimum length (variant D) on.
 */
import { intersects } from '@rfi/shared';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { db } from '../../src/db/knex.js';
import { seedDatabase } from '../../src/db/seedHelpers.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const PANEL_STRETCH = { from: 10000, to: 11000 };

// A new app per run: each has its own login limit (5 per minute), and every run logs in three times.
let app;

let contractor;
let engineer;
let engineerSecondBrowser;
let pkg;
let wmm;

/** Prints one line per step; made to be read in a screenshot. */
const report = (step, text) => process.stdout.write(`  [PASS] Step ${step}: ${text}\n`);

/** Logs a demo user in and returns a function that sends requests as that user. */
async function logIn(login) {
  const { body } = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: `${login}@demo.com`, password: 'demo123' });

  const send = (method, path, data) => {
    const req = request(app)[method](`/api/v1${path}`);
    req.set('Authorization', `Bearer ${body.accessToken}`);
    return data ? req.send(data) : req;
  };
  return {
    user: body.user,
    get: (path) => send('get', path),
    post: (path, data) => send('post', path, data),
  };
}

const createDraft = async (layerCode, chFrom, chTo) => {
  const description = `${layerCode} for inspection`;
  const draft = { packageId: pkg.id, layerCode, chFrom, chTo, description };
  const res = await contractor.post('/rfis', draft);
  expect(res.status).toBe(201);
  return res.body;
};

/** Takes a draft through submit, schedule and inspect. */
async function inspect(draft) {
  const submitted = await contractor.post(`/rfis/${draft.id}/submit`);
  const scheduled = await engineer.post(`/rfis/${draft.id}/schedule`, {
    version: submitted.body.version,
    scheduledAt: new Date().toISOString(),
  });
  const inspected = await engineer.post(`/rfis/${draft.id}/inspect`, {
    version: scheduled.body.version,
    notes: 'Levels and compaction checked',
  });
  expect([submitted, scheduled, inspected].map(({ status }) => status)).toEqual([200, 200, 200]);
  return inspected.body;
}

const progressOf = async (code) => {
  const { body } = await engineer.get(`/packages/${pkg.id}/progress`);
  return body.layers.find(({ layer }) => layer.code === code);
};

/** Runs one step of the scenario; a failure names the step. */
async function step(title, run) {
  try {
    await run();
  } catch (err) {
    err.message = `Step ${title}\n\n${err.message}`;
    throw err;
  }
}

afterAll(closeDb);

// The panel scenario must hold with the default switches and with variant D on: its WMM RFI and
// the remainder of the partial approval are both at least 100 m long.
describe.each([
  ['default switches (B on, D off)', false],
  ['minimum length on (variant D)', true],
])('%s', (name, minimumLength) => {
  beforeAll(async () => {
    app = createApp();
    await resetDb();
    await seedDatabase(db);
    await db('variant_settings').where({ code: 'D' }).update({ enabled: minimumLength });

    contractor = await logIn('contractor1');
    engineer = await logIn('engineer1');
    engineerSecondBrowser = await logIn('engineer1');
    [pkg] = contractor.user.packages;
    process.stdout.write(`\nPANEL SCENARIO (PKG-1, through the HTTP API), ${name}\n`);
  });

  // One test per run: the steps tell one story and must run in this order, whatever the order
  // of tests is (for example with --randomize).
  test('runs the panel scenario step by step', async () => {
    await step(
      '1. GSB is approved on 10+000-10+500 and 10+700-11+000, and no WMM is done yet',
      async () => {
        expect(pkg.code).toBe('PKG-1');
        const { body } = await engineer.get(`/packages/${pkg.id}/strip`);

        /** The segments of a layer that reach into the panel's stretch. */
        const segmentsOf = (code) =>
          body.layers
            .find(({ layer }) => layer.code === code)
            .segments.filter((segment) => intersects(segment, PANEL_STRETCH));
        const show = ({ fromLabel, toLabel, status }) => `${fromLabel}-${toLabel} ${status}`;

        expect(segmentsOf('EMB').map(({ status }) => status)).toEqual(['APPROVED']);
        expect(segmentsOf('SG').map(({ status }) => status)).toEqual(['APPROVED']);
        expect(segmentsOf('GSB').map(show)).toEqual([
          '10+000-10+500 APPROVED',
          '10+500-10+700 NOT_STARTED',
          '10+700-11+000 APPROVED',
        ]);
        expect((await progressOf('WMM')).doneKm).toBe(0);
        report(1, 'GSB approved on 10+000-10+500 and 10+700-11+000, hole between; WMM km done = 0');
      },
    );

    await step('2. WMM 10+000-11+000 is refused, naming the hole', async () => {
      const draft = await createDraft('WMM', '10+000', '11+000');
      const res = await contractor.post(`/rfis/${draft.id}/submit`);

      expect(res.status).toBe(422);
      expect(res.body.message).toBe('GSB not approved on 10+500 to 10+700');
      report(2, `WMM 10+000-11+000 -> ${res.status} "${res.body.message}"`);
    });

    await step('3. WMM 10+000-10+500 is accepted', async () => {
      wmm = await createDraft('WMM', '10+000', '10+500');
      const preview = await contractor.get(`/rfis/${wmm.id}`);
      expect(preview.body.allowedActions).toContain('submit');

      wmm = await inspect(wmm);

      expect(wmm).toMatchObject({ status: 'INSPECTED', displayNo: 'PKG-1/WMM/0001' });
      report(3, `WMM 10+000-10+500 -> 200, submitted as ${wmm.displayNo}, scheduled and inspected`);
    });

    await step('4. the engineer partly approves 10+000-10+300', async () => {
      const { status, body } = await engineer.post(`/rfis/${wmm.id}/partial-approve`, {
        version: wmm.version,
        approvedFrom: '10+000',
        approvedTo: '10+300',
        reason: 'Surface uneven from 10+300',
      });
      const show = (rfi) => `${rfi.displayNo} ${rfi.chFromLabel}-${rfi.chToLabel} ${rfi.status}`;

      expect(status).toBe(200);
      expect([body.approved, ...body.remainders].map(show)).toEqual([
        'PKG-1/WMM/0001 10+000-10+300 PARTLY_APPROVED',
        'PKG-1/WMM/0001/R1 10+300-10+500 REJECTED',
      ]);
      report(4, [body.approved, ...body.remainders].map(show).join('; '));
    });

    await step('5. WMM km done goes from 0 to 0.3', async () => {
      const progress = await progressOf('WMM');
      expect(progress.doneKm).toBe(0.3);
      report(5, `WMM km done 0 -> ${progress.doneKm} (${progress.percent}% of 20 km)`);
    });

    await step(
      '6. two browsers approve one RFI at the same time: exactly one succeeds',
      async () => {
        const rfi = await inspect(await createDraft('GSB', '11+000', '11+500'));

        const approve = (session) =>
          session.post(`/rfis/${rfi.id}/approve`, { version: rfi.version });
        const results = await Promise.all([approve(engineer), approve(engineerSecondBrowser)]);

        const [winner, loser] = results.sort((a, b) => a.status - b.status);
        expect([winner.status, winner.body.status]).toEqual([200, 'APPROVED']);
        expect([loser.status, loser.body.code]).toEqual([409, 'STALE_RFI']);
        expect(loser.body.message).toMatch(
          /^This RFI was already approved by Ravi Kumar at .+ IST\. Refresh to see the latest\.$/,
        );
        report(6, `two approvals at once -> 200 APPROVED and 409 "${loser.body.message}"`);
      },
    );
  });
});
