# ADR-0004: Vitest as test runner

- **Status:** Proposed (incomplete)
- **Date:** 2026-12-07

## Context

`package.json` defines `"test": "vitest run"`, and `npm run verify` includes the
test step. Vitest integrates with the existing Vite configuration.

## Current state

Vitest is **not** declared in `package.json`, not in `package-lock.json` and not
installed. `npm run test`, and therefore `npm run verify` and the Claude Code Stop hook,
fail until this is resolved.

## Decision (to be confirmed)

Use Vitest as the unit test runner.

## Open questions

- Approve installing `vitest` as a dev dependency.
- Component testing approach (for example Testing Library) and test environment (for example jsdom).
- Test file location (see APPLICATION-STRUCTURE.md).
