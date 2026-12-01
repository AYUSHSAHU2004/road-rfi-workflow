import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { getMe } from './users.controller.js';

export const meRoutes = Router().get('/', requireAuth, getMe);
