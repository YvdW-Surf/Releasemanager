# Application Structure

> Status: revised 2026-12-09.

## Current state (verified)

Since Phase 1b, an npm workspaces repository ([ADR-0012](../adr/0012-npm-workspaces-monorepo.md)).

```
package.json            Root "releasecalendar": workspaces ["apps/*", "packages/*"], shared tooling (TypeScript,
                        ESLint), scripts that run across workspaces, ESLint plugin overrides
package-lock.json       One lockfile for all workspaces
tsconfig.json           Solution file: references apps/web, apps/api and packages/shared
eslint.config.mjs       ESLint flat config for the whole repository (see ADR-0003)
.prettierignore         Files Prettier skips: lockfile, Markdown, .claude/, generated migrations (see ADR-0003)
apps/
  web/                  "@releasecalendar/web": the React + Vite SPA
    package.json        App dependencies; scripts dev, build, preview, test
    index.html          Entry HTML; mounts /src/main.tsx into #root (title: "ReleaseCalendar")
    vite.config.ts      Vite + Vitest config (React plugin, dev server with /api proxy, jsdom; ADR-0004, ADR-0007)
    tsconfig.json       Solution file: references the two configs below
    tsconfig.app.json   Type-checks src/ (browser, DOM libs, vite/client types)
    tsconfig.node.json  Type-checks vite.config.ts (Node context)
    src/
      main.tsx          Applies the stored theme; createRoot + browser router + query client
      App.tsx           Route table and providers (query client, toasts, router)
      index.css         Theme tokens (light/dark), base element styles
      api/              The only fetch calls: typed client (Zod-validated, CSRF, 401 handling),
                        query client and keys, hooks for session, reference data, GitHub, releases
      components/       Layout (header, theme switcher, error boundary), markdown view/editor,
                        environment checklist, release fields, status badge, progress, toasts, states
      routes/           Pages (home, public view, overview, new release, release detail) and
                        their pure helpers (URL filters, form draft ↔ API request)
      lib/              Formatting, colours, theme preference, class names
      test-support/     Fake API (stands in for fetch) and renderApp()
  api/                  "@releasecalendar/api": the Fastify API (ADR-0009)
    package.json        Dependencies; scripts dev, start, test, db:generate
    tsconfig.json       Node 26 ESM (nodenext), Node types
    drizzle.config.ts   drizzle-kit settings (migration generation only)
    vitest.config.ts    Longer test timeout (ADR-0004)
    drizzle/            Generated SQL migrations (do not edit by hand)
    src/
      main.ts           Entry point: config, templates, database, SPA folder, listen, shutdown
      startup.ts        Config and template loading shared by main.ts and cli/
      cli/              seed.ts (npm run db:seed, development only), backup.ts (npm run db:backup)
      app.ts            buildApp(): Fastify instance with error handler, headers/SPA, auth plugins and routes
      auth/             OIDC client, session store, session/CSRF/rate-limit plugins, access guard (ADR-0014)
      config/           YAML loading + Zod validation, secrets from the environment
      db/               Drizzle schema, openDatabase(), health check
      http/             Request validation (Zod safeParse → 400), service errors → 400/404/409, generic 500;
                        web.ts: security headers (helmet, CSP) and the built SPA with index.html fallback
      routes/           HTTP handlers (health, auth, releases, config/users/templates/public, GitHub proxy)
      services/         Business logic (releases, users, deployment templates, GitHub client with cache,
                        example data, backups)
      test-support/     Test fixtures: config, templates, logged-in app, fake OIDC provider, fake GitHub
packages/
  shared/               "@releasecalendar/shared": domain schemas and release status rules (ADR-0011)
    package.json        Depends on zod; exports src/index.ts (no build step); script test
    tsconfig.json       ES2022 only: no DOM and no Node types
    src/
      index.ts          Public exports
      schemas.ts        Zod schemas: ISO date, hex colour, environment config, environment row
      release-status.ts Status, progress, behind, complete, production date, overlap, today
      release-api.ts    Request and response schemas of the releases API (used by API and SPA)
      github-api.ts     Response schemas of the GitHub proxy
      users.ts          Display name rule
      *.test.ts         Unit tests (node environment)
config/
  config.example.yaml   Example API configuration, also used by npm run dev:api
  config.docker.yaml    Configuration for the Docker image (/data paths, 0.0.0.0); same applications and environments
  app-deployment-steps.md    Deployment steps template for application releases (placeholder, Q23)
  infra-deployment-steps.md  Deployment steps template for infrastructure releases (placeholder, Q23)
data/                   Local SQLite database (git-ignored; created by the API)
Dockerfile              Multi-stage image: SPA build, then API with production dependencies, non-root (ADR-0016)
.dockerignore           Keeps node_modules, builds, data, docs, config, .git, .claude and .env files out of the build
docker-compose.yml      Local run: mock login, data volume, seed on an empty database (docs/OPERATIONS.md)
.github/workflows/      ci.yml: checks and Docker image build on pushes to main and pull requests (ADR-0016)
.devcontainer/          Reference development environment (see ADR-0008)
.claude/                AI-assistant charter, rules, skills, docs and permissions (see ADR-0006)
  hooks/                Empty directory, not tracked by git
docs/
  architecture/         Architecture documentation
  adr/                  Architecture Decision Records
  requirements/         ReleaseCalendar requirements specification
  OPERATIONS.md         Docker run, production settings, backup and restore
```

