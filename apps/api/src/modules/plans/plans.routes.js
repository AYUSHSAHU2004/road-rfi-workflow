import { ROLES } from '@rfi/shared';
import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../../common/auth.js';
import { withUploadErrors } from '../../common/uploadErrors.js';
import { validate } from '../../common/validate.js';
import * as controller from './plans.controller.js';
import { plansQuerySchema } from './plans.schemas.js';

const FIELD = 'file';
const MAX_FILE_MB = 1;

const { PM, ADMIN, ENGINEER } = ROLES;

/** Keeps an uploaded CSV in memory as req.file; JSON requests pass through. */
const receiveCsv = withUploadErrors(
  multer({ limits: { fileSize: MAX_FILE_MB * 1024 * 1024 } }).single(FIELD),
  { maxMb: MAX_FILE_MB, hint: `Send one CSV file in the field "${FIELD}"` },
);

export const planRoutes = Router();

planRoutes.use(requireAuth);

planRoutes.get(
  '/',
  requireRole(PM, ADMIN, ENGINEER),
  validate({ query: plansQuerySchema }),
  controller.list,
);
planRoutes.post('/upload', requireRole(PM, ADMIN), receiveCsv, controller.upload);
