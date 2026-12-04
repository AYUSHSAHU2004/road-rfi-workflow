import { RFI_STATUS } from '@rfi/shared';
import { z } from 'zod';
import {
  atLeastOneField,
  chainageQuerySchema,
  chainageSchema,
  MAX_CODE_LENGTH,
  MAX_SEARCH_LENGTH,
  pageFields,
} from '../../common/schemas.js';

const MAX_TEXT_LENGTH = 2000;
const MIN_REASON_LENGTH = 5;
const SORT_PATTERN =
  /^(submitted_at|created_at|updated_at|ch_from|rfi_no|status|action_needed|overdue):(asc|desc)$/;

export const RANGE_MESSAGE = 'must be after chFrom';

const draftFields = {
  packageId: z.int().positive(),
  layerCode: z.string().trim().min(1).max(MAX_CODE_LENGTH),
  chFrom: chainageSchema,
  chTo: chainageSchema,
  description: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
};

/** True unless both ends are given in the wrong order. */
const isOrdered = (from, to) => from === undefined || to === undefined || from < to;

const orderedRange = [
  ({ chFrom, chTo }) => isOrdered(chFrom, chTo),
  { path: ['chTo'], message: RANGE_MESSAGE },
];

export const createDraftSchema = z.strictObject(draftFields).refine(...orderedRange);

export const updateDraftSchema = z
  .strictObject(draftFields)
  .partial()
  .refine(...atLeastOneField)
  .refine(...orderedRange);

const version = z.int().positive();
const requiredText = z.string().trim().min(MIN_REASON_LENGTH).max(MAX_TEXT_LENGTH);

/** Optional text; left out or empty becomes null. */
const optionalText = z
  .string()
  .trim()
  .max(MAX_TEXT_LENGTH)
  .default('')
  .transform((text) => text || null);

export const scheduleSchema = z.strictObject({
  version,
  scheduledAt: z.iso.datetime({ offset: true }).transform((text) => new Date(text)),
  note: optionalText,
});
export const inspectSchema = z.strictObject({ version, notes: requiredText });
export const approveSchema = z.strictObject({ version, remarks: optionalText });
export const rejectSchema = z.strictObject({ version, reason: requiredText });
export const partialApproveSchema = z.strictObject({
  version,
  approvedFrom: chainageSchema,
  approvedTo: chainageSchema,
  reason: requiredText,
});
export const resubmitSchema = z.strictObject({ version });

const statusListSchema = z
  .string()
  .transform((text) => text.split(',').map((status) => status.trim()))
  .pipe(z.array(z.enum(Object.values(RFI_STATUS))));

const sortSchema = z
  .string()
  .regex(SORT_PATTERN, 'must be a sortable column and a direction, like submitted_at:desc')
  .default('submitted_at:desc')
  .transform((text) => {
    const [column, order] = text.split(':');
    return { column, order };
  });

export const listQuerySchema = z
  .object({
    packageId: z.coerce.number().int().positive().optional(),
    layerCode: z.string().trim().min(1).max(MAX_CODE_LENGTH).optional(),
    status: statusListSchema.optional(),
    from: chainageQuerySchema.optional(),
    to: chainageQuerySchema.optional(),
    q: z.string().trim().max(MAX_SEARCH_LENGTH).optional(),
    assignedTo: z.literal('me').optional(),
    ...pageFields,
    sort: sortSchema,
  })
  .refine(({ from, to }) => isOrdered(from, to), { path: ['to'], message: 'must be after from' });
