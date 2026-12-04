import { ROLES } from '@rfi/shared';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../common/auth.js';
import { idempotent } from '../../common/idempotency.js';
import { idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import * as controller from './variant.controller.js';
import {
  checkSchema,
  codeParamsSchema,
  revokeSchema,
  setVariantSchema,
} from './variant.schemas.js';

/**
 * Routes of the variants: the switches, the revoke of variant B and the live submit check. Mounted
 * before the RFI and admin routes, so /rfis/check is not taken for an id.
 */
export const variantRoutes = Router();

variantRoutes.get('/variants', requireAuth, controller.list);

variantRoutes.put(
  '/admin/variants/:code',
  requireAuth,
  requireRole(ROLES.ADMIN),
  validate({ params: codeParamsSchema, body: setVariantSchema }),
  controller.set,
);

variantRoutes.post(
  '/rfis/check',
  requireAuth,
  requireRole(ROLES.CONTRACTOR),
  validate({ body: checkSchema }),
  controller.check,
);

variantRoutes.post(
  '/rfis/:id/revoke',
  requireAuth,
  requireRole(ROLES.ENGINEER),
  validate({ params: idParamsSchema, body: revokeSchema }),
  idempotent,
  controller.revokeRfi,
);
