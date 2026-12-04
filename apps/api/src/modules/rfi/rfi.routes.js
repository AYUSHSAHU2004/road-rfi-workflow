import { ROLES } from '@rfi/shared';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../common/auth.js';
import { idempotent } from '../../common/idempotency.js';
import { emptyBodySchema, idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import * as controller from './rfi.controller.js';
import {
  approveSchema,
  createDraftSchema,
  inspectSchema,
  listQuerySchema,
  partialApproveSchema,
  rejectSchema,
  resubmitSchema,
  scheduleSchema,
  updateDraftSchema,
} from './rfi.schemas.js';

const contractorOnly = requireRole(ROLES.CONTRACTOR);
const engineerOnly = requireRole(ROLES.ENGINEER);
const withId = validate({ params: idParamsSchema });
const withIdOnly = validate({ params: idParamsSchema, body: emptyBodySchema });
const withIdAnd = (body) => validate({ params: idParamsSchema, body });

export const rfiRoutes = Router();

rfiRoutes.use(requireAuth);

rfiRoutes.get('/', validate({ query: listQuerySchema }), controller.list);
rfiRoutes.get('/:id', withId, controller.get);
rfiRoutes.get('/:id/audit', withId, controller.getAudit);

rfiRoutes.post('/', contractorOnly, validate({ body: createDraftSchema }), controller.createDraft);
rfiRoutes.put('/:id', contractorOnly, withIdAnd(updateDraftSchema), controller.updateDraft);
rfiRoutes.delete('/:id', contractorOnly, withIdOnly, controller.deleteDraft);
rfiRoutes.post('/:id/submit', contractorOnly, withIdOnly, idempotent, controller.submit);
// Decisions take an optional Idempotency-Key header (common/idempotency.js).
rfiRoutes.post(
  '/:id/resubmit',
  contractorOnly,
  withIdAnd(resubmitSchema),
  idempotent,
  controller.resubmit,
);
rfiRoutes.post(
  '/:id/schedule',
  engineerOnly,
  withIdAnd(scheduleSchema),
  idempotent,
  controller.schedule,
);
rfiRoutes.post(
  '/:id/inspect',
  engineerOnly,
  withIdAnd(inspectSchema),
  idempotent,
  controller.inspect,
);
rfiRoutes.post(
  '/:id/approve',
  engineerOnly,
  withIdAnd(approveSchema),
  idempotent,
  controller.approve,
);
rfiRoutes.post('/:id/reject', engineerOnly, withIdAnd(rejectSchema), idempotent, controller.reject);
rfiRoutes.post(
  '/:id/partial-approve',
  engineerOnly,
  withIdAnd(partialApproveSchema),
  idempotent,
  controller.partialApprove,
);
