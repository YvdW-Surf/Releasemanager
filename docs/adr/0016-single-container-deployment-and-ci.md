# ADR-0016: Single-container deployment and CI with GitHub Actions

- **Status:** Accepted (source: ReleaseCalendar requirements specification (provided by the developer 2026-12-09))
- **Date:** 2026-12-09

## Context

The API and the built SPA run as one process ([ADR-0009](0009-backend-for-frontend-with-fastify.md)),
with a SQLite file that must survive restarts ([ADR-0010](0010-sqlite-with-drizzle-orm.md)).

## Decision

- **Multi-stage Dockerfile:** the build stage installs dependencies, builds the SPA and
  compiles the API; the runtime stage is a slim Node image with production dependencies
  only, running as a non-root user.
- The SQLite file lives on a volume mounted at `/data`.
- `docker-compose.yml` for local runs: creates the database, applies migrations, and seeds
  example data when the database is empty.
- Configuration from an external YAML file (path in `CONFIG_PATH`); secrets can be
  overridden by environment variables (`OIDC_CLIENT_SECRET`, `SESSION_SECRET`, `GITHUB_TOKEN_<APP>`).
- **GitHub Actions CI** on pushes to `main` and on pull requests: type check (`tsc -b`) for
  all workspaces, ESLint and Prettier check, Vitest, production build, Docker image build.
  CI uses the Node version of the Docker image only.

## Consequences

- The dev container ([ADR-0008](0008-dev-container-as-reference-environment.md)) has no Docker,
  so `docker compose up` runs on the host.
- The runtime image needs whatever the SQLite driver requires (Q19).
- Daily backups are triggered by host cron, outside the container (Q21).
- Production runs behind a reverse proxy that terminates TLS (Q18, interpretation to confirm
  in Phase 4).
- The specification's CI step `tsc --noEmit` is replaced by `tsc -b`, because `tsc --noEmit`
  with project references checks no files (see [ADR-0002](0002-strict-typescript-configuration.md)).

## Open questions

Q21 (restore procedure), Q23 (Confluence content for the seed data): see
[OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md).
