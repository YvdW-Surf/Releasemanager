# ADR-0012: npm workspaces monorepo

- **Status:** Accepted (source: ReleaseCalendar requirements specification (provided by the developer 2026-12-09); npm chosen over pnpm in line with [ADR-0005](0005-npm-with-committed-lockfile.md))
- **Date:** 2026-12-09

## Context

The SPA, the API and the shared package must be developed, type-checked and tested
together, and share code without publishing packages.

## Decision

Use **npm workspaces** with this layout:

```
apps/web/          React + Vite SPA (the existing application moves here)
apps/api/          Fastify API
packages/shared/   Zod schemas, shared types, release status logic
config/            config.example.yaml, deployment step templates (markdown)
```

- One root `package-lock.json`.
- TypeScript project references across workspaces; type checking uses `tsc -b`
  (see [ADR-0002](0002-strict-typescript-configuration.md)).
- `npm run verify` covers all workspaces.

## Consequences

- `npm run dev` runs the Vite dev server and the API (watch mode) side by side, once the API exists.

## Implementation (Phase 1b, 2026-12-09)

- Root package renamed to `releasecalendar`; the SPA is workspace `@releasecalendar/web`.
- `src/`, `index.html`, `vite.config.ts` and the app tsconfigs moved to `apps/web/`.
- `workspaces` is `["apps/*", "packages/*"]` (`packages/*` added in Phase 2 with `packages/shared`).
- Internal packages export their TypeScript source and have no build step
  ([ADR-0011](0011-shared-zod-schemas-and-domain-logic.md)).
- Each workspace declares the dependencies its own scripts use (the web workspace includes
  `typescript` for its `tsc -b && vite build`). The root keeps only repository-wide tooling
  (TypeScript, ESLint and plugins).
- Root scripts: `typecheck` (`tsc -b` via the root solution file) and `lint` run once for the
  repository; `test` and `build` run in every workspace (`--workspaces --if-present`);
  `dev` and `preview` run the web workspace.
- ESLint ignore patterns and the Node-globals pattern for `*.config.*` files use `**/` so they
  also match inside workspaces.
- Verified: no installed package version changed; `npm run verify` passes; ESLint lints the
  moved files.
- CI must type-check with `tsc -b`, not `tsc --noEmit`, or it checks nothing.
