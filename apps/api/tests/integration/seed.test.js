import { formatRange, gaps, isApprovedLike, LAYERS, totalLength } from '@rfi/shared';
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

beforeAll(resetDb);
afterAll(closeDb);

describe('seedDatabase', () => {
  test('leaves nothing behind when a seed fails', async () => {
    await db('layers').insert({ code: 'EMB', name: 'In the way', seq: 1 });
    await expect(seedDatabase(db)).rejects.toThrow('layers_code_unique');
    expect(await countRows()).toMatchObject({ users: 0, companies: 0, packages: 0 });
    await db('layers').del();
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

  /** Ranges of the PKG-1 RFIs of a layer that pass the filter. */
  const ranges = (layer, filter) =>
    rfis.filter((rfi) => rfi.pkg === 'PKG-1' && rfi.layer === layer && filter(rfi)).map(toRange);

  const approvedRanges = (layer) => ranges(layer, (rfi) => isApprovedLike(rfi.status));
  const anyRanges = (layer) => ranges(layer, () => true);

  beforeAll(async () => {
    rfis = await loadRfis();
  });

  test('has 6 users, 2 packages, 6 layers and about 65 RFIs', async () => {
    expect(await countRows()).toMatchObject({
      companies: 3,
      users: 6,
      packages: 2,
      layers: 6,
      user_packages: 7,
      monthly_plans: 120,
      audit_log: rfis.length,
    });
    expect(rfis.length).toBeGreaterThanOrEqual(60);
    expect(rfis.length).toBeLessThanOrEqual(75);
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

    expect(approvedRanges('GSB').filter(inPanel)).toEqual([
      { from: 10000, to: 10500 },
      { from: 10700, to: 11000 },
    ]);
    expect(anyRanges('GSB').filter(inPanel)).toHaveLength(2);
    expect(anyRanges('WMM').filter(inPanel)).toEqual([]);
    expect(gaps(approvedRanges('GSB'), panel).map(formatRange)).toEqual(['10+500 to 10+700']);
    expect(gaps(approvedRanges('EMB'), { from: 8000, to: 12000 })).toEqual([]);
    expect(gaps(approvedRanges('SG'), { from: 8000, to: 12000 })).toEqual([]);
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

  test('has idle stretches only where they were planned', () => {
    const idle = LAYERS.slice(0, -1).flatMap(({ code }, i) => {
      const old = ranges(
        code,
        (rfi) => isApprovedLike(rfi.status) && ageInDays(rfi.decided_at) > IDLE_DAYS,
      );
      const nextLayer = anyRanges(LAYERS[i + 1].code);
      return old.flatMap((range) => gaps(nextLayer, range)).map((gap) => [code, formatRange(gap)]);
    });
    expect(idle).toEqual([
      ['SG', '5+000 to 6+000'],
      ['GSB', '2+000 to 2+500'],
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

  test('puts PKG-1 on track for EMB, behind for GSB and ahead for BC', async () => {
    const { rows } = await db.raw(`
      SELECT l.code, sum(m.planned_km) AS km FROM monthly_plans m
      JOIN layers l ON l.id = m.layer_id JOIN packages p ON p.id = m.package_id
      WHERE p.code = 'PKG-1' AND m.month <= now() GROUP BY l.code`);
    const planned = Object.fromEntries(rows.map((row) => [row.code, row.km]));
    const ratio = (layer) => totalLength(approvedRanges(layer)) / 1000 / planned[layer];

    expect(ratio('EMB')).toBeGreaterThan(0.9);
    expect(ratio('EMB')).toBeLessThan(1.1);
    expect(ratio('GSB')).toBeLessThan(0.8);
    expect(ratio('BC')).toBeGreaterThan(1.2);
  });
});
