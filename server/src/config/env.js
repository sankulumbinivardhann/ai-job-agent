// Loads and validates environment variables once at startup.
// The process exits immediately if anything required is missing or malformed.
import 'dotenv/config';
import { z } from 'zod';

const required = (name) => z.string({ error: `${name} is required` }).trim().min(1, `${name} is required`);
const url = (name) => required(name).pipe(z.url({ error: `${name} must be a valid URL` }));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']),
  PORT: z.coerce.number().int().min(1).max(65535),
  CLIENT_URL: url('CLIENT_URL'),
  MONGODB_URI: required('MONGODB_URI').regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),

  SESSION_SECRET: required('SESSION_SECRET').min(32, 'SESSION_SECRET must be at least 32 characters'),
  // 32 bytes as hex, used for AES-256-GCM encryption of stored Google tokens
  TOKEN_ENCRYPTION_KEY: required('TOKEN_ENCRYPTION_KEY').regex(/^[0-9a-fA-F]{64}$/, 'TOKEN_ENCRYPTION_KEY must be 64 hex characters (32 bytes)'),

  GOOGLE_CLIENT_ID: required('GOOGLE_CLIENT_ID'),
  GOOGLE_CLIENT_SECRET: required('GOOGLE_CLIENT_SECRET'),
  GOOGLE_CALLBACK_URL: url('GOOGLE_CALLBACK_URL'),
  GOOGLE_DOCS_CALLBACK_URL: url('GOOGLE_DOCS_CALLBACK_URL'),

  GEMINI_API_KEY: required('GEMINI_API_KEY'),
  GEMINI_MODEL: required('GEMINI_MODEL'),

  CLOUDINARY_CLOUD_NAME: required('CLOUDINARY_CLOUD_NAME'),
  CLOUDINARY_API_KEY: required('CLOUDINARY_API_KEY'),
  CLOUDINARY_API_SECRET: required('CLOUDINARY_API_SECRET'),

  RAPIDAPI_KEY: required('RAPIDAPI_KEY'),
  RAPIDAPI_JSEARCH_HOST: required('RAPIDAPI_JSEARCH_HOST'),
});

// Fewer settings to copy when deployed as one service: the site URL defaults to the URL the
// host gives the service (Render sets RENDER_EXTERNAL_URL), and the Google callbacks to paths on it.
const source = { ...process.env };
source.CLIENT_URL ||= source.RENDER_EXTERNAL_URL;
if (source.CLIENT_URL) {
  const base = source.CLIENT_URL.trim().replace(/\/+$/, '');
  source.GOOGLE_CALLBACK_URL ||= `${base}/auth/google/callback`;
  source.GOOGLE_DOCS_CALLBACK_URL ||= `${base}/auth/google/docs/callback`;
}
source.PORT ||= '4000';

const parsed = envSchema.safeParse(source);

if (!parsed.success) {
  // Print only variable names and reasons, never values.
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = Object.freeze({
  ...parsed.data,
  CLIENT_URL: parsed.data.CLIENT_URL.replace(/\/+$/, ''), // exact origin, no trailing slash
  isProd: parsed.data.NODE_ENV === 'production',
  isDev: parsed.data.NODE_ENV === 'development',
});
