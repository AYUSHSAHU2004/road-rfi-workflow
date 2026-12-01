/** Helpers for the demo seeds. They live outside seeds/, where Knex would run them as a seed. */
import { parseChainage } from '@rfi/shared';
import { clock } from '../common/clock.js';

const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;
const STAGE_COLUMNS = ['submitted_at', 'scheduled_at', 'inspected_at', 'decided_at'];
const NUMBER_DIGITS = 4;

/** Returns the time a number of hours ago; a negative number is in the future. */
export function hoursAgo(hours) {
  return new Date(clock.now().getTime() - hours * HOUR_MS);
}

/** Returns the time a number of days ago. */
export function daysAgo(days) {
  return hoursAgo(days * HOURS_PER_DAY);
}

/**
 * Builds a seed that fills its table once: it runs in a transaction and does nothing when the
 * table already has rows. That makes seeding twice safe without deleting anything (audit_log
 * refuses deletes).
 * @param {string} table
 * @param {(trx: import('knex').Knex.Transaction) => Promise<void>} fill
 */
export function seedOnce(table, fill) {
  return (knex) =>
    knex.transaction(async (trx) => {
      if (!(await trx(table).first())) await fill(trx);
    });
}

/** Indexes rows by the given key. */
const indexBy = (rows, getKey) => Object.fromEntries(rows.map((row) => [getKey(row), row]));

/**
 * Loads what RFIs and plans refer to: users by login name ("engineer1"), packages by code with
 * the contractor who raises their RFIs, layers by code.
 */
export async function loadRefs(trx) {
  const users = await trx('users').select();
  const packages = await trx('packages').select();
  const layers = await trx('layers').select();

  const contractorOf = (pkg) => users.find((user) => user.company_id === pkg.contractor_company_id);
  return {
    users: indexBy(users, (user) => user.email.split('@')[0]),
    packages: indexBy(
      packages.map((pkg) => ({ ...pkg, contractor: contractorOf(pkg) })),
      (pkg) => pkg.code,
    ),
    layers: indexBy(layers, (layer) => layer.code),
  };
}

/** Returns believable workflow times for an RFI decided a number of days ago. */
export function decidedTimes(days) {
  return {
    submitted_at: daysAgo(days + 4),
    scheduled_at: daysAgo(days + 1),
    inspected_at: daysAgo(days + 1),
    decided_at: daysAgo(days),
  };
}

/** Returns the columns that follow from how far an RFI has come. */
function progressColumns({ submitted_at, inspected_at, decided_at }, createdAt) {
  return {
    inspection_notes: inspected_at ? 'Levels, thickness and compaction checked at site.' : null,
    created_at: createdAt,
    updated_at: decided_at ?? inspected_at ?? submitted_at ?? createdAt,
  };
}

/**
 * Inserts one RFI without a number; numberRfis() adds the numbers.
 * @param {import('knex').Knex.Transaction} trx
 * @param {Awaited<ReturnType<typeof loadRefs>>} refs
 * @param {object} spec
 * @param {string} spec.pkg package code
 * @param {string} spec.layer layer code
 * @param {string} spec.from chainage label
 * @param {string} spec.to chainage label
 * @param {string} spec.status
 * @param {object} [spec.times] submitted_at, scheduled_at, inspected_at and decided_at as far as reached
 * @param {string} [spec.engineer] login name; needed once the RFI is scheduled
 * @returns {Promise<object>} the inserted row. Other fields of the spec are column values.
 */
export async function insertRfi(trx, refs, spec) {
  const { pkg, layer, from, to, status, times = {}, engineer, ...columns } = spec;
  const { id: packageId, contractor } = refs.packages[pkg];
  const createdAt = columns.created_at ?? times.submitted_at ?? clock.now();

  const [row] = await trx('rfis')
    .insert({
      package_id: packageId,
      layer_id: refs.layers[layer].id,
      ch_from: parseChainage(from),
      ch_to: parseChainage(to),
      status,
      description: `${refs.layers[layer].name} from ${from} to ${to}`,
      raised_by: contractor.id,
      assigned_engineer_id: times.scheduled_at ? refs.users[engineer].id : null,
      decided_by: times.decided_at ? refs.users[engineer].id : null,
      version: 1 + STAGE_COLUMNS.filter((column) => times[column]).length,
      ...times,
      ...progressColumns(times, createdAt),
      ...columns,
    })
    .returning('*');
  return row;
}

/** Gives first revisions their numbers per package and layer, in the order they were submitted. */
async function numberFirstRevisions(trx) {
  const rfis = await trx('rfis')
    .join('packages', 'packages.id', 'rfis.package_id')
    .join('layers', 'layers.id', 'rfis.layer_id')
    .where('rfis.revision', 0)
    .whereNotNull('rfis.submitted_at')
    .orderBy(['rfis.submitted_at', 'rfis.id'])
    .select('rfis.id', 'package_id', 'layer_id', 'packages.code as pkg', 'layers.code as layer');

  const sequences = new Map();
  for (const { id, package_id, layer_id, pkg, layer } of rfis) {
    const prefix = `${pkg}/${layer}`;
    const number = sequences.get(prefix)?.next_no ?? 1;
    sequences.set(prefix, { package_id, layer_id, next_no: number + 1 });
    const rfiNo = `${prefix}/${String(number).padStart(NUMBER_DIGITS, '0')}`;
    await trx('rfis').where({ id }).update({ rfi_no: rfiNo });
  }
  return [...sequences.values()];
}

/** Numbers all RFIs: later revisions take the number of their parent. Also sets the next numbers. */
export async function numberRfis(trx) {
  const sequences = await numberFirstRevisions(trx);
  await trx.raw(
    'UPDATE rfis SET rfi_no = parent.rfi_no FROM rfis AS parent WHERE rfis.parent_rfi_id = parent.id',
  );
  await trx('rfi_number_seq').insert(sequences);
}

/** Runs all seeds in one transaction, so a failing seed leaves the database as it was. */
export function seedDatabase(db) {
  return db.transaction((trx) => trx.seed.run());
}
