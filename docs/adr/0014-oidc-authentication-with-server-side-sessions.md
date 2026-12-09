# ADR-0014: OIDC authentication with SURFconext and server-side sessions

- **Status:** Accepted (source: ReleaseCalendar requirements specification (provided by the developer 2026-12-09))
- **Date:** 2026-12-09

## Context

All authenticated users may create, read, update and delete every release; there is no
role-based access control. Project rules forbid tokens in frontend code or `localStorage`
([security.md](../../.claude/rules/security.md)).

## Decision

- Identity provider: **SURFconext** (OIDC). Scopes `openid profile email`; claims
  `name`, `nickname`, `preferred_username`, `email`.
- The **API** runs the authorization code flow with PKCE and a client secret, using
  `openid-client`:
  1. `GET /api/auth/login`: create `state`, `nonce` and the PKCE verifier, store them in the session, redirect.
  2. `GET /api/auth/callback`: check `state`, exchange the code, validate the ID token
     (signature via JWKS, RS256 only, `iss`, `aud`, `exp`, `nonce`), upsert the user,
     regenerate the session ID, redirect to `/`.
  3. `GET /api/auth/me`: current user or 401.
  4. `POST /api/auth/logout`: destroy the session.
- **Sessions** are stored server-side in the SQLite `sessions` table. The cookie is
  `HttpOnly`, `Secure`, `SameSite=Lax`, with a sliding expiry (for example 8 hours).
- The browser holds **no tokens**, only the session cookie.
- CSRF protection on all state-changing requests (`@fastify/csrf-protection`), and rate
  limiting on `/api/auth/*`.
- Display name priority: `preferred_username` > `nickname` > `name` > `sub`.
- Optional dev-only mock login, allowed **only** when `NODE_ENV=development` **and**
  `AUTH_MODE=dev` (Q15). This replaces the specification's rule, which would allow it when
  `NODE_ENV` is not set.

## Consequences

- Authorization is enforced only in the API; hiding UI elements is not a security measure.
- The developer states that the SURFconext client is registered, that `preferred_username`
  and `nickname` are released, and that `localhost` redirect URIs are allowed on the test
  environment (Q13).
- ID token validation is tested against an in-process fake provider: valid token, wrong `aud`,
  wrong `iss`, expired, bad `nonce`, missing `sub`, another signing key, HS256, `alg: none`,
  `state` mismatch.

## Implementation (Phase 4, 2026-12-09)

Dependencies (evaluated before installation: MIT, maintained, no install scripts):
`openid-client` ^6.9.1, `@fastify/cookie` ^11.1.5, `@fastify/session` ^11.2.1,
`@fastify/csrf-protection` ^8.0.2, `@fastify/rate-limit` ^11.3.0. `@fastify/helmet` is
deferred to the phase that serves the SPA (Phase 7/8).

- `apps/api/src/auth/oidc.ts`: discovery (cached; retried after a failure), authorization URL
  with `state`, `nonce`, PKCE S256, scope `openid profile email` and a `claims` request;
  code exchange with `client_secret_post`. ID tokens must be RS256 and their **signature is
  checked against the provider's JWKS** (`enableNonRepudiationChecks`). openid-client skips
  that check by default for token-endpoint responses (OIDC Core 3.1.3.7 allows relying on
  TLS); a test showed a token signed with another key was accepted until it was turned on.
  Claims are validated with Zod.
- `apps/api/src/auth/plugin.ts`: cookie, session, CSRF and rate-limit plugins, and a
  **default-deny guard**: every `/api/*` path (also unknown ones) returns 401 without a
  session, except `/api/health`, `/api/auth/*` and `/api/public/*`. Every POST/PUT/PATCH/DELETE
  needs the session's CSRF token in the `x-csrf-token` header (403 otherwise); the SPA gets the
  token from `GET /api/auth/me`.
- Session cookie `releasecalendar.sid`: `HttpOnly`, `SameSite=Lax`, `Path=/`, sliding expiry
  (`session.maxAgeHours`, default 8). `Secure` everywhere except `NODE_ENV=development`.
  `saveUninitialized: false`: no session is created until a login starts.
- Session renewal after login: `@fastify/session` v11 keeps the store key and rotates a signed
  **generation ID** in the cookie on `regenerate()`. A cookie from before the login no longer
  matches and is treated as having no session (tested), so session fixation is prevented.
- `apps/api/src/auth/session-store.ts`: own SQLite store (Q20) on the `sessions` table, with
  `compareAndSet` (generation check), expiry on read and an hourly cleanup of expired rows.
- Session secret: `SESSION_SECRET` or `session.secret`, at least 32 characters; the API refuses
  to start without one, except in development, where a random secret is generated (sessions
  then end on restart). OIDC client secret: `OIDC_CLIENT_SECRET` or `oidc.clientSecret`.
- `oidc.issuer` must be https; `oidc.redirectUri` must be https except for `localhost`.
- `AUTH_MODE=dev` with any `NODE_ENV` other than `development` stops the API at startup (Q15).
  The mock login signs in a fixed user `dev-user` ("developer"); the callback route returns 404.
- Rate limit: 20 requests per minute per client IP on every `/api/auth/*` route.
- A failed or unexpected callback redirects to `/?login=failed` and logs a warning; the
  callback query (authorization code) is redacted from request logs.
- **Tokens are kept** (developer decision): access, refresh and ID token are stored in the
  server-side session, never returned to the browser (`/api/auth/me` returns only user fields
  and the CSRF token).

### Risks accepted

- Stored tokens are **not encrypted**: they are readable in the `sessions` table and in
  database backups. Encrypting them (with a key from the environment) is a possible follow-up.
- SURFconext access tokens cannot call the GitHub API; GitHub access uses the configured
  `GITHUB_TOKEN_<APP>` tokens (Phase 6).

## Open questions

None for this ADR. Q18 and Q20 are decided: see
[OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md).
