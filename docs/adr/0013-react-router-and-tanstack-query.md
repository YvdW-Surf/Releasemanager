# ADR-0013: React Router and TanStack Query in the SPA

- **Status:** Accepted (source: ReleaseCalendar requirements specification (provided by the developer 2026-12-09))
- **Date:** 2026-12-09

## Context

The SPA needs several routes with deep links, server-state caching, and optimistic
updates for auto-save. Changing routing and data access needs approval
([architecture.md](../../.claude/rules/architecture.md)); the developer gave it through the specification.

## Decision

- **React Router** for client-side routing:

  | Route | View | Auth |
  |---|---|---|
  | `/` | Public view (logged out) or overview (logged in) | Optional |
  | `/releases/new` | Create release | Required |
  | `/releases/:id` | Release detail | Required |

- **TanStack Query** for server state: caching, loading and error states, and optimistic
  updates for auto-save, rolled back on error.
- A typed fetch client in `apps/web/src/api/`, with TanStack Query hooks. Components never
  call `fetch` directly.
- Overview filters and sort order live in the URL query string, so views can be bookmarked.
- Any HTTP 401 response returns the SPA to the logged-out state.
- No separate client-state library; React state covers UI-only state.
- Other UI libraries: `@dnd-kit` (drag and drop with keyboard support), `react-markdown` +
  `remark-gfm` (markdown without raw HTML).

## Consequences

- Server data is never copied into component state; components read it from query hooks
  (in line with "prefer derived state" in [architecture.md](../../.claude/rules/architecture.md)).
- Each library still needs the dependency evaluation before installation.
