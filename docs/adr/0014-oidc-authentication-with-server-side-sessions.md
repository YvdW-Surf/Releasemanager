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
- ID token validation needs tests for: valid token, wrong `aud`, wrong `iss`, expired,
  bad `nonce`, wrong algorithm.

## Open questions

Q18 (reverse proxy and `Secure` cookie in development; interpretation to confirm), Q20
(session store, deferred to Phase 4): see
[OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md).
