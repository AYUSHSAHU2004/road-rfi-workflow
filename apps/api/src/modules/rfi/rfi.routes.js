import { ROLES } from '@rfi/shared';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../common/auth.js';
import { idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import * as controller from './rfi.controller.js';
import { createDraftSchema, listQuerySchema, updateDraftSchema } from './rfi.schemas.js';

const contractorOnly = requireRole(ROLES.CONTRACTOR);
const withId = validate({ params: idParamsSchema });

export const rfiRoutes = Router();

rfiRoutes.use(requireAuth);

rfiRoutes.get('/', validate({ query: listQuerySchema }), controller.list);
rfiRoutes.get('/:id', withId, controller.get);
rfiRoutes.get('/:id/audit', withId, controller.getAudit);

rfiRoutes.post('/', contractorOnly, validate({ body: createDraftSchema }), controller.createDraft);
rfiRoutes.put(
  '/:id',
  contractorOnly,
  validate({ params: idParamsSchema, body: updateDraftSchema }),
  controller.updateDraft,
);
rfiRoutes.delete('/:id', contractorOnly, withId, controller.deleteDraft);
rfiRoutes.post('/:id/submit', contractorOnly, withId, controller.submit);
