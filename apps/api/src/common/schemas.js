import { isValidChainage, parseChainage } from '@rfi/shared';
import { z } from 'zod';

const MAX_PAGE_SIZE = 100;

/** Text as "km+m", parsed to metres. A bad text aborts, so rules comparing two ends are skipped. */
export const chainageSchema = z
  .string()
  .refine(isValidChainage, {
    error: 'must be km+m with exactly 3 metre digits, like 12+030',
    abort: true,
  })
  .transform(parseChainage);

/** Chainage in a URL. An unencoded "+" arrives as a space, so "10 500" is read as "10+500". */
export const chainageQuerySchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().replace(' ', '+') : value),
  chainageSchema,
);

/** Route parameters with a numeric id. */
export const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });

/** Email address, stored in lowercase. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

/** Rule for updates in which every field is optional: `schema.refine(...atLeastOneField)`. */
export const atLeastOneField = [
  (input) => Object.values(input).some((value) => value !== undefined),
  { message: 'give at least one field to change' },
];

/** Fields of a list that is read page by page. */
export const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
};
