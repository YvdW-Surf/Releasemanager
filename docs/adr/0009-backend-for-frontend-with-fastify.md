# ADR-0009: Backend-for-frontend API with Fastify

- **Status:** Accepted (source: ReleaseCalendar requirements specification (provided by the developer 2026-12-09))
- **Date:** 2026-12-09
- **Supersedes:** [ADR-0001](0001-client-side-spa-with-react-and-vite.md)

## Context

ReleaseCalendar needs authentication with a client secret, a database, and GitHub tokens
for private repositories. ADR-0001 recorded that a browser-only SPA cannot hold secrets,
and that such features would need a server-side component.

## Decision

- Keep the React + Vite SPA for the UI.
- Add a Node.js + TypeScript API built with **Fastify**, acting as a backend-for-frontend:
  - it runs the OIDC login ([ADR-0014](0014-oidc-authentication-with-server-side-sessions.md)),
  - it owns all database access ([ADR-0010](0010-sqlite-with-drizzle-orm.md)),
  - it makes all GitHub calls, so tokens never reach the browser.
- JSON REST API under `/api`.
- Development: Vite proxies `/api` to the API (`server.proxy`), so the browser sees one origin.
- Production: the API also serves the built SPA as static files, and serves `index.html`
  for every non-`/api` path so deep links work. One process, one origin.
- Thin route handlers; business logic in services; database access only through Drizzle.
- Fastify plugins planned: `@fastify/cookie`, `@fastify/session`, `@fastify/csrf-protection`,
  `@fastify/rate-limit`, `@fastify/helmet`, `@fastify/static`.
- HTTP calls to external services use the built-in `fetch`, with timeouts.
- Logging: Fastify's built-in structured JSON logger (pino).

## Consequences

- The project now has two runtimes (browser and Node.js), and the API is a trusted
  component that holds secrets.
- One origin means no CORS configuration, and cookies work with `SameSite=Lax`.
- The API is a single instance (see [ADR-0010](0010-sqlite-with-drizzle-orm.md)).
- Each Fastify plugin still needs the dependency evaluation in
  [DEPENDENCIES.MD](../../.claude/docs/DEPENDENCIES.MD) before installation.

## Implementation (Phase 3, 2026-12-09)

- Workspace `@releasecalendar/api` in `apps/api/`, with `fastify` ^5.12.8 (MIT, active) and
  `yaml` ^2.9.1 (ISC, no dependencies) for the configuration file.
- Node 26 runs the TypeScript source directly (type stripping); no build step, no `tsx`.
  `npm run dev:api` uses `node --watch` with `config/config.example.yaml`.
- `src/app.ts`: `buildApp()` creates the Fastify instance without listening, so tests use `inject()`.
- `src/main.ts`: loads the configuration (`CONFIG_PATH`), opens the database, listens on
  `server.host`/`server.port` (defaults `127.0.0.1:3000`), and shuts down cleanly on SIGINT/SIGTERM.
- `src/config/`: Zod schema and loader for the YAML file. Relative database paths are relative
  to the configuration file; `GITHUB_TOKEN_<APP>` overrides tokens (Q12); the default environment
  list must use configured keys (Q5); duplicate keys and ranks are rejected. OIDC, session and
  `trustProxy` settings were added in Phase 4.
- `src/routes/health.ts`: `GET /api/health`, 200 or 503.
- Phase 4 added `@fastify/cookie`, `@fastify/session`, `@fastify/csrf-protection` and
  `@fastify/rate-limit` ([ADR-0014](0014-oidc-authentication-with-server-side-sessions.md));
  `buildApp()` is now async because plugins are registered before the routes.
- Other plugins are added with the features that need them. Vite does not proxy
  `/api` yet; that comes with the first SPA feature that calls the API (Phase 7).

## Open questions

None. Q18 is decided: `server.trustProxy` is configurable and off by default. See
[OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md).
