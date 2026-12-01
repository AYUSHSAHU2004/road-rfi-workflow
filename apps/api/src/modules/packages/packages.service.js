import { contains, formatChainage, formatRange } from '@rfi/shared';
import {
  badRequest,
  conflict,
  notFound,
  unprocessable,
  validationError,
} from '../../common/errors.js';
import { assertPackageVisible, visiblePackageIds } from '../../common/scope.js';
import { db } from '../../db/knex.js';
import { insertAudited, updateAudited } from '../audit/auditedWrites.js';
import { findCompanyById } from '../companies/companies.repo.js';
import { findOutside, hasRfis } from '../rfi/rfi.repo.js';
import * as repo from './packages.repo.js';

const MAX_LISTED_RFIS = 10;

const writeContext = (user, requestId) => ({
  table: 'packages',
  entity: 'package',
  actorId: user.id,
  requestId,
});

const toBounds = (row) => ({ from: row.start_ch, to: row.end_ch });

function toDto(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    startCh: row.start_ch,
    endCh: row.end_ch,
    startChLabel: formatChainage(row.start_ch),
    endChLabel: formatChainage(row.end_ch),
    lengthM: row.end_ch - row.start_ch,
    contractorCompany: { id: row.contractor_company_id, name: row.contractor_name },
  };
}

async function findDto(trx, id) {
  const [row] = await repo.listPackagesWithContractor(trx, [id]);
  return toDto(row);
}

/** Lists the packages the user may see. */
export async function listPackages(user) {
  const rows = await repo.listPackagesWithContractor(db, await visiblePackageIds(user));
  return rows.map(toDto);
}

/** Returns one package the user may see. */
export async function getPackage(user, id) {
  await assertPackageVisible(user, id);
  return findDto(db, id);
}

/** Throws unless the company exists and is a contractor. */
async function assertContractor(trx, companyId) {
  const company = await findCompanyById(trx, companyId);
  if (!company) throw badRequest('UNKNOWN_COMPANY', `Unknown company ${companyId}`);
  if (company.type !== 'CONTRACTOR') {
    throw unprocessable('NOT_A_CONTRACTOR', `${company.name} is not a contractor`);
  }
}

/** Throws 409 when RFIs of the package would reach outside its new bounds. */
async function assertRfisInside(trx, pkg, bounds) {
  const outside = await findOutside(trx, pkg.id, bounds);
  if (outside.length === 0) return;
  const rfis = outside.slice(0, MAX_LISTED_RFIS).map((rfi) => ({
    id: rfi.id,
    displayNo: rfi.display_no,
    fromLabel: formatChainage(rfi.ch_from),
    toLabel: formatChainage(rfi.ch_to),
  }));
  const { display_no: firstNo } = outside[0];
  throw conflict(
    'RFIS_OUTSIDE',
    `${outside.length} RFI(s) would be outside ${formatRange(bounds)}, for example ${firstNo}`,
    { count: outside.length, rfis },
  );
}

/** Throws 409 when code or contractor of a package with RFIs would change. */
async function assertIdentityKept(trx, before, after) {
  const isSame =
    before.code === after.code && before.contractor_company_id === after.contractor_company_id;
  if (!isSame && (await hasRfis(trx, { package_id: before.id }))) {
    throw conflict(
      'PACKAGE_HAS_RFIS',
      `${before.code} has RFIs, so its code and contractor cannot change`,
    );
  }
}

/** Column values of the given fields; fields that were left out are undefined. */
function toColumns({ code, name, startCh, endCh, contractorCompanyId }) {
  return {
    code,
    name,
    start_ch: startCh,
    end_ch: endCh,
    contractor_company_id: contractorCompanyId,
  };
}

/** Creates a package. Admin only. */
export function createPackage(user, input, requestId) {
  return db.transaction(async (trx) => {
    await assertContractor(trx, input.contractorCompanyId);
    const row = await insertAudited(trx, writeContext(user, requestId), toColumns(input));
    return findDto(trx, row.id);
  });
}

/** Changes a package. Admin only. */
export function updatePackage(user, id, input, requestId) {
  return db.transaction(async (trx) => {
    const before = await repo.lockPackage(trx, id);
    if (!before) throw notFound('NOT_FOUND', 'Not found');

    const { code = before.code, contractorCompanyId = before.contractor_company_id } = input;
    const { startCh = before.start_ch, endCh = before.end_ch } = input;
    const after = {
      code,
      contractor_company_id: contractorCompanyId,
      start_ch: startCh,
      end_ch: endCh,
    };
    if (startCh >= endCh) {
      throw validationError([{ field: 'endCh', message: 'must be after startCh' }]);
    }
    await assertContractor(trx, contractorCompanyId);
    await assertIdentityKept(trx, before, after);
    if (!contains(toBounds(after), toBounds(before))) {
      await assertRfisInside(trx, before, toBounds(after));
    }
    await updateAudited(trx, writeContext(user, requestId), before, toColumns(input));
    return findDto(trx, id);
  });
}
