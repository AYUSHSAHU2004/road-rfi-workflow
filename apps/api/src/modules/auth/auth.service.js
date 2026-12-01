import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { unauthorized } from '../../common/errors.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../common/tokens.js';
import { db } from '../../db/knex.js';
import { record } from '../audit/audit.service.js';
import { findByEmail, findById } from '../users/users.repo.js';
import { assertActive, getProfile } from '../users/users.service.js';

/** Hash of a random text. Compared for an unknown email, so both answers take equally long. */
const UNUSED_HASH = '$2b$10$v8qFjtJ7em99vRypTNFql.NW215YCAxMzYWFujSiWWPxYTt231Laq';

const invalidRefresh = () => unauthorized('INVALID_REFRESH', 'Please log in again');

/**
 * Checks email and password.
 * @param {{ email: string, password: string }} credentials
 * @param {string} requestId
 * @returns {Promise<{ accessToken: string, refreshToken: string, user: object }>}
 */
export async function login({ email, password }, requestId) {
  const user = await findByEmail(email);
  const isMatch = await bcrypt.compare(password, user?.passwordHash ?? UNUSED_HASH);
  if (!user || !isMatch) throw unauthorized('INVALID_CREDENTIALS', 'Email or password is wrong');
  assertActive(user);

  const { id } = user;
  await record(db, { entity: 'user', entityId: id, action: 'LOGIN', actorId: id, requestId });
  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
    user: await getProfile(id),
  };
}

/** Returns the user id of a refresh token, or throws 401 INVALID_REFRESH. */
function readRefreshToken(token) {
  if (!token) throw invalidRefresh();
  try {
    return verifyRefreshToken(token);
  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError) throw invalidRefresh();
    throw err;
  }
}

/**
 * Returns a new access token for a valid refresh token of an active user.
 * @param {string | undefined} refreshToken
 */
export async function refresh(refreshToken) {
  const user = await findById(readRefreshToken(refreshToken));
  if (!user?.active) throw invalidRefresh();
  return { accessToken: signAccessToken(user) };
}
