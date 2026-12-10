# System Overview

> Status: revised 2026-12-09. Sections are marked **Current state (verified)**,
> **Target architecture (decided)** or **Developer-provided**. Nothing under
> "Target architecture" is implemented yet.

## Purpose (developer-provided)

ReleaseCalendar replaces the release calendar currently maintained in Confluence. It gives
one view of software releases across applications and environments, with status tracking,
progress monitoring and support for the deployment workflow.

Source: [ReleaseCalendar requirements specification](../requirements/RELEASECALENDAR-SPEC.md),
provided 2026-12-09. Clarifications that take precedence: [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).

The product name is **ReleaseCalendar** (Q22). The npm packages are `releasecalendar` (root) and
`@releasecalendar/web`; the git repository itself is still called `release manager`.

## Current state (verified)

| Aspect | Value |
|---|---|
| Application | SPA with public view, overview, create and detail pages (Phase 7) on top of the API (Phases 3–6) |
| Repository layout | npm workspaces: the SPA `apps/web` and `packages/shared` ([ADR-0012](../adr/0012-npm-workspaces-monorepo.md)) |
| Domain logic | Release status rules and domain schemas in `packages/shared`, with unit tests ([ADR-0011](../adr/0011-shared-zod-schemas-and-domain-logic.md)) |
| Type | SPA (`apps/web`) plus an API (`apps/api`, Fastify) with SQLite; in development Vite forwards `/api` to the API |
| UI | React and react-dom (declared `^19.2.0`, installed 19.3.1) |
| Build / dev server | Vite (installed 7.3.8) with `@vitejs/plugin-react` |
| Language | TypeScript (installed 5.9.3), strict, project references |
| Static analysis | ESLint (installed 10.16.0), flat config |
| Tests | Vitest 5; SPA tests with React Testing Library, user-event and jsdom against a fake API ([ADR-0004](../adr/0004-vitest-as-test-runner.md)) |
| Package manager | npm with lockfile |
| Development environment | Dev container, Node 26 ([ADR-0008](../adr/0008-dev-container-as-reference-environment.md)) |
| CI | GitHub Actions on pushes to `main` and pull requests: checks job and Docker image job ([ADR-0016](../adr/0016-single-container-deployment-and-ci.md)) |

## Target architecture (decided)

```
            ┌───────────────────────── one container, one origin ─────────────────────────┐
 ┌──────┐   │ ┌──────────────┐  /api (JSON, session cookie)  ┌──────────────┐   ┌─────────┐ │
 │ User │──▶│ │ SPA (React,  │ ─────────────────────────────▶│ API (Fastify)│──▶│ SQLite  │ │
 │      │   │ │ Vite build)  │                               │ BFF          │   │ /data   │ │
 └──────┘   │ └──────────────┘                               └──────┬───────┘   └─────────┘ │
            └───────────────────────────────────────────────────────┼─────────────────────────┘
                                        OIDC (login) ┌──────────────┴────────┐ REST (releases)
                                                     ▼                       ▼
                                              ┌────────────┐          ┌──────────┐
                                              │ SURFconext │          │  GitHub  │
                                              └────────────┘          └──────────┘
```

| Area | Decision | ADR |
|---|---|---|
| Frontend | React + Vite SPA, React Router, TanStack Query | [0013](../adr/0013-react-router-and-tanstack-query.md) |
| Backend | Node.js + TypeScript, Fastify, backend-for-frontend | [0009](../adr/0009-backend-for-frontend-with-fastify.md) |
| Database | SQLite on a volume, Drizzle ORM | [0010](../adr/0010-sqlite-with-drizzle-orm.md) |
| Validation and domain logic | Shared Zod schemas and pure status functions | [0011](../adr/0011-shared-zod-schemas-and-domain-logic.md) |
| Repository layout | npm workspaces: `apps/web`, `apps/api`, `packages/shared` | [0012](../adr/0012-npm-workspaces-monorepo.md) |
| Authentication | SURFconext OIDC run by the API; server-side sessions | [0014](../adr/0014-oidc-authentication-with-server-side-sessions.md) |
| Styling | CSS modules and custom properties; light/dark/auto | [0015](../adr/0015-css-modules-and-custom-properties.md) |
| Deployment and CI | Single Docker container; GitHub Actions | [0016](../adr/0016-single-container-deployment-and-ci.md) |

Main capabilities: a public list of production dates; an authenticated overview with
status, progress, "behind" and overlap warnings, and filters; create and edit releases,
pre-filled from GitHub releases; a per-environment checklist with auto-save and drag-and-drop
ordering; deployment steps and rollback information in markdown.

Constraints: one API instance (SQLite); all authenticated users have full access (no roles);
production runs behind a reverse proxy that terminates TLS (Q18, to confirm in Phase 4).

## Out of scope (developer-provided)

- **Ticketing system.** A separate, self-hosted system (not selected yet) that connects to
  GitHub on its own. No integration with this application.
- Horizontal scaling and role-based access control.

## Delivery

The work is split into phases 0–9 (approved 2026-12-09). Phase 0 is this documentation.
Remaining open questions (Q19–Q21 restore, Q23, Q26, Q27) are tied to later phases:
see [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).

## Related documents

- [APPLICATION-STRUCTURE.md](APPLICATION-STRUCTURE.md)
- [ARCHITECTURE-PRINCIPLES.md](ARCHITECTURE-PRINCIPLES.md)
- [DATA-FLOW.md](DATA-FLOW.md)
- [INTEGRATION-ARCHITECTURE.md](INTEGRATION-ARCHITECTURE.md)
- [SECURITY-ARCHITECTURE.md](SECURITY-ARCHITECTURE.md)
- [ERROR-HANDLING.md](ERROR-HANDLING.md)
- [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md)
- Requirements: [../requirements/RELEASECALENDAR-SPEC.md](../requirements/RELEASECALENDAR-SPEC.md)
- Architecture Decision Records: [../adr/](../adr/)
- Rules for AI-assisted development: [../../.claude/CLAUDE.MD](../../.claude/CLAUDE.MD), [../../.claude/rules/](../../.claude/rules/)
