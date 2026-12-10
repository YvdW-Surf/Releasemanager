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

## Implementation (Phase 7, 2026-12-10)

Dependencies evaluated and approved by the developer on 2026-12-10 (all MIT; the resolved tree
of 130 packages has no install scripts and `npm audit` reported 0 vulnerabilities):

| Package | Version | Note |
|---|---|---|
| `react-router` | 8.5.4 | Needs React ≥ 19.2.7 (installed 19.3.1) |
| `@tanstack/react-query` | 5.108.7 | |
| `react-markdown` + `remark-gfm` | 10.1.0 / 4.0.1 | |
| `@dnd-kit/core`, `sortable`, `utilities` | 6.3.1 / 10.0.0 / 3.2.2 | Stable line; **not published since December 2024** while its authors work on a rewrite (`@dnd-kit/react`, 0.x). Chosen by the developer over the 0.x rewrite and over native drag-and-drop |
| `@testing-library/user-event` (dev) | 14.6.14 | |

Decisions made while implementing:

- A **data router** (`createBrowserRouter`; `createMemoryRouter` in tests), because the
  unsaved-changes prompt needs `useBlocker`.
- **Error boundary placement:** one `errorElement` on the layout route. A rendering error
  replaces the page with a message; the header stays usable.
- `GET /api/auth/me` is fetched once per page load and never refetched on focus, because
  `/api/auth/*` allows 20 requests per minute. It also returns the CSRF token, which the SPA
  keeps in memory only. Its response schema is `currentUserSchema` in `packages/shared`.
- Any 401 (query or mutation) sets the current user to `null` and drops all other cached data.
- Optimistic auto-save recomputes status, progress, behind, complete and production date with
  the shared status rules; overlaps come from the refetch after the save.
- Planned dates save when the date field loses focus (or on Enter), not on every change:
  browsers report a complete date after each digit of the year.
- Toasts are a small React context (`components/Toasts.tsx`), not a library.
- The create form leaves empty tags and the deployment steps to the API defaults (release
  number, template). Picking a GitHub release fills the version and, unless the user has
  edited them, the changes.
- Keyboard reordering uses dnd-kit's keyboard sensor on a "Move" button per row, with
  screen-reader announcements.

## Consequences

- Server data is never copied into component state; components read it from query hooks
  (in line with "prefer derived state" in [architecture.md](../../.claude/rules/architecture.md)).
- Each library still needs the dependency evaluation before installation.
