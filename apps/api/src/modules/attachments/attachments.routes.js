import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../common/auth.js';
import { emptyBodySchema, idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import * as controller from './attachments.controller.js';
import { receiveFiles } from './upload.js';

const RFI_PATH = '/rfis/:id/attachments';
const FILE_PATH = '/attachments/:attachmentId';

const ofRfi = [requireAuth, validate({ params: idParamsSchema })];
const ofFile = [
  requireAuth,
  validate({ params: z.object({ attachmentId: z.coerce.number().int().positive() }) }),
];

export const attachmentRoutes = Router();

attachmentRoutes.get(RFI_PATH, ofRfi, controller.list);
attachmentRoutes.post(RFI_PATH, ofRfi, controller.checkCanUpload, receiveFiles, controller.upload);
attachmentRoutes.get(`${FILE_PATH}/download`, ofFile, controller.download);
attachmentRoutes.delete(FILE_PATH, ofFile, validate({ body: emptyBodySchema }), controller.remove);
