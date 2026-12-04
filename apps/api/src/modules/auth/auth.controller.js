import { REFRESH_TTL_MS } from '../../common/tokens.js';
import { config } from '../../config.js';
import * as authService from './auth.service.js';

const REFRESH_COOKIE = 'rfi_refresh';

const COOKIE_OPTIONS = {
  httpOnly: true,
  path: '/api/v1/auth',
  sameSite: 'lax',
  secure: config.COOKIE_SECURE,
};

/** POST /auth/login */
export async function login(req, res) {
  const { refreshToken, ...session } = await authService.login(req.body, req.id);
  res.cookie(REFRESH_COOKIE, refreshToken, { ...COOKIE_OPTIONS, maxAge: REFRESH_TTL_MS });
  res.json(session);
}

/** POST /auth/refresh */
export async function refresh(req, res) {
  res.json(await authService.refresh(req.cookies[REFRESH_COOKIE]));
}

/** POST /auth/logout: ends the refresh token of the cookie and clears it. */
export async function logout(req, res) {
  await authService.logout(req.cookies[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, COOKIE_OPTIONS);
  res.status(204).end();
}
