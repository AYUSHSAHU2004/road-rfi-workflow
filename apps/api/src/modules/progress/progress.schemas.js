import { z } from 'zod';
import { MAX_CODE_LENGTH, chainageQuerySchema } from '../../common/schemas.js';

export const progressQuerySchema = z.object({ asOn: z.iso.date().optional() });

export const stripRfisQuerySchema = z
  .object({
    layer: z.string().trim().min(1).max(MAX_CODE_LENGTH),
    from: chainageQuerySchema,
    to: chainageQuerySchema,
  })
  .refine(({ from, to }) => from < to, { path: ['to'], message: 'must be after from' });
