import { formatRange, gaps, isApprovedLike, isLive, LAYERS, merge, totalLength } from '@rfi/shared';
import bcrypt from 'bcrypt';
import { db } from '../../src/db/knex.js';
import { seedDatabase } from '../../src/db/seedHelpers.js';
import { closeDb, resetDb } from '../helpers/testDb.js';

const DAY_MS = 24 * 3_600_000;
const IDLE_DAYS = 30;
const WAITING_HOURS = 48;

const toRange = (rfi) => ({ from: rfi.ch_from, to: rfi.ch_to });
const ageInDays = (date) => (Date.now() - date) / DAY_MS;

/** Loads all RFIs with their package and layer codes. */
function loadRfis() {
  return db('rfis')
    .join('packages', 'packages.id', 'rfis.package_id')
    .join('layers', 'layers.id', 'rfis.layer_id')
    .select('rfis.*', 'packages.code as pkg', 'layers.code as layer', 'layers.seq')
    .orderBy('rfis.id');
}

/** Counts the rows of every table. */
async function countRows() {
  const tables = ['companies', 'users', 'packages', 'layers', 'user_packages', 'rfis'];
  tables.push('rfi_number_seq', 'monthly_plans', 'audit_log');
  const counts = await Promise.all(tables.map((table) => db(table).count().first()));
  return Object.fromEntries(tables.map((table, i) => [table, counts[i].count]));
}

afterAll(closeDb);

// Each block starts from its own database, so the tests do not depend on their order.
describe('seedDatabase', () => {
  beforeEach(resetDb);

  test('leaves nothing behind when a seed fails', async () => {
    await db('layers').insert({ code: 'EMB', name: 'In the way', seq: 1 });
    await expect(seedDatabase(db)).rejects.toThrow('layers_code_unique');
    expect(await countRows()).toMatchObject({ users: 0, companies: 0, packages: 0 });
  });

  test('gives the same result when it runs twice, also through "knex seed:run"', async () => {
    await seedDatabase(db);
    const counts = await countRows();

    await seedDatabase(db);
    await db.seed.run();

    expect(await countRows()).toEqual(counts);
  });
});

