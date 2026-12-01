import { z } from 'zod';

const MAX_PASSWORD_LENGTH = 200;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});
