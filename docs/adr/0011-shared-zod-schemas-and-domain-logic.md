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

## Open questions

Q27 (non-numeric GitHub tags): see [OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md).
