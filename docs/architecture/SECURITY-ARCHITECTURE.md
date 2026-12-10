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
- ID token: signature via JWKS (explicitly enabled in openid-client), RS256 only, `iss`, `aud`,
  `exp`, `nonce` checked; `state` checked on callback (implemented, Phase 4).
- Session renewed after login (generation ID rotated; a pre-login cookie no longer works).
- Server-side sessions; cookie `HttpOnly`, `Secure` (not in development), `SameSite=Lax`, sliding expiry.
- No tokens in JavaScript or `localStorage`. OIDC tokens are kept in the server-side session
  **unencrypted** (developer decision; readable in the database and its backups).
- Session secret of at least 32 characters required outside development.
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

### Hosting (Q18, decided)

- Production runs behind a reverse proxy that terminates TLS. `server.trustProxy` must then be
  set (`true` or the proxy's addresses), otherwise HTTPS is not detected, the `Secure` session
  cookie is not sent, and rate limiting sees only the proxy's IP. It is off by default, so
  `X-Forwarded-*` headers cannot be spoofed when there is no proxy.
- Local development over plain-HTTP `localhost` works because `Secure` is dropped when
  `NODE_ENV=development`.

### Output and browser

- CSP via `@fastify/helmet`: `default-src 'self'`; `script-src 'self'`; `style-src 'self'`;
  `connect-src 'self'`; `img-src 'self' data:`; `form-action` includes the OIDC host
  (implemented, Phase 8, `http/web.ts`). Also `script-src-attr 'none'`, `object-src 'none'`,
  `base-uri 'self'`, `frame-ancestors 'none'`, `font-src 'self'`. Outside development:
  `upgrade-insecure-requests` and HSTS; in development neither, so `http://localhost` works.
  Helmet's other headers (for example `X-Content-Type-Options: nosniff`) at their defaults.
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

- Authentication, CSRF and rate limiting in the API (Phases 4–6); see the target controls above.
- SPA (Phase 7): no secrets, no `VITE_` variables, no tokens in storage. The CSRF token is held
  in memory only; `localStorage` holds only the theme choice.
- No `dangerouslySetInnerHTML`. Markdown is rendered with `react-markdown` and `skipHtml`;
  unsafe link targets such as `javascript:` are removed (tested). Links open with
  `rel="noopener noreferrer"`.
- Hiding pages for logged-out users is convenience only; the API enforces access.
- CSP and security headers on every response (Phase 8, see above).
- Container (Phase 8): runs as the image's non-root `node` user; dependencies installed with
  `--ignore-scripts`; tests, test helpers, `.env` files, `.git` and `.claude` are not in the image.
- `db:seed` refuses to run unless `NODE_ENV=development`, so made-up data cannot reach a real
  database by accident.
- Backups contain personal data and the sessions' OIDC tokens ([OPERATIONS.md](../OPERATIONS.md)).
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

- CI (Phase 9, `.github/workflows/ci.yml`) runs `npm audit --audit-level=high`: high and
  critical advisories fail the build, moderate and low ones are only listed (developer
  decision, 2026-12-10). At that date: 4 moderate, all through the dev-only `drizzle-kit`
  (old `esbuild`), no non-breaking fix.
- CI runs with a read-only token (`permissions: contents: read`), does not keep the checkout
  credentials, installs with `--ignore-scripts`, and pins actions to commit SHAs. It uses
  only GitHub's own actions (`actions/checkout`, `actions/setup-node`). It has no secrets
  and publishes nothing.

## Open decisions

- Q18: confirm the hosting interpretation above (Phase 4).
- Q20: session store (Phase 4). See [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).
- Backup protection: backups (triggered by host cron, Q21) contain personal data.
