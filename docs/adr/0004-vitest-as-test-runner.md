# ADR-0004: Vitest with React Testing Library and jsdom

- **Status:** Accepted (2026-12-09, Phase 1a)
- **Date:** 2026-12-07, revised 2026-12-09

## Context

`npm run verify` and the Claude Code Stop hook ran `vitest run`, but Vitest was not
installed, so both always failed. The ReleaseCalendar specification requires Vitest, with
React Testing Library for components and Fastify `inject()` for API routes.

## Decision

Dev dependencies (evaluated 2026-12-09: all MIT, official repositories, published within
the last four months, no install scripts of their own):

| Package | Version | Purpose |
|---|---|---|
| `vitest` | ^5.1.2 | Test runner; reuses the Vite configuration |
| `@testing-library/react` | ^16.3.3 | Component tests |
| `@testing-library/dom` | ^10.4.2 | Required peer of `@testing-library/react` |
| `jsdom` | ^31.0.1 | Browser-like test environment |

- Test configuration lives in `apps/web/vite.config.ts` (`defineConfig` from `vitest/config`),
  with `test.environment: 'jsdom'`.
- Test files sit next to the code: `*.test.ts(x)` (Q24).
- Test functions are imported explicitly from `vitest` (no globals).

## Consequences

- `npm run test`, `npm run verify` and the Stop hook pass.
- `apps/web/src/App.test.tsx` is a smoke test that proves the setup works. It is replaced by real
  tests as features arrive.
- Without Vitest globals, React Testing Library does not clean up automatically between
  tests. Add a setup file with `afterEach(cleanup)` when the first file with more than
  one rendering test is written.
- Non-component tests (for example `packages/shared` in Phase 2) should use the `node`
  environment, not jsdom. The jsdom environment takes most of the ~16-second test run today.
- `apps/api/vitest.config.ts` raises the test timeout to 30 s. Reason: on the dev container's
  Windows mount, the first test that touches Fastify spends ~5 s loading modules (profiled:
  file `stat` calls), over Vitest's 5 s default. The code itself answers in milliseconds.
  Since Phase 6 the hook timeout is 30 s too: `beforeEach` hooks that build a logged-in app
  took up to 12.6 s for the first test of a file, over the 10 s hook default.
