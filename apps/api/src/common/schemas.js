import { isValidChainage, parseChainage } from '@rfi/shared';
import { z } from 'zod';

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
