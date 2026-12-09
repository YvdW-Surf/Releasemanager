# Error Handling

> Status: revised 2026-12-09.

## Current state (verified)

- No error boundaries, runtime validation, or loading/error/empty states.
- Logging: ESLint allows `console.warn` and `console.error`; other `console` calls produce a lint warning.
- No error-monitoring service.

## Target behaviour (decided, from the specification)

### API

| Situation | Behaviour |
|---|---|
| Invalid configuration at startup | API refuses to start, with a clear error |
| Invalid request (body, params, query) | 400, from Zod validation |
| No valid session | 401 |
| Missing or invalid CSRF token | Rejected (status code set by the CSRF plugin) |
| Release changed since the edit started | 409 on manual save |
| Too many requests (auth, GitHub proxy) | 429 from the rate limiter |
| GitHub unavailable, rate-limited, repo or tag not found, timeout | Explicit error to the SPA; must not crash the API |
| GitHub tag is not a plain number | Behaviour open (Q27) |
| OIDC callback fails (`state`, token validation) | Login is refused; no session is created |
| Database file unreadable | `GET /api/health` reports unhealthy |
| Logging | Structured JSON (pino); secrets and tokens are never logged |

### SPA

| Situation | Behaviour |
|---|---|
| Any 401 | Back to the logged-out state (public view) |
| 409 on manual save | Tell the user the release changed, and offer to reload |
| Failed auto-save | Roll back the optimistic update; toast with a retry option |
| Loading | Loading indicator for every async operation |
| Empty data | Explicit empty states (no releases, no GitHub releases); a release with no environments shows progress "n/a" |
| Response does not match the shared schema | Treated as an error |
| Unexpected rendering error | Caught by an error boundary (placement still open) |

### Tests required ([`testing.md`](../../.claude/rules/testing.md) and the specification)

Configuration validation, ID token failure cases, API routes for auth/CSRF/validation errors,
GitHub API failures and malformed responses.

## Open decisions

- One JSON error format for all API errors (for example `{ code, message }`). Not specified.
- Error boundary placement.
- Text of user-facing error messages.
- Whether an error-monitoring service will be used.
