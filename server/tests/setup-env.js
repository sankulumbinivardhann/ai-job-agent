// Test-only configuration, loaded with `node --import` before any test file.
// Values are fake: tests never reach MongoDB, Google, Gemini, Cloudinary or RapidAPI.
Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: '4999',
  CLIENT_URL: 'http://localhost:5173',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/job-agent-test',
  SESSION_SECRET: 'test-session-secret-that-is-long-enough-123',
  TOKEN_ENCRYPTION_KEY: '0f'.repeat(32),
  GOOGLE_CLIENT_ID: 'test-client-id',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_CALLBACK_URL: 'http://localhost:5173/auth/google/callback',
  GOOGLE_DOCS_CALLBACK_URL: 'http://localhost:5173/auth/google/docs/callback',
  GEMINI_API_KEY: 'test-gemini-key',
  GEMINI_MODEL: 'test-model',
  CLOUDINARY_CLOUD_NAME: 'test',
  CLOUDINARY_API_KEY: 'test',
  CLOUDINARY_API_SECRET: 'test',
  RAPIDAPI_KEY: 'test',
  RAPIDAPI_JSEARCH_HOST: 'jsearch.p.rapidapi.com',
});
