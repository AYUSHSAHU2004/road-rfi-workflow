import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const ROOT_ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

/** The public default secrets of docker-compose.yml; anyone can sign tokens with them. */
const PUBLIC_SECRETS = ['change-me', 'change-me-too'];

/** A real deployment (production, not the demo) must not run with the public secrets. */
const hasOwnSecrets = ({ NODE_ENV, DEMO_MODE, JWT_SECRET, JWT_REFRESH_SECRET }) =>
  NODE_ENV !== 'production' ||
  DEMO_MODE ||
  ![JWT_SECRET, JWT_REFRESH_SECRET].some((secret) => PUBLIC_SECRETS.includes(secret));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// URL' }),
    JWT_SECRET: z.string().min(1),
    JWT_REFRESH_SECRET: z.string().min(1),
    WEB_ORIGIN: z.url().default('http://localhost:3000'),
    UPLOAD_DIR: z.string().min(1).default('./uploads'),
    STUCK_IDLE_DAYS: z.coerce.number().int().positive().default(30),
    WAITING_HOURS: z.coerce.number().int().positive().default(48),
    MIN_RFI_LENGTH_M: z.coerce.number().int().positive().default(100),
    MAX_FILES_PER_RFI: z.coerce.number().int().positive().default(20),
    API_RATE_LIMIT: z.coerce.number().int().positive().default(300),
    DB_CONNECT_ATTEMPTS: z.coerce.number().int().positive().default(10),
    DEMO_MODE: z.stringbool().default(false),
    COOKIE_SECURE: z.stringbool().optional(),
  })
  .refine(hasOwnSecrets, {
    path: ['JWT_SECRET'],
    message: 'in production without DEMO_MODE, set your own JWT_SECRET and JWT_REFRESH_SECRET',
  })
  .transform(({ COOKIE_SECURE, ...env }) => ({
    ...env,
    COOKIE_SECURE: COOKIE_SECURE ?? env.NODE_ENV === 'production',
  }));

/**
 * Validates environment variables and returns a frozen config object.
 * @param {Record<string, string | undefined>} env
 * @throws {Error} listing every missing or invalid variable
 */
export function parseConfig(env) {
  const result = envSchema.safeParse(env);
  if (result.success) return Object.freeze(result.data);

  const problems = result.error.issues.map((issue) => {
    const name = issue.path.join('.');
    return `  - ${name}: ${env[name] === undefined ? 'is required' : issue.message}`;
  });
  throw new Error(
    `Invalid configuration. Copy .env.example to .env and fix:\n${problems.join('\n')}`,
  );
}

dotenv.config({ path: ROOT_ENV_FILE, quiet: true });

/** Application config, read once from the environment (and the root .env file). */
export const config = parseConfig(process.env);
