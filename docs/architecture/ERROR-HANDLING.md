# Error Handling

> Status: revised 2026-12-09.

## Current state (verified)

- SPA (Phase 7): every response body is validated with the shared Zod schemas; loading, error
  (with "Try again") and empty states on every page; one route error boundary.
- Logging: ESLint allows `console.warn` and `console.error`; other `console` calls produce a lint warning.
- No error-monitoring service.

## Target behaviour (decided, from the specification)

### API

| Situation | Behaviour |
|---|---|
| Invalid configuration at startup | API refuses to start: prints every problem with its location and exits with code 1. Same for a missing `CONFIG_PATH` (implemented, Phase 3) |
| Invalid request (body, params, query) | 400 `{ error: "bad_request", message }`, from Zod validation; also unknown fields and invalid IDs (implemented, Phase 5) |
| Release or environment row not found | 404 `{ error: "not_found", message }` (implemented, Phase 5) |
| Duplicate release number or version, environment already listed | 409 `{ error: "conflict", message, field }` (implemented, Phase 5) |
| Unexpected error (for example a database error) | 500 `{ error: "internal", message: "Internal server error" }`; details only in the log. 4xx errors from Fastify and plugins (bad JSON, CSRF, rate limit) keep their own response (implemented, Phase 5) |
| Body-less request (`DELETE`) sent with `Content-Type: application/json` | 400 from Fastify (empty JSON body): the SPA must not send that header without a body |
| No valid session | 401 `{ error: "unauthorized" }`, also for unknown `/api` paths (implemented, Phase 4) |
| Unknown `/api` path with a session; non-GET request outside `/api` | 404 `{ error: "not_found", message: "Not found" }` (implemented, Phase 8) |
| Unknown path outside `/api` (GET) | `index.html`, so the SPA shows the page or its own "Page not found" (implemented, Phase 8) |
| Missing or invalid CSRF token | 403 from `@fastify/csrf-protection` (implemented, Phase 4) |
| Release changed since the edit started | 409 `{ error: "conflict", message }` on manual save (implemented, Phase 5) |
| Too many requests (auth, GitHub proxy, public list) | 429 from the rate limiter: auth 20, GitHub proxy 30, public list 60 per minute per IP (implemented) |
| GitHub repository, tag or application not found | 404 `{ error: "not_found", message }` (implemented, Phase 6) |
| GitHub rate limit reached | 503 `{ error: "github_rate_limited", message }` with `Retry-After` (implemented, Phase 6) |
| GitHub timeout (10 s), network error, other error status, malformed response | 502 `{ error: "github_unavailable", message }`; the reason is logged as a warning (implemented, Phase 6) |
| OIDC callback fails (`state`, token validation, no login in progress) | Login is refused, a warning is logged, the browser is redirected to `/?login=failed` (implemented, Phase 4) |
| `AUTH_MODE=dev` without `NODE_ENV=development`, missing or short session secret, missing OIDC client secret | API refuses to start (exit code 1) |
| Database unavailable | `GET /api/health` returns 503 `{ status: "error", reason: "database unavailable" }` (implemented, Phase 3) |
| Logging | Structured JSON (pino); secrets and tokens are never logged |

### SPA

| Situation | Behaviour |
|---|---|
| Any 401 | Back to the logged-out state (public view); all cached data is dropped (implemented, Phase 7) |
| 409 on manual save | Tell the user the release changed, and offer to reload; a 409 on release number or version is shown on that field (implemented, Phase 7) |
| Failed auto-save | Roll back the optimistic update; toast with a retry option (implemented, Phase 7) |
| Loading | Loading indicator for every async operation (implemented, Phase 7) |
| Empty data | Explicit empty states (no releases, no GitHub releases); a release with no environments shows progress "n/a" (implemented, Phase 7) |
| Response does not match the shared schema | Treated as an error: "The server sent an unexpected response."; details in the browser console (implemented, Phase 7) |
| Network failure | "The server cannot be reached…" with "Try again" (implemented, Phase 7) |
| GitHub unavailable or rate-limited | Message on the create form; the user can type the version and changes (implemented, Phase 7) |
| Unexpected rendering error | Caught by the error boundary on the layout route; the header stays usable (implemented, Phase 7) |

### Tests required ([`testing.md`](../../.claude/rules/testing.md) and the specification)

Configuration validation, ID token failure cases, API routes for auth/CSRF/validation errors,
GitHub API failures and malformed responses.

## Open decisions

- One JSON error format for all API errors (for example `{ code, message }`). Not specified.
- Text of user-facing error messages.
- Whether an error-monitoring service will be used.
