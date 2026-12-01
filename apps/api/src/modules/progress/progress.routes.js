import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import * as controller from './progress.controller.js';
import { progressQuerySchema, stripRfisQuerySchema } from './progress.schemas.js';

const withId = (query) => validate({ params: idParamsSchema, ...(query && { query }) });

/** Mounted at /packages. Every role may read the packages it can see. */
export const progressRoutes = Router();

progressRoutes.use(requireAuth);

progressRoutes.get('/:id/progress', withId(progressQuerySchema), controller.getProgress);
progressRoutes.get('/:id/strip', withId(), controller.getStrip);
progressRoutes.get('/:id/strip/rfis', withId(stripRfisQuerySchema), controller.listStripRfis);
