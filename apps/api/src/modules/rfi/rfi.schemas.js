import { RFI_STATUS } from '@rfi/shared';
import { z } from 'zod';
import { chainageQuerySchema, chainageSchema } from '../../common/schemas.js';

const MAX_TEXT_LENGTH = 2000;
const MIN_REASON_LENGTH = 5;
const MAX_PAGE_SIZE = 100;
const SORT_PATTERN = /^(submitted_at|created_at|updated_at|ch_from|rfi_no|status):(asc|desc)$/;

export const RANGE_MESSAGE = 'must be after chFrom';

const draftFields = {
  packageId: z.int().positive(),
  layerCode: z.string().trim().min(1),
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

export const createDraftSchema = z.object(draftFields).refine(...orderedRange);

export const updateDraftSchema = z
  .object(draftFields)
  .partial()
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'give at least one field to change',
  })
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

export const scheduleSchema = z.object({
  version,
  scheduledAt: z.iso.datetime({ offset: true }).transform((text) => new Date(text)),
  note: optionalText,
});
export const inspectSchema = z.object({ version, notes: requiredText });
export const approveSchema = z.object({ version, remarks: optionalText });
export const rejectSchema = z.object({ version, reason: requiredText });
export const partialApproveSchema = z.object({
  version,
  approvedFrom: chainageSchema,
  approvedTo: chainageSchema,
  reason: requiredText,
});
export const resubmitSchema = z.object({ version });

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
    layerCode: z.string().trim().min(1).optional(),
    status: statusListSchema.optional(),
    from: chainageQuerySchema.optional(),
    to: chainageQuerySchema.optional(),
    q: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
    sort: sortSchema,
  })
  .refine(({ from, to }) => isOrdered(from, to), { path: ['to'], message: 'must be after from' });
