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

## Implementation (Phase 8, 2026-12-10)

- Base image `node:26.14.0-slim` (Debian, glibc), the dev container's Node version.
- No compile step for the API: Node runs the TypeScript source (type stripping). The build
  stage only builds the SPA; the runtime stage installs the API's production dependencies
  (`npm ci --omit=dev --workspace @releasecalendar/api`, 102 packages) and copies the sources,
  migrations and `apps/web/dist`.
- `npm ci --ignore-scripts` in both stages (Q19).
- The API serves the SPA with `@fastify/static` and sends security headers with
  `@fastify/helmet` (installed with developer approval, 2026-12-10).
- `docker compose up` runs in development mode with the mock login (developer decision,
  2026-12-10), publishes the port on `127.0.0.1` only, mounts `./config` read-only and
  `config/config.docker.yaml` as configuration, and runs the seed script before the API.
- Seed data: `npm run db:seed`, only into an empty database and only with
  `NODE_ENV=development`.
- Backups and restore: [OPERATIONS.md](../OPERATIONS.md).
- **Not built here:** the dev container has no Docker. The image layout was simulated with a
  production-only install in a scratch folder (seed, start, headers, deep links, backup,
  restore). The first real `docker build` happens on a host or in CI (Phase 9).

### CI (Phase 9, 2026-12-10)

`.github/workflows/ci.yml`, on pushes to `main` and on pull requests (so not on pushes to
other branches without a pull request):

- **checks** job: Node 26.14.0 (a step fails if the Dockerfile's version differs),
  `npm ci --ignore-scripts`, `npm audit --audit-level=high`, `npm run typecheck` (`tsc -b`),
  `npm run lint`, `npm run format:check`, `npm test`, `npm run build`.
- **docker** job: `docker build --pull`, then a smoke test that starts the image as
  `docker-compose.yml` does and checks `/api/health`, a deep link, a 401 on `/api/releases`
  and the non-root user. The image is not pushed anywhere.
- `actions/checkout` v7.0.1 and `actions/setup-node` v7.2.0, pinned to commit SHAs; read-only
  token; a newer push cancels the run still in progress.
- Verified locally: the checks job's commands on a clean copy of the repository (fresh
  `npm ci`). Not verified: the workflow on GitHub itself and the docker job (no Docker in the
  dev container).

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