describe('seeded data', () => {
  let rfis;

  /** Ranges of the RFIs of a package and layer that pass the filter. */
  const ranges = (pkg, layer, filter) =>
    rfis.filter((rfi) => rfi.pkg === pkg && rfi.layer === layer && filter(rfi)).map(toRange);

  const approvedRanges = (pkg, layer) => ranges(pkg, layer, (rfi) => isApprovedLike(rfi.status));
  const anyRanges = (pkg, layer) => ranges(pkg, layer, () => true);
  const kmDone = (pkg, layer) => totalLength(approvedRanges(pkg, layer)) / 1000;

  beforeAll(async () => {
    await resetDb();
    await seedDatabase(db);
    rfis = await loadRfis();
  });

  test('has 6 users, 2 packages, 6 layers and about 80 RFIs', async () => {
    expect(await countRows()).toMatchObject({
      companies: 3,
      users: 6,
      packages: 2,
      layers: 6,
      user_packages: 7,
      monthly_plans: 120,
      audit_log: rfis.length,
    });
    expect(rfis.length).toBeGreaterThanOrEqual(75);
    expect(rfis.length).toBeLessThanOrEqual(90);
  });

  test('has working demo logins', async () => {
    const users = await db('users').orderBy('email');
    expect(users.map((user) => [user.email, user.role])).toEqual([
      ['admin@demo.com', 'ADMIN'],
      ['contractor1@demo.com', 'CONTRACTOR'],
      ['contractor2@demo.com', 'CONTRACTOR'],
      ['engineer1@demo.com', 'ENGINEER'],
      ['engineer2@demo.com', 'ENGINEER'],
      ['pm@demo.com', 'PM'],
    ]);
    for (const user of users) {
      expect(await bcrypt.compare('demo123', user.password_hash)).toBe(true);
      expect(bcrypt.getRounds(user.password_hash)).toBe(10);
    }
  });

  test('has the panel set-up exactly', () => {
    const panel = { from: 10000, to: 11000 };
    const inPanel = (range) => range.from < panel.to && range.to > panel.from;

    expect(approvedRanges('PKG-1', 'GSB').filter(inPanel)).toEqual([
      { from: 10000, to: 10500 },
      { from: 10700, to: 11000 },
    ]);
    expect(anyRanges('PKG-1', 'GSB').filter(inPanel)).toHaveLength(2);
    expect(gaps(approvedRanges('PKG-1', 'GSB'), panel).map(formatRange)).toEqual([
      '10+500 to 10+700',
    ]);
    expect(gaps(approvedRanges('PKG-1', 'EMB'), { from: 8000, to: 12000 })).toEqual([]);
    expect(gaps(approvedRanges('PKG-1', 'SG'), { from: 8000, to: 12000 })).toEqual([]);
  });

  test('leaves WMM, DBM and BC empty on PKG-1, so the scenario counts WMM from 0', () => {
    expect(LAYERS.map(({ code }) => kmDone('PKG-1', code))).toEqual([12, 12, 5.1, 0, 0, 0]);
    for (const layer of ['WMM', 'DBM', 'BC']) expect(anyRanges('PKG-1', layer)).toEqual([]);
  });

  test('has realistic data of all six layers on PKG-2', () => {
    expect(LAYERS.map(({ code }) => kmDone('PKG-2', code))).toEqual([9, 7, 5, 3.5, 1.5, 0.5]);
  });

  test('has no overlapping live RFIs', async () => {
    const { rows } = await db.raw(`
      SELECT a.id FROM rfis a JOIN rfis b
        ON a.id < b.id AND a.package_id = b.package_id AND a.layer_id = b.layer_id
        AND a.ch_range && b.ch_range
      WHERE a.status NOT IN ('DRAFT', 'REJECTED') AND b.status NOT IN ('DRAFT', 'REJECTED')`);
    expect(rows).toEqual([]);
  });

  test('submits a layer only after the layer below was approved on the whole range', () => {
    const submittedRfis = rfis.filter((rfi) => rfi.submitted_at && rfi.seq > 1);
    const violations = submittedRfis.filter((rfi) => {
      const below = rfis.filter(
        (other) =>
          other.pkg === rfi.pkg &&
          other.seq === rfi.seq - 1 &&
          isApprovedLike(other.status) &&
          other.decided_at <= rfi.submitted_at,
      );
      return gaps(below.map(toRange), toRange(rfi)).length > 0;
    });
    expect(submittedRfis.length).toBeGreaterThan(30);
    expect(violations).toEqual([]);
  });

  test('has every live RFI on ground that the layer below has approved', () => {
    const upper = rfis.filter((rfi) => rfi.seq > 1 && isLive(rfi.status));
    const violations = upper.filter((rfi) => {
      const below = LAYERS.find(({ seq }) => seq === rfi.seq - 1).code;
      return gaps(approvedRanges(rfi.pkg, below), toRange(rfi)).length > 0;
    });
    expect(new Set(upper.map((rfi) => rfi.pkg)).size).toBe(2);
    expect(violations).toEqual([]);
  });

  test('keeps PKG-2 RFIs with the engineer who is assigned to it', async () => {
    const { id } = await db('users').where({ email: 'engineer2@demo.com' }).first();
    const foreign = rfis.filter(
      (rfi) => rfi.pkg === 'PKG-2' && [rfi.assigned_engineer_id, rfi.decided_by].includes(id),
    );
    expect(foreign).toEqual([]);
  });

  /** Approved stretches of a package older than 30 days without an RFI of the next layer. */
  const idleStretches = (pkg) =>
    LAYERS.slice(0, -1).flatMap(({ code }, i) => {
      const old = ranges(
        pkg,
        code,
        (rfi) => isApprovedLike(rfi.status) && ageInDays(rfi.decided_at) > IDLE_DAYS,
      );
      const nextLayer = anyRanges(pkg, LAYERS[i + 1].code);
      const idle = merge(old.flatMap((range) => gaps(nextLayer, range)));
      return idle.map((stretch) => [code, formatRange(stretch)]);
    });

  test('has idle stretches only where they were planned', () => {
    // All old GSB of PKG-1 is idle, because the package has no WMM; 2+000 to 2+500 is part of it.
    expect(idleStretches('PKG-1')).toEqual([
      ['SG', '5+000 to 6+000'],
      ['GSB', '0+000 to 3+000'],
    ]);
    expect(idleStretches('PKG-2')).toEqual([]);

    const example = rfis.find((rfi) => rfi.rfi_no?.startsWith('PKG-1/GSB') && rfi.ch_from === 2000);
    expect([toRange(example), Math.round(ageInDays(example.decided_at))]).toEqual([
      { from: 2000, to: 2500 },
      35,
    ]);
  });

  test('has three RFIs that wait too long', () => {
    const waiting = rfis.filter(
      (rfi) =>
        ['SUBMITTED', 'SCHEDULED'].includes(rfi.status) &&
        ageInDays(rfi.submitted_at) * 24 > WAITING_HOURS,
    );
    expect(waiting.map((rfi) => [rfi.layer, formatRange(toRange(rfi)), rfi.status])).toEqual([
      ['EMB', '12+000 to 12+500', 'SUBMITTED'],
      ['GSB', '4+500 to 5+000', 'SCHEDULED'],
      ['GSB', '6+000 to 6+500', 'SUBMITTED'],
    ]);
  });

  test('has rejected, resubmitted and partly approved examples', () => {
    const byId = new Map(rfis.map((rfi) => [rfi.id, rfi]));
    const rejected = rfis.filter((rfi) => rfi.status === 'REJECTED');
    const revisions = rfis.filter((rfi) => rfi.revision === 1);

    expect(rejected.filter((rfi) => rfi.revision === 0)).toHaveLength(3);
    expect(rejected.every((rfi) => rfi.reject_reason)).toBe(true);
    expect(revisions.map((rfi) => [byId.get(rfi.parent_rfi_id).status, rfi.status])).toEqual([
      ['REJECTED', 'APPROVED'],
      ['REJECTED', 'SUBMITTED'],
      ['PARTLY_APPROVED', 'REJECTED'],
    ]);
    for (const rfi of revisions) {
      expect(rfi.rfi_no).toBe(byId.get(rfi.parent_rfi_id).rfi_no);
    }
  });

  test('numbers the RFIs per package and layer in the order they were submitted', () => {
    const first = rfis.filter((rfi) => rfi.revision === 0 && rfi.submitted_at);
    for (const prefix of new Set(first.map((rfi) => `${rfi.pkg}/${rfi.layer}`))) {
      const numbers = first
        .filter((rfi) => `${rfi.pkg}/${rfi.layer}` === prefix)
        .sort((a, b) => a.submitted_at - b.submitted_at || a.id - b.id)
        .map((rfi) => rfi.rfi_no);
      expect(numbers).toEqual(numbers.map((_, i) => `${prefix}/${String(i + 1).padStart(4, '0')}`));
    }
    expect(rfis.filter((rfi) => (rfi.status === 'DRAFT') !== (rfi.rfi_no === null))).toEqual([]);
    const numbers = rfis.map((rfi) => rfi.rfi_no).filter(Boolean);
    expect(numbers.filter((no) => !/^PKG-[12]\/(EMB|SG|GSB|WMM|DBM|BC)\/\d{4}$/.test(no))).toEqual(
      [],
    );
  });

  test('continues the numbers after the seeded ones', async () => {
    const sequences = await db('rfi_number_seq');
    const numbered = rfis.filter((rfi) => rfi.rfi_no);
    expect(sequences.length).toBeGreaterThanOrEqual(9);
    for (const rfi of numbered) {
      const sequence = sequences.find(
        (seq) => seq.package_id === rfi.package_id && seq.layer_id === rfi.layer_id,
      );
      expect(sequence.next_no).toBeGreaterThan(Number(rfi.rfi_no.split('/').at(-1)));
    }
  });

  test('has people and times that fit the status', () => {
    const misfits = rfis.filter((rfi) => {
      const times = [rfi.created_at, rfi.submitted_at, rfi.inspected_at, rfi.decided_at];
      const reached = times.filter(Boolean);
      const isOrdered =
        rfi.version === 1 || reached.every((time, i) => i === 0 || reached[i - 1] <= time);
      const isDecided = ['APPROVED', 'REJECTED', 'PARTLY_APPROVED'].includes(rfi.status);
      const isPast = reached.every((time) => time <= new Date());
      return !isOrdered || !isPast || isDecided !== Boolean(rfi.decided_at && rfi.decided_by);
    });
    expect(misfits).toEqual([]);
  });

  describe('monthly plans', () => {
    let planned;

    /** Done km as a share of what was planned until now. */
    const ratio = (pkg, layer) => kmDone(pkg, layer) / planned[`${pkg} ${layer}`];

    beforeAll(async () => {
      const { rows } = await db.raw(`
        SELECT p.code || ' ' || l.code AS key, sum(m.planned_km) AS km FROM monthly_plans m
        JOIN layers l ON l.id = m.layer_id JOIN packages p ON p.id = m.package_id
        WHERE m.month <= now() GROUP BY p.code, l.code`);
      planned = Object.fromEntries(rows.map((row) => [row.key, row.km]));
    });

    test('put PKG-1 on track for EMB and SG and behind for GSB', () => {
      for (const layer of ['EMB', 'SG']) {
        expect(ratio('PKG-1', layer)).toBeGreaterThan(0.9);
        expect(ratio('PKG-1', layer)).toBeLessThan(1.1);
      }
      expect(ratio('PKG-1', 'GSB')).toBeLessThan(0.8);
    });

    test('plan no upper layers on PKG-1 until now, but later', async () => {
      for (const layer of ['WMM', 'DBM', 'BC']) expect(planned[`PKG-1 ${layer}`]).toBe(0);
      const { rows } = await db.raw(`
        SELECT l.code FROM monthly_plans m
        JOIN layers l ON l.id = m.layer_id JOIN packages p ON p.id = m.package_id
        WHERE p.code = 'PKG-1' AND l.seq > 3 GROUP BY l.code, l.seq
        HAVING sum(m.planned_km) > 0 ORDER BY l.seq`);
      expect(rows.map(({ code }) => code)).toEqual(['WMM', 'DBM', 'BC']);
    });

    test('put PKG-2 on track for EMB, behind for GSB and ahead for BC', () => {
      expect(ratio('PKG-2', 'EMB')).toBeGreaterThan(0.9);
      expect(ratio('PKG-2', 'EMB')).toBeLessThan(1.1);
      expect(ratio('PKG-2', 'GSB')).toBeLessThan(0.8);
      expect(ratio('PKG-2', 'BC')).toBeGreaterThan(1.2);
      for (const { code } of LAYERS) expect(planned[`PKG-2 ${code}`]).toBeGreaterThan(0);
    });
  });
});
