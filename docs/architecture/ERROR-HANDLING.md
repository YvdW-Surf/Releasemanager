# Error Handling

> Status: **stub**, revised 2026-12-07. To be completed with the first integration.

## Current state (verified)

- No error boundaries.
- No runtime validation.
- No loading, error or empty state handling (there is no data to load).
- Logging: ESLint allows `console.warn` and `console.error`; other `console` calls
  produce a lint warning.
- No error-monitoring service.

## Required by project rules (not implemented)

See [`CLAUDE.MD`](../../.claude/CLAUDE.MD) §4,
[`github-integrations.md`](../../.claude/rules/github-integrations.md) (API integration),
[`typescript.md`](../../.claude/rules/typescript.md) (external data) and
[`testing.md`](../../.claude/rules/testing.md) (test coverage).

## Proposed error categories (proposal, not a finding)

| Category | Example |
|---|---|
| Network | Request failed, offline |
| Rate limit | GitHub rate limit exceeded |
| Not found | Repository or release does not exist |
| Validation | Response does not match the expected shape |
| Unexpected | Programming errors caught by an error boundary |

## Open decisions

- How errors are represented in code (for example a discriminated-union result type).
- Where error boundaries are placed.
- User-facing messages and retry behaviour.
- Whether an error-monitoring service will be used.
