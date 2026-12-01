/**
 * Test data builders. Each inserts with Knex and returns the full row. Anything not given gets a
 * valid default; extra fields are column names and are inserted as they are.
 */
import { LAYERS, parseChainage, RFI_STATUS, ROLES } from '@rfi/shared';
import { db } from '../../src/db/knex.js';

// Above any number the app gives out in a test, so factory RFIs never clash with submitted ones.
const FIRST_RFI_NUMBER = 9000;

let counter = 0;

/** Returns a number that is unique within the test file. */
function nextNumber() {
  counter += 1;
  return counter;
}

/** Accepts metres or a label like "10+000". */
const toMetres = (chainage) => (typeof chainage === 'string' ? parseChainage(chainage) : chainage);

async function insert(table, values) {
  const [row] = await db(table).insert(values).returning('*');
  return row;
}

/** Inserts a company (a contractor by default). */
export function makeCompany(fields = {}) {
  return insert('companies', { name: `Company ${nextNumber()}`, type: 'CONTRACTOR', ...fields });
}

/** Inserts a user. Without company_id it gets a new company of the fitting type. */
export async function makeUser({ role = ROLES.CONTRACTOR, company_id, ...fields } = {}) {
  const number = nextNumber();
  const type = role === ROLES.CONTRACTOR ? 'CONTRACTOR' : 'CLIENT';
  return insert('users', {
    name: `User ${number}`,
    email: `user${number}@test.com`,
    password_hash: 'not-a-real-hash',
    role,
    company_id: company_id ?? (await makeCompany({ type })).id,
    ...fields,
  });
}

/** Inserts a package from 0+000 to 20+000. `start` and `end` take metres or labels. */
export async function makePackage({
  start = 0,
  end = 20000,
  contractor_company_id,
  ...fields
} = {}) {
  const number = nextNumber();
  return insert('packages', {
    code: `PKG-${number}`,
    name: `Package ${number}`,
    start_ch: toMetres(start),
    end_ch: toMetres(end),
    contractor_company_id: contractor_company_id ?? (await makeCompany()).id,
    ...fields,
  });
}

/** Gives a user access to a package. */
export function assignUserToPackage(user, pkg) {
  return insert('user_packages', { user_id: user.id, package_id: pkg.id });
}

/** Returns a layer by code, for example "GSB", and inserts it first if it is missing. */
export async function getLayer(code) {
  const layer = LAYERS.find((candidate) => candidate.code === code);
  await db('layers').insert(layer).onConflict('code').ignore();
  return db('layers').where({ code }).first();
}

/**
 * Inserts an RFI; a SUBMITTED one on GSB by default. Every status except DRAFT gets an RFI number.
 * @param {object} fields
 * @param {string} [fields.layer] layer code
 * @param {number | string} [fields.from] metres or label
 * @param {number | string} [fields.to] metres or label
 * @param {string} [fields.status]
 * @param {object} [fields.pkg] package row; a new package if left out
 * @param {object} [fields.raisedBy] user row; a new contractor of the package if left out
 */
export async function makeRfi({
  layer = 'GSB',
  from = 10000,
  to = 10500,
  status = RFI_STATUS.SUBMITTED,
  pkg,
  raisedBy,
  ...fields
} = {}) {
  const rfiPackage = pkg ?? (await makePackage());
  const user = raisedBy ?? (await makeUser({ company_id: rfiPackage.contractor_company_id }));
  const { id: layerId } = await getLayer(layer);
  const number = `${rfiPackage.code}/${layer}/${FIRST_RFI_NUMBER + nextNumber()}`;

  return insert('rfis', {
    rfi_no: status === RFI_STATUS.DRAFT ? null : number,
    package_id: rfiPackage.id,
    layer_id: layerId,
    ch_from: toMetres(from),
    ch_to: toMetres(to),
    status,
    raised_by: user.id,
    ...fields,
  });
}
