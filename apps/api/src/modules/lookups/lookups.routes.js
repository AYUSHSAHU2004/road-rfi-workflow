import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../common/auth.js';
import { idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import * as controller from './lookups.controller.js';

const engineersQuerySchema = z.object({ packageId: z.coerce.number().int().positive() });

/** Lists for forms and filters, for every logged-in user. */
export const lookupRoutes = Router();

lookupRoutes.get('/layers', requireAuth, controller.listLayers);
lookupRoutes.get('/packages', requireAuth, controller.listPackages);
lookupRoutes.get(
  '/packages/:id',
  requireAuth,
  validate({ params: idParamsSchema }),
  controller.getPackage,
);
lookupRoutes.get(
  '/engineers',
  requireAuth,
  validate({ query: engineersQuerySchema }),
  controller.listEngineers,
);
