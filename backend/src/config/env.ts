import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

/**
 * Environment configuration (BRD section 20.4 and Appendix A).
 * Everything comes from environment variables; the backend validates them
 * at startup and fails with a clear message when something is missing.
 */

/** Load .env from the backend folder, falling back to the repository root. */
export function loadEnvFiles(): string | undefined {
  const dir = typeof __dirname !== 'undefined' ? __dirname : process.cwd();
  const candidates = [
    path.resolve(dir, '../.env'), // backend/.env
    path.resolve(dir, '../../.env'), // repository root .env
  ];
  for (const file of candidates) {
    const res = dotenv.config({ path: file });
    if (!res.error) return file;
  }
  return undefined;
}

const boolish = z
  .string()
  .transform((v) => !['0', 'false', 'no', 'off', ''].includes(v.trim().toLowerCase()))
  .default('false');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  TZ: z.string().default('Asia/Kolkata'),
  APP_URL: z.string().url(),
  API_URL: z.string().url(),
  CORS_ORIGIN: z.string().min(1),
  COOKIE_DOMAIN: z.string().default(''),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(16),

  OTP_PROVIDER: z.enum(['sms', 'console', 'fixed']).default('console'),
  DEV_FIXED_OTP: z.string().default('123456'),
  // Accepted phone country codes besides +91, comma separated, for owners
  // living abroad (BRD section 4.1).
  EXTRA_COUNTRY_CODES: z.string().default(''),

  BOOTSTRAP_SUPERADMIN_PHONE: z.string().default(''),
  BOOTSTRAP_SUPERADMIN_NAME: z.string().default('Super Admin'),

  SMS_PROVIDER: z.string().default(''),
  SMS_API_KEY: z.string().default(''),
  SMS_SENDER_ID: z.string().default(''),
  SMS_TEMPLATE_ID: z.string().default(''),
  SMS_ENDPOINT: z.string().default(''),
  SMS_DAILY_CAP: z.coerce.number().int().min(0).default(200),

  SEED_PROFILE: z.enum(['none', 'reference', 'demo']).default('reference'),
  DEV_QUICK_LOGIN: boolish,

  AI_PROVIDER: z.enum(['mock', 'openai']).default('mock'),
  AI_API_KEY: z.string().default(''),
  AI_BASE_URL: z.string().default(''),
  AI_MODEL: z.string().default('gpt-4o-mini'),
  AI_VISION_MODEL: z.string().default('gpt-4o-mini'),
  AI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  AI_EMBEDDING_DIMENSIONS: z.coerce.number().int().default(1536),
  AI_MONTHLY_BUDGET: z.coerce.number().default(20),
  AI_DAILY_USER_LIMIT: z.coerce.number().int().default(30),
  AI_DEBUG_LOGGING: boolish,

  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),
  VAPID_SUBJECT: z.string().default('mailto:admin@example.com'),

  EMAIL_PROVIDER: z.enum(['smtp', 'console']).default('console'),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  EMAIL_FROM: z.string().default('BlockCircle <no-reply@example.com>'),

  MAX_IMAGE_UPLOAD_MB: z.coerce.number().default(5),
  MAX_DOCUMENT_UPLOAD_MB: z.coerce.number().default(10),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function validateEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`,
    );
    console.error(
      '\nInvalid or missing environment configuration:\n' +
        problems.join('\n') +
        '\n\nCopy .env.example to .env and fill in the values.\n',
    );
    process.exit(1);
  }
  const env = parsed.data;
  // BRD section 4.1: console OTP is refused in production. `fixed` is allowed so
  // seed/demo logins work before real SMS credentials are wired.
  if (env.NODE_ENV === 'production' && env.OTP_PROVIDER === 'console') {
    console.error('Invalid configuration: OTP_PROVIDER must be "sms" or "fixed" in production.');
    process.exit(1);
  }
  // BRD section 24.1: demo data is development/demo only.
  if (env.NODE_ENV === 'production' && env.SEED_PROFILE === 'demo') {
    console.error('Invalid configuration: SEED_PROFILE cannot be "demo" in production.');
    process.exit(1);
  }
  cached = env;
  return env;
}

export function env(): Env {
  if (!cached) validateEnv();
  return cached!;
}

export const isProduction = () => env().NODE_ENV === 'production';
export const isDevelopmentMode = () => env().NODE_ENV === 'development';
