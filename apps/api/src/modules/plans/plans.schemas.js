import { z } from 'zod';

const MAX_CELL_LENGTH = 100;
const MAX_ROWS = 1000;

const cell = z.string().trim().max(MAX_CELL_LENGTH);

/** Rows of the edit grid. Their values are checked like those of a file, row by row. */
export const planRowsSchema = z.strictObject({
  rows: z
    .array(
      z.strictObject({
        package: cell,
        layer: cell,
        month: cell,
        plannedKm: z.union([z.number(), cell]),
      }),
    )
    .max(MAX_ROWS),
});

export const plansQuerySchema = z.object({
  packageId: z.coerce.number().int().positive().optional(),
  month: z
    .string()
    .regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'must be a month like 2026-09')
    .optional(),
});
