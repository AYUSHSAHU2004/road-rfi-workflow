import { signAccessToken } from '../../src/common/tokens.js';

/**
 * Returns the Authorization header value for a user row from the factories.
 * Use it as request(app).get(path).set('Authorization', bearer(user)).
 */
export function bearer({ id, role, company_id }) {
  return `Bearer ${signAccessToken({ id, role, companyId: company_id })}`;
}
