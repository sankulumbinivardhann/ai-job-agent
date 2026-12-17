import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// In development, /api and /auth are proxied to the backend so the session cookie
// is same-origin with the client. VITE_API_BASE_URL is the backend origin.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiTarget = env.VITE_API_BASE_URL || 'http://localhost:4000';

  return {
    plugins: [react()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    css: {
      preprocessorOptions: {
        // Every .scss file gets the design tokens and mixins without importing them manually
        scss: { additionalData: `@use "@/styles/abstracts" as *;\n` },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: apiTarget },
        '/auth': { target: apiTarget },
      },
    },
  };
});
