import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { clock } from './clock.js';

const ALGORITHM = 'HS256';
const ACCESS_TTL = '15m';
const REFRESH_TTL_SECONDS = 7 * 24 * 3600;
const REFRESH_TYPE = 'refresh';

export const REFRESH_TTL_MS = REFRESH_TTL_SECONDS * 1000;

const nowInSeconds = () => Math.floor(clock.now().getTime() / 1000);

function sign(payload, secret, expiresIn) {
  return jwt.sign({ ...payload, iat: nowInSeconds() }, secret, { algorithm: ALGORITHM, expiresIn });
}

function verify(token, secret) {
  return jwt.verify(token, secret, { algorithms: [ALGORITHM], clockTimestamp: nowInSeconds() });
}

/**
 * Creates the short-lived token that the web app sends with every request.
 * @param {{ id: number, role: string, companyId: number }} user
 */
export function signAccessToken({ id, role, companyId }) {
  return sign({ sub: String(id), role, companyId }, config.JWT_SECRET, ACCESS_TTL);
}

/**
 * Creates the long-lived token for the httpOnly cookie.
 * @param {{ id: number }} user
 */
export function signRefreshToken({ id }) {
  const payload = { sub: String(id), type: REFRESH_TYPE };
  return sign(payload, config.JWT_REFRESH_SECRET, REFRESH_TTL_SECONDS);
}

/**
 * Returns the user id of a valid access token.
 * @throws {jwt.TokenExpiredError | jwt.JsonWebTokenError}
 */
export function verifyAccessToken(token) {
  return Number(verify(token, config.JWT_SECRET).sub);
}

/**
 * Returns the user id of a valid refresh token.
 * @throws {jwt.TokenExpiredError | jwt.JsonWebTokenError}
 */
export function verifyRefreshToken(token) {
  const { sub, type } = verify(token, config.JWT_REFRESH_SECRET);
  if (type !== REFRESH_TYPE) throw new jwt.JsonWebTokenError('not a refresh token');
  return Number(sub);
}
