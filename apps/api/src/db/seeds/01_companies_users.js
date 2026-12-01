import { ROLES } from '@rfi/shared';
import bcrypt from 'bcrypt';
import { seedOnce } from '../seedHelpers.js';

const DEMO_PASSWORD = 'demo123';
const BCRYPT_COST = 10;

const CLIENT = 'Rodic Client (NHAI)';
const SHREE = 'Shree Infra Pvt Ltd';
const BHARAT = 'Bharat Roadways Ltd';

const COMPANIES = [
  { name: CLIENT, type: 'CLIENT' },
  { name: SHREE, type: 'CONTRACTOR' },
  { name: BHARAT, type: 'CONTRACTOR' },
];

const USERS = [
  { login: 'contractor1', name: 'Suresh Patel', role: ROLES.CONTRACTOR, company: SHREE },
  { login: 'contractor2', name: 'Amit Verma', role: ROLES.CONTRACTOR, company: BHARAT },
  { login: 'engineer1', name: 'Ravi Kumar', role: ROLES.ENGINEER, company: CLIENT },
  { login: 'engineer2', name: 'Anita Singh', role: ROLES.ENGINEER, company: CLIENT },
  { login: 'pm', name: 'Priya Menon', role: ROLES.PM, company: CLIENT },
  { login: 'admin', name: 'Admin User', role: ROLES.ADMIN, company: CLIENT },
];

/** Demo companies and logins. */
export const seed = seedOnce('users', async (trx) => {
  const companies = await trx('companies').insert(COMPANIES).returning('*');
  const companyId = (name) => companies.find((company) => company.name === name).id;

  const users = USERS.map(async ({ login, name, role, company }) => ({
    name,
    email: `${login}@demo.com`,
    password_hash: await bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST),
    role,
    company_id: companyId(company),
  }));
  await trx('users').insert(await Promise.all(users));
});