Root scripts: `typecheck`, `lint` and `format:check` (and `format`) run once for the whole repository; `test` and `build`
run the script of every workspace that has one; `dev` and `preview` run the web workspace;
`dev:api` runs the API with `config/config.example.yaml`; `db:seed` and `db:backup` run the API's
scripts (by default against the same configuration).
A `dist/` folder may still exist at the repository root from builds before Phase 1b. It is
git-ignored and no longer produced.

### Known issues (verified, documented only)

| Issue | Detail |
|---|---|
| Upper-case file names | `.claude/CLAUDE.MD` and `.claude/skills/integrate-library/SKILL.MD` use an upper-case extension. They are found today only because the workspace is a case-insensitive Windows (drvfs) mount. On a case-sensitive file system they may not be found (assumption, not tested). |
| `.vscode/setting.json` | Misnamed (VS Code reads `settings.json`), so it has no effect. It is also git-ignored. |

## Target structure (decided, [ADR-0012](../adr/0012-npm-workspaces-monorepo.md))

```
apps/
  web/                    React + Vite SPA (the current src/ moves here in Phase 1)
    src/
      routes/             Pages: public, overview, release detail, new release
      components/         UI components (EnvironmentChecklist, ProgressBar, ...)
      api/                Typed fetch client + TanStack Query hooks
      theme/              Light/dark/auto mode
  api/                    Fastify API
    src/
      routes/             HTTP handlers only
      services/           Business logic (releases, GitHub, auth)
      db/                 Drizzle schema, migrations, seed
      config/             YAML loading + Zod validation
packages/
  shared/                 Zod schemas, shared types, release status logic (pure functions)
config/
  config.example.yaml
  app-deployment-steps.md
  infra-deployment-steps.md
Dockerfile
docker-compose.yml
```

Layer rules:

| Layer | May contain | Must not contain |
|---|---|---|
| `apps/web/src/components`, `routes` | Rendering, UI state | `fetch` calls, business rules |
| `apps/web/src/api` | Typed HTTP calls, query hooks, response parsing | Rendering |
| `apps/api/src/routes` | Request parsing, calling services, HTTP status codes | Business rules, database access |
| `apps/api/src/services` | Business logic | HTTP details |
| `apps/api/src/db` | Drizzle schema and queries | Business rules |
| `packages/shared` | Schemas, types, pure functions | Browser-only or Node-only APIs |

Conventions (decided, Q24):

- Tests next to the code they test: `*.test.ts` / `*.test.tsx`.
- Named exports only; no default exports.
- Styling: CSS modules per component ([ADR-0015](../adr/0015-css-modules-and-custom-properties.md)).
