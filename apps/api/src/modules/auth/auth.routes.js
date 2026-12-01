import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../../common/errors.js';
import { validate } from '../../common/validate.js';
import { login, logout, refresh } from './auth.controller.js';
import { loginSchema } from './auth.schemas.js';

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MS = 60_000;

/** Limits login attempts per IP address; every attempt counts. */
function createLoginLimiter() {
  return rateLimit({
    limit: LOGIN_LIMIT,
    windowMs: LOGIN_WINDOW_MS,
    standardHeaders: true,
    legacyHeaders: false,
    handler: () => {
      throw new AppError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Too many login attempts. Please wait a minute and try again.',
      );
    },
  });
}

/** Builds the auth router. Each app gets its own login counter. */
export function createAuthRoutes() {
  return Router()
    .post('/login', createLoginLimiter(), validate({ body: loginSchema }), login)
    .post('/refresh', refresh)
    .post('/logout', logout);
}
