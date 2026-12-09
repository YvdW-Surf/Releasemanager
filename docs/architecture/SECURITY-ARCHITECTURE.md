# Security Architecture

> Status: revised 2026-12-09. Rules: [`.claude/rules/security.md`](../../.claude/rules/security.md).

## Trust boundaries (target)

| Boundary | Trust |
|---|---|
| Browser / SPA code | Public. Holds no secrets or tokens; everything shipped to it is visible to users |
| API (Fastify) | Trusted. Holds the OIDC client secret, session secret and GitHub tokens; enforces all authorization |
| SQLite file and backups | Sensitive: contains user data (name, e-mail) and sessions |
| SURFconext, GitHub, GitHub release notes | Untrusted input; validated before use |
| YAML configuration | Trusted, but validated at startup |
| Developer environment and AI assistant | Governed by `.claude/settings.json`, the rule files and the dev container |

## Target controls (decided)

### Authentication and sessions ([ADR-0014](../adr/0014-oidc-authentication-with-server-side-sessions.md))

- OIDC authorization code flow with PKCE and client secret, run by the API.
- ID token: signature via JWKS, RS256 only, `iss`, `aud`, `exp`, `nonce` checked; `state` checked on callback.
- Session ID regenerated after login.
- Server-side sessions; cookie `HttpOnly`, `Secure`, `SameSite=Lax`, sliding expiry.
- No tokens in JavaScript or `localStorage`.
- HTTPS required for callback URLs, except `localhost` in development.
- All endpoints require a session except `/api/auth/*`, `/api/public/*` and `/api/health`.
- No roles: every authenticated user has full access (developer decision).

### Request protection

- CSRF protection on all state-changing requests (`@fastify/csrf-protection`), plus `SameSite=Lax`.
- Rate limiting on `/api/auth/*`, the GitHub proxy endpoints and `/api/public/releases` (Q16).
- Every API input (body, params, query) validated with Zod.
- SQL only through Drizzle (parameterized queries).

### Public data

- `/api/public/releases` is intentionally public: application names, production dates and
  GitHub changes (Q16).

### Hosting (interpretation of Q18, confirm in Phase 4)

- Production runs behind a reverse proxy that terminates TLS. Fastify `trustProxy` is enabled,
  so HTTPS detection, `Secure` cookies and per-client rate limiting work.
- Local development over plain-HTTP `localhost` must still work with sessions.

### Output and browser

- CSP via `@fastify/helmet`: `default-src 'self'`; `script-src 'self'`; `style-src 'self'`;
  `connect-src 'self'`; `img-src 'self' data:`; `form-action` includes the OIDC host.
- No inline scripts or styles in the build.
- React escapes output; no `dangerouslySetInnerHTML`.
- Markdown (deployment steps, release notes) rendered without raw HTML.

### Secrets

- Secrets can be supplied by environment variables (`OIDC_CLIENT_SECRET`, `SESSION_SECRET`,
  `GITHUB_TOKEN_<APP>`) instead of the YAML file.
- `GET /api/config` returns only non-secret configuration.
- Environment colours from config are validated as hex values, so they cannot inject CSS (Q17).

### Development-only mock login

- Allowed **only** when `NODE_ENV=development` **and** `AUTH_MODE=dev` (Q15). This is stricter
  than the specification, which would allow it whenever `NODE_ENV` is not `production`.

## Current state (verified)

### Application

- No authentication or authorization; no secrets or environment variables in source code.
- No `dangerouslySetInnerHTML`.
- No Content-Security-Policy.
- The dev server binds to `127.0.0.1` only ([ADR-0007](../adr/0007-local-dev-server-configuration.md)).

### Repository

- `.gitignore` ignores `*.local` but **not `.env`**. Needed before environment files are used.
- The last line of `.gitignore` is `git` with no trailing newline. This ignores any file or
  folder named `git`, and looks unintended.

### AI-assistant guardrails ([ADR-0006](../adr/0006-governed-ai-assisted-development.md))

- The Read tool is denied for `.env`, `.env.*`, `secrets/**`, `*.pem` and `*.key`.
- Dependency and git-mutating commands need confirmation; force push, hard reset and
  `npm publish` are denied; bypass mode is disabled.
- **Bash sandbox disabled on purpose.** The deny rules apply only to the Read tool; a shell
  command such as `cat .env` is not blocked by configuration. The dev container is the
  isolation boundary ([ADR-0008](../adr/0008-dev-container-as-reference-environment.md)).

### Dependency security

- No CI yet. Planned: GitHub Actions ([ADR-0016](../adr/0016-single-container-deployment-and-ci.md)).
  Vulnerability scanning (for example `npm audit`) is not in the specification's CI steps.

## Open decisions

- Q18: confirm the hosting interpretation above (Phase 4).
- Q20: session store (Phase 4). See [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).
- Dependency vulnerability scanning in CI.
- Backup protection: backups (triggered by host cron, Q21) contain personal data.
