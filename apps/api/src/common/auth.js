import jwt from 'jsonwebtoken';
import { findById, listPackagesForUser } from '../modules/users/users.repo.js';
import { assertActive } from '../modules/users/users.service.js';
import { forbidden, unauthorized } from './errors.js';
import { verifyAccessToken } from './tokens.js';

const BEARER = /^Bearer (\S+)$/i;

const unauthenticated = () => unauthorized('UNAUTHENTICATED', 'Please log in');

/** Returns the user id of the request's access token, or throws a 401. */
function readUserId(req) {
  const token = req.get('Authorization')?.match(BEARER)?.[1];
  if (!token) throw unauthenticated();
  try {
    return verifyAccessToken(token);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw unauthorized('TOKEN_EXPIRED', 'Your session has expired');
    }
    throw unauthenticated();
  }
}

/**
 * Middleware: needs a valid access token. Loads the current user from the database, so a changed
 * role or a disabled account counts at once, and sets
 * req.user = { id, name, role, companyId, packageIds }.
 */
export async function requireAuth(req, res, next) {
  const user = await findById(readUserId(req));
  if (!user) throw unauthenticated();
  assertActive(user);

  const packages = await listPackagesForUser(user.id);
  const { id, name, role, companyId } = user;
  req.user = { id, name, role, companyId, packageIds: packages.map((pkg) => pkg.id) };
  next();
}

/**
 * Middleware: needs one of the roles. Use it after requireAuth.
 * @param {...string} roles
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw forbidden('FORBIDDEN_ROLE', `This action needs role ${roles.join(' or ')}`);
    }
    next();
  };
}
