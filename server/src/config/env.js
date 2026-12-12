import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const duration = z.string().regex(/^[1-9]\d*(ms|s|m|h|d)$/, 'Use a duration such as 15m or 7d');
const booleanString = z.preprocess(
  (value) => value === undefined ? 'false' : value,
  z.enum(['true', 'false']).transform((value) => value === 'true'),
);

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().url().default('http://127.0.0.1:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/buildtrack'),
  MONGODB_SERVER_SELECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_ACCESS_EXPIRES_IN: duration.default('15m'),
  JWT_REFRESH_EXPIRES_IN: duration.default('7d'),
  JWT_ISSUER: z.string().min(1).default('buildtrack'),
  JWT_AUDIENCE: z.string().min(1).default('buildtrack-client'),
  COOKIE_NAME: z.string().regex(/^[A-Za-z0-9_-]+$/).default('buildtrack_refresh'),
  COOKIE_SECURE: booleanString,
  COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('strict'),
  PASSWORD_RESET_EXPIRES_IN: duration.default('15m'),
  PASSWORD_RESET_BASE_URL: z.string().url().default('http://127.0.0.1:5173/reset-password'),
  SMTP_HOST: z.string().trim().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().trim().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  SMTP_SECURE: booleanString,
  EMAIL_FROM: z.string().trim().email().optional(),
});

const result = environmentSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues
    .map(({ path, message }) => `${path.join('.')}: ${message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const config = result.data;
const accessSecretIsPlaceholder = config.JWT_ACCESS_SECRET?.startsWith('replace_with_');

if (config.NODE_ENV === 'production') {
  const missing = [];
  if (!config.JWT_ACCESS_SECRET || accessSecretIsPlaceholder) missing.push('JWT_ACCESS_SECRET');
  if (!config.COOKIE_SECURE) missing.push('COOKIE_SECURE=true');
  if (config.COOKIE_SAME_SITE !== 'strict') missing.push('COOKIE_SAME_SITE=strict');
  if (!config.SMTP_HOST) missing.push('SMTP_HOST');
  if (!config.SMTP_USER) missing.push('SMTP_USER');
  if (!config.SMTP_PASSWORD) missing.push('SMTP_PASSWORD');
  if (!config.EMAIL_FROM) missing.push('EMAIL_FROM');
  if (missing.length) {
    throw new Error(`Missing secure production configuration: ${missing.join(', ')}`);
  }
}

if (config.COOKIE_SAME_SITE === 'none' && !config.COOKIE_SECURE) {
  throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
}

export const env = {
  ...config,
  JWT_ACCESS_SECRET: accessSecretIsPlaceholder || !config.JWT_ACCESS_SECRET
    ? randomBytes(48).toString('base64url')
    : config.JWT_ACCESS_SECRET,
};
