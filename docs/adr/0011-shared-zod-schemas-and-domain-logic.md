# ADR-0011: Shared Zod schemas and domain logic

- **Status:** Accepted (source: ReleaseCalendar requirements specification (provided by the developer 2026-12-09))
- **Date:** 2026-12-09

## Context

The SPA and the API exchange the same payloads, and both need the release status rules.
Project rules require runtime validation of external data
([typescript.md](../../.claude/rules/typescript.md)).

## Decision

- **Zod** schemas for every request and response body live in `packages/shared` and are
  used on both sides: in the SPA for form validation and response parsing, in the API for
  validating body, params and query.
- The YAML configuration is validated with Zod at API startup; the API refuses to start,
  with a clear error, if the configuration is invalid.
- The release status logic (status, progress, behind, complete, overlap) lives in
  `packages/shared` as **pure functions** with unit tests, used by both the API and the SPA.

## Consequences

- One definition per payload. TypeScript types are inferred from the schemas.
- `packages/shared` must not depend on browser-only or Node-only APIs.
- The status rules (Q1–Q10, answered 2026-12-09) are listed in
  [DATA-FLOW.md](../architecture/DATA-FLOW.md#release-status-rules-decided). They use the
  `production` flag and `rank` from config; no environment keys are hard-coded.
- "Today" is evaluated in the Europe/Amsterdam time zone, so the functions take the current
  date as a parameter to stay pure and testable.

## Implementation (Phase 2, 2026-12-09)

- Workspace `@releasecalendar/shared` in `packages/shared/`, depending on `zod` ^4.6.7
  (evaluated 2026-12-09: MIT, official repository, no dependencies, no install scripts,
  published from GitHub Actions with the author's approval).
- `src/schemas.ts`: domain schemas only: `isoDateSchema` (rejects impossible dates such as
  `2026-02-30`), `hexColorSchema` (Q17), `environmentConfigSchema` (strict object, so typos in
  the config are rejected; `rank` optional per Q4), `releaseEnvironmentSchema`, and
  `FALLBACK_ENVIRONMENT_COLOR`. API request and response schemas are added in Phases 3–5,
  together with the endpoints that use them.
- `src/release-status.ts`: `getStatus`, `getProgress` (`null` = "n/a"), `isBehind`,
  `isComplete`, `getProductionDate`, `findOverlaps` and `toReleaseDate` (the Europe/Amsterdam
  date of an instant). The rules are in
  [DATA-FLOW.md](../architecture/DATA-FLOW.md#release-status-rules-decided).
- Its tsconfig has `lib: ["ES2022"]` and `types: []`. Verified: `document` and `process`
  fail to compile, so browser-only and Node-only APIs cannot slip in.
- The package exports its TypeScript source (`"exports": { ".": "./src/index.ts" }`); there is
  no build step. Verified: Node 26 imports it directly (type stripping), and Vite compiles it
  for the SPA.
- Tests run in Vitest's default `node` environment: 55 tests, about 1.6 seconds.

## Open questions

Q27 (non-numeric GitHub tags): see [OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md).
