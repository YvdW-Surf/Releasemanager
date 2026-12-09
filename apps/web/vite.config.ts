import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
// defineConfig from 'vitest/config' is Vite's defineConfig plus the `test` options.
export default defineConfig({
  plugins: [react()],
  server: { host: "127.0.0.1", watch: { usePolling: true } },
  test: {
    environment: "jsdom",
  },
});
