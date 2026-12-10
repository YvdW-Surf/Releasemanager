import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The first test that touches Fastify loads many modules. On the dev container's Windows
    // mount (WSL, slow file stats) that takes ~5 s, longer than Vitest's 5 s default.
    // Measured 2026-12-09; the code itself responds in milliseconds.
    testTimeout: 30_000,
    // Same reason for setup hooks that build an app (beforeEach); measured 12.6 s for the
    // first build in a file on 2026-12-09.
    hookTimeout: 30_000,
  },
});
