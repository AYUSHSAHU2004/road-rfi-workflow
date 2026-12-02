import { ROLES } from '@rfi/shared';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../common/auth.js';
import { idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import * as controller from './progress.controller.js';
import { progressQuerySchema, stripRfisQuerySchema } from './progress.schemas.js';

const managementOnly = requireRole(ROLES.PM, ROLES.ADMIN, ROLES.ENGINEER);
const withId = (query) => validate({ params: idParamsSchema, ...(query && { query }) });

/** Mounted at /packages. Progress and strip are for every role that can see the package. */
export const progressRoutes = Router();

progressRoutes.use(requireAuth);

progressRoutes.get('/:id/progress', withId(progressQuerySchema), controller.getProgress);
progressRoutes.get('/:id/strip', withId(), controller.getStrip);
progressRoutes.get('/:id/strip/rfis', withId(stripRfisQuerySchema), controller.listStripRfis);
progressRoutes.get(
  '/:id/planned-vs-actual',
  managementOnly,
  withId(progressQuerySchema),
  controller.getPlannedVsActual,
);
progressRoutes.get('/:id/stuck', managementOnly, withId(), controller.getStuck);
progressRoutes.get('/:id/summary', managementOnly, withId(), controller.getSummary);
