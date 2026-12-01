import { ROLES } from '@rfi/shared';
import { z } from 'zod';
import { atLeastOneField, chainageSchema, emailSchema, pageFields } from '../../common/schemas.js';

const MAX_NAME_LENGTH = 200;
const MAX_CURING_HOURS = 10_000;

const id = z.int().positive();
const queryId = z.coerce.number().int().positive();
const name = z.string().trim().min(1).max(MAX_NAME_LENGTH);
const role = z.enum(Object.values(ROLES));
const code = z
  .string()
  .trim()
  .regex(/^[A-Z0-9-]{1,20}$/, 'must be 1 to 20 capital letters, digits or hyphens');

/** Schema for an update in which every field may be left out, but not all of them. */
const partial = (fields) =>
  z
    .object(fields)
    .partial()
    .refine(...atLeastOneField);

const companyFields = { name, type: z.enum(['CONTRACTOR', 'CLIENT']) };
export const createCompanySchema = z.object(companyFields);
export const updateCompanySchema = partial(companyFields);

const packageFields = {
  code,
  name,
  startCh: chainageSchema,
  endCh: chainageSchema,
  contractorCompanyId: id,
};
const orderedEnds = [
  ({ startCh, endCh }) => startCh < endCh,
  { path: ['endCh'], message: 'must be after startCh' },
];
export const createPackageSchema = z.object(packageFields).refine(...orderedEnds);
export const updatePackageSchema = partial(packageFields);

const curingHours = z.int().min(0).max(MAX_CURING_HOURS).nullable();
export const addLayerSchema = z.object({ code, name, curingHours: curingHours.default(null) });
export const updateLayerSchema = partial({ name, curingHours, seq: id });

export const usersQuerySchema = z.object({
  role: role.optional(),
  companyId: queryId.optional(),
  active: z.stringbool().optional(),
  q: z.string().trim().optional(),
});
export const createUserSchema = z.object({ name, email: emailSchema, role, companyId: id });
export const updateUserSchema = partial({ name, role, companyId: id, active: z.boolean() });
export const assignPackagesSchema = z.object({ packageIds: z.array(id) });

const text = z.string().trim().min(1).optional();
export const auditQuerySchema = z
  .object({
    entity: text,
    entityId: text,
    actorId: queryId.optional(),
    action: text,
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    ...pageFields,
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    message: 'must not be before from',
  });

export const resetDemoSchema = z.object({ confirm: z.literal('RESET') });
