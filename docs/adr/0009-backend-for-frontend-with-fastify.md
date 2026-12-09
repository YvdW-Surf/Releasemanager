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

## Open questions

Q18: production runs behind a reverse proxy that terminates TLS, so `trustProxy` is enabled
(interpretation, to confirm in Phase 4). See [OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md).
