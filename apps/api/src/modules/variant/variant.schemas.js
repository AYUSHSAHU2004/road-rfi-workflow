import { z } from 'zod';
import { chainageSchema, MAX_CODE_LENGTH } from '../../common/schemas.js';

const MAX_TEXT_LENGTH = 2000;
const MIN_REASON_LENGTH = 5;
const MAX_LAB_TEST_LENGTH = 100;

const bothOrNeither = [
  ({ revokedFrom, revokedTo }) => (revokedFrom === undefined) === (revokedTo === undefined),
  { path: ['revokedTo'], message: 'give both ends of the revoked part, or none for all of it' },
];
const orderedPart = [
  ({ revokedFrom, revokedTo }) =>
    revokedFrom === undefined || revokedTo === undefined || revokedFrom < revokedTo,
  { path: ['revokedTo'], message: 'must be after revokedFrom' },
];

/** Variant B: body of POST /rfis/:id/revoke; without revokedFrom and revokedTo all is revoked. */
export const revokeSchema = z
  .strictObject({
    version: z.int().positive(),
    labTestRef: z.string().trim().min(1).max(MAX_LAB_TEST_LENGTH),
    reason: z.string().trim().min(MIN_REASON_LENGTH).max(MAX_TEXT_LENGTH),
    revokedFrom: chainageSchema.optional(),
    revokedTo: chainageSchema.optional(),
  })
  .refine(...bothOrNeither)
  .refine(...orderedPart);

/** Body of POST /rfis/check; rfiId is the draft being edited, if any. */
export const checkSchema = z
  .strictObject({
    packageId: z.int().positive(),
    layerCode: z.string().trim().min(1).max(MAX_CODE_LENGTH),
    chFrom: chainageSchema,
    chTo: chainageSchema,
    rfiId: z.int().positive().optional(),
  })
  .refine(({ chFrom, chTo }) => chFrom < chTo, { path: ['chTo'], message: 'must be after chFrom' });

export const codeParamsSchema = z.object({ code: z.string().trim().min(1).max(MAX_CODE_LENGTH) });

export const setVariantSchema = z.strictObject({ enabled: z.boolean() });
