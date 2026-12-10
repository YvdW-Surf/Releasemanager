import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// The API (npm run dev:api) listens on 127.0.0.1:3000. The dev server forwards /api to it, so
// the SPA, the session cookie and the OIDC redirect (http://localhost:5173/api/auth/callback)
// share one origin, as in production where the API serves the SPA (ADR-0007, ADR-0009).
const apiProxy = { "/api": "http://127.0.0.1:3000" };

// https://vite.dev/config/
// defineConfig from 'vitest/config' is Vite's defineConfig plus the `test` options.
export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    watch: { usePolling: true },
    proxy: apiProxy,
  },
  preview: { proxy: apiProxy },
  test: {
    environment: "jsdom",
  },
});
