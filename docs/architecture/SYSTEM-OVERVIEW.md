# System Overview

> Status: revised 2026-12-07. Sections are marked **Current state (verified)**,
> **Developer-provided** (stated by the developer, not verifiable in code) or
> **Open decisions**. Nothing under "Open decisions" is implemented.

## Purpose (developer-provided)

Release Manager is a proof of concept (README: "Releasemanager POC"). Its intended
purpose is to read version numbers of selected open-source projects from their
GitHub repositories.

A later version may trigger GitHub Actions on behalf of an authenticated user.
That is future scope and not designed.

The source code does not yet reflect this purpose: it renders a static "Hello World" page.

## Current state (verified)

| Aspect | Value |
|---|---|
| Application type | Client-side Single Page Application. No SSR, no backend in this repository |
| UI | React and react-dom (declared `^19.2.0`, installed 19.3.1) |
| Build / dev server | Vite (installed 7.3.8) with `@vitejs/plugin-react` |
| Language | TypeScript (installed 5.9.3), strict mode, project references |
| Static analysis | ESLint (installed 10.16.0), flat config: typescript-eslint, react, react-hooks, jsx-a11y |
| Tests | `vitest run` script defined, but Vitest is **not installed** (see [ADR-0004](../adr/0004-vitest-as-test-runner.md)) |
| Package manager | npm, `package-lock.json` (lockfile v3) |
| Development environment | Dev container, `node:26-trixie-slim` (see [ADR-0008](../adr/0008-dev-container-as-reference-environment.md)) |
| CI | None |
| Functionality | Static "Hello World" page. No features, integrations or data access |

## Context

```
 ┌──────────┐        ┌────────────────────────┐        ┌──────────────────────┐
 │  User    │ ─────▶ │ Release Manager (SPA)  │ ─ ─ ─▶ │ GitHub (public repos)│
 │ (browser)│        │ static files           │ planned│ read-only            │
 └──────────┘        └────────────────────────┘        └──────────────────────┘
```

The dashed arrow is planned and not implemented. See [INTEGRATION-ARCHITECTURE.md](INTEGRATION-ARCHITECTURE.md).

## Out of scope (developer-provided)

- **Ticketing system.** The branch name refers to a ticketing system. This is a separate,
  self-hosted system that has not been selected yet. It will connect to GitHub on its own
  and sync with tickets there. It is not part of this application and has no
  integration with it.
- **Triggering GitHub Actions / user authentication.** Future version, not designed.

## Open decisions

- Target users and usage volume.
- Hosting / deployment target (static hosting, or hosting with a server component).
- Whether the POC is expected to become a production application.

## Related documents

- [APPLICATION-STRUCTURE.md](APPLICATION-STRUCTURE.md)
- [ARCHITECTURE-PRINCIPLES.md](ARCHITECTURE-PRINCIPLES.md)
- [DATA-FLOW.md](DATA-FLOW.md)
- [INTEGRATION-ARCHITECTURE.md](INTEGRATION-ARCHITECTURE.md)
- [SECURITY-ARCHITECTURE.md](SECURITY-ARCHITECTURE.md)
- [ERROR-HANDLING.md](ERROR-HANDLING.md)
- Architecture Decision Records: [../adr/](../adr/)
- Rules for AI-assisted development: [../../.claude/CLAUDE.MD](../../.claude/CLAUDE.MD), [../../.claude/rules/](../../.claude/rules/)
