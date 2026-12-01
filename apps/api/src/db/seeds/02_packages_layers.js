import { LAYERS } from '@rfi/shared';
import { seedOnce } from '../seedHelpers.js';

const PACKAGES = [
  {
    code: 'PKG-1',
    name: 'NH-33 Ranchi–Jamshedpur Section A',
    contractor: 'Shree Infra Pvt Ltd',
    members: ['contractor1', 'engineer1', 'engineer2', 'pm'],
  },
  {
    code: 'PKG-2',
    name: 'NH-33 Section B',
    contractor: 'Bharat Roadways Ltd',
    members: ['contractor2', 'engineer1', 'pm'],
  },
];

/** Inserts one package (0+000 to 20+000) and its members. */
async function insertPackage(trx, { code, name, contractor, members }) {
  const company = await trx('companies').where({ name: contractor }).first();
  const [pkg] = await trx('packages')
    .insert({ code, name, contractor_company_id: company.id })
    .returning('*');
  const emails = members.map((login) => `${login}@demo.com`);
  const users = await trx('users').whereIn('email', emails);
  await trx('user_packages').insert(
    users.map((user) => ({ user_id: user.id, package_id: pkg.id })),
  );
}

/** The six road layers, both packages and who works on them. */
export const seed = seedOnce('packages', async (trx) => {
  await trx('layers').insert(LAYERS.map(({ code, name, seq }) => ({ code, name, seq })));
  for (const pkg of PACKAGES) await insertPackage(trx, pkg);
});
