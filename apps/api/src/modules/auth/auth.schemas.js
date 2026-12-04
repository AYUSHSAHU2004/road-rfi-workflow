import { z } from 'zod';
import { emailSchema } from '../../common/schemas.js';

const MAX_PASSWORD_LENGTH = 200;

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});
