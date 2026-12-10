# Data Flow

> Status: revised 2026-12-09.

## Current state (verified)

The application has no data flow: no state, context, stores, data fetching,
routing or use of environment variables (`import.meta.env`).

## Target architecture (decided)

### Request path

```
React component
   │  uses
   ▼
TanStack Query hook ──▶ typed fetch client ──▶ /api/... (same origin, session cookie, CSRF token)
(apps/web/src/api)       parses responses                    │
                         with shared Zod schemas             ▼
                                                  Fastify route handler
                                                  validates body/params/query with shared Zod schemas
                                                             │
                                                             ▼
                                                  Service (business logic,
                                                  status rules from packages/shared)
                                                             │
                                                             ▼
                                                  Drizzle ──▶ SQLite
```

([ADR-0009](../adr/0009-backend-for-frontend-with-fastify.md),
[ADR-0011](../adr/0011-shared-zod-schemas-and-domain-logic.md),
[ADR-0013](../adr/0013-react-router-and-tanstack-query.md))

### State ownership

| State | Owner |
|---|---|
| Releases, users, configuration, GitHub data | API (database or config); cached in the SPA by TanStack Query |
| Login state | API session; the SPA asks `GET /api/auth/me` on startup |
| Overview filters and sort order | URL query string |
| Theme choice | `localStorage` |
| Unsaved form input | Component state, until a manual save |

### Calculated values

Status, progress, "behind", "complete" and overlap are **computed on read** by pure
functions in `packages/shared`, because they depend on today's date and on the environment
rows ([ADR-0010](../adr/0010-sqlite-with-drizzle-orm.md)). `GET /api/releases` returns
them with each release.

### Release status rules (decided)

"Production environments" are the environments with `production: true` in config; no
environment keys are hard-coded (Q2). Today is the current date in **Europe/Amsterdam** (Q7).

| Value | Rule | Source |
|---|---|---|
| Status | The checked environment with the highest `rank`. Environments without a rank (for example `loadbalancer 50/50`) never determine the status | Q4 |
| Progress | Checked environments / all environments in the release's list. With no environments: **"n/a"** | Spec, Q6 |
| Behind | An environment is not checked and its planned date is **before** today | Q7 |
| Complete (`done`) | The release has at least one production row, and every production row in **its own list** is checked. Computed, not stored | Q3, Q28 |
| Production date | The **latest** planned date of the production rows in the release's **own list**, only if **every** one of them has a planned date; otherwise none (also none without production rows) | Q1, Q28 |
| Overlap | Two releases (any applications) have a production-environment planned date on the same day | Q8 |

Release number and version (Q9, revised in Phase 6): the GitHub tag fills the version; the
release number is an integer typed by the user. Both are unique per application (Q26).

### Saving

| Edit | How it is saved |
|---|---|
| Environment checkbox, planned date, order | **Auto-save**: `PATCH` or `PUT .../order`, with an optimistic update that is rolled back on error. Does **not** change `releases.updated_at` (Q10) |
| Other release fields | **Manual save**: `PUT /api/releases/:id` with the `updated_at` the edit started from. The API answers **409** if the release changed in the meantime |
| Leaving the page with unsaved changes | Asks for confirmation |

### Releases API (implemented, Phase 5)

Endpoints as in the specification's API table, except the GitHub proxy (Phase 6). Request and
response bodies are Zod schemas in `packages/shared/src/release-api.ts`; the API validates every
body, parameter and query with `safeParse` (no type-provider dependency). Decisions:

- `GET /api/releases`: `responsible=mine` is resolved by the API to the logged-in user, so a
  bookmarked "mine" link works for everyone. `sort=date` (default): production date, earliest
  first, releases without one last. `sort=status`: highest status rank first, releases without
  status last. Ties: release number, then ID. Unknown query parameters are rejected (400).
- The list returns keys (application, responsible `sub`, status environment); the SPA maps them
  to labels with `GET /api/config` and `GET /api/users`.
- `POST /api/releases` defaults: type `app`; both tags = release number; deployment steps =
  the template of the type; responsible = the creator; checklist = `defaultEnvironments`.
- `PUT /api/releases/:id` replaces all editable fields and must send `updatedAt`; a mismatch is
  409. The new `updatedAt` is always later than the old one, even within one millisecond.
- Responsible must be a user who has logged in before (or `null`); application and environment
  keys must be configured (400). Duplicates per application are 409 with `field`.
- Environment rows: `POST` adds a configured environment at the end (409 if already listed);
  `PUT .../order` must contain every row ID of the release exactly once (400 otherwise).
- `GET /api/public/releases`: only releases with a production date (Q1), earliest first; fields
  `id`, `applicationLabel`, `productionDate`, `changes`. Rate-limited to 60 requests per minute
  per IP (Q16).
- `GET /api/users` returns `sub` and display name only, no e-mail addresses.
- Deployment templates (`app-deployment-steps.md`, `infra-deployment-steps.md`) are read from the
  configuration file's directory **at startup**; a missing file stops the API. Edits need a
  restart; existing releases keep their copy.

### Configuration

The API reads the YAML file (`CONFIG_PATH`), applies secret overrides from environment
variables, and validates it with Zod at startup. Startup validation also checks that every
key in the default environment list exists among the configured environments (Q5) and that
colours are hex values (Q17); `rank` is optional (Q4). The SPA gets only non-secret parts from
`GET /api/config`.

### Data model

Tables: `releases`, `release_environments`, `users`, `sessions`. The column definitions
are in the [requirements specification](../requirements/RELEASECALENDAR-SPEC.md#data-model),
with these changes: the `done` column is dropped, because "complete" is computed (Q3), and both
(`application`, `release_nr`) and (`application`, `version`) are unique (Q26). The Drizzle
schema is `apps/api/src/db/schema.ts` (Phase 3).

## Open decisions

- Q27: GitHub tags that are not plain numbers.

See [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).
