> **Repository note (2026-12-09):** this is the requirements specification as provided by the
> developer, stored unchanged. Clarifications and decisions that take precedence over this text
> are recorded in [OPEN-QUESTIONS.md](../architecture/OPEN-QUESTIONS.md) and the ADRs in
> [../adr/](../adr/). Notable differences: `done` is computed, not stored (Q3); the release number
> comes from the GitHub tag and the version is typed by the user (Q9); CI type-checks with
> `tsc -b` instead of `tsc --noEmit` ([ADR-0016](../adr/0016-single-container-deployment-and-ci.md)).

# ReleaseCalendar - Requirements Specification (React + Vite SPA)

## Overview

ReleaseCalendar is a web application that replaces the release calendar currently maintained in Confluence. It gives a central view of software releases across multiple applications and environments, with status tracking, progress monitoring and deployment workflow support.

This version of the specification describes the application as a **single-page application (SPA) built with React and Vite**, backed by a small **Node.js/TypeScript API** that handles authentication, database access and calls to GitHub. The React + Vite project is already set up in the `release manager` repository; this document describes what to build on top of it.

---

## Reference Materials

The following Confluence pages contain the original release calendar information:
- **Overview page**: https://confluence.ia.surf.nl/pages/viewpage.action?pageId=209410706&spaceKey=coininfra&title=Releases%2BSURF%2BAccess
- **Template nieuwe app-release**: https://confluence.ia.surf.nl/pages/templates2/viewpagetemplate.action?entityId=223117320&key=coininfra
- **Template infra-release**: https://confluence.ia.surf.nl/pages/templates2/viewpagetemplate.action?entityId=234291201&key=coininfra

---

## Architecture Decisions

| Area | Decision | Rationale |
|---|---|---|
| Frontend | React + Vite + TypeScript (SPA) | Already set up; fast dev server, simple static build |
| Backend | Node.js (current LTS) + TypeScript, **Fastify** | One language across front and back; shared types and validation schemas |
| Auth pattern | **Backend-for-frontend (BFF)** | OIDC code flow runs on the server; browser only holds an HttpOnly session cookie, no tokens in JavaScript |
| Database | **SQLite** (file on a persistent volume) | Small data set (hundreds of releases, a handful of users), zero ops, easy local dev and backups |
| DB access | **Drizzle ORM** with `better-sqlite3` driver | Typed schema in TypeScript, SQL-like queries, generated migrations |
| Validation | **Zod**, shared between SPA and API | One definition of every payload, used for form validation and API input validation |

### Why SQLite, and what it implies

SQLite is a good fit because the application is small, single-tenant and write-light (a few people ticking checkboxes). Choosing it brings these constraints, which the implementation must respect:

- **Single application instance.** The API runs as one container/process that owns the database file. Horizontal scaling (multiple replicas) is out of scope. If that ever becomes necessary, migrate to PostgreSQL; Drizzle keeps that migration limited to the driver and a few column types.
- **WAL mode** is enabled at startup (`PRAGMA journal_mode = WAL`), together with `PRAGMA foreign_keys = ON` and `PRAGMA busy_timeout = 5000`.
- **Persistent storage.** The database file lives on a mounted volume (e.g. `/data/releasecalendar.db`), never inside the container image.
- **Backups.** A daily online backup using SQLite's backup API (`VACUUM INTO` or `better-sqlite3`'s `.backup()`), written to a separate location. Continuous replication (e.g. Litestream) is optional.
- **Type mapping.** SQLite has no native boolean or date types:
  - booleans are stored as `INTEGER` 0/1 (Drizzle `integer({ mode: 'boolean' })`)
  - dates are stored as ISO-8601 `TEXT` (`YYYY-MM-DD` for planned dates, full ISO timestamps for `created_at`/`updated_at`)
- **Migrations** are generated with `drizzle-kit generate` and applied automatically on API startup (`migrate()`), so a fresh volume gets the full schema.

---

## Functional Requirements

### Authentication & Authorization

- **Requirement**: Require OIDC login for all authenticated routes and API endpoints
- **Details**:
  - Every user that can authenticate via the configured OIDC provider can CRUD every release
  - No role-based access control - all authenticated users have full access
  - OIDC provider: SURFconext (https://connect.test.surfconext.nl/)
  - Use SURFconext claims as per their documentation
  - Required OIDC scopes: `openid profile email`
  - Explicitly request claims: `name`, `nickname`, `preferred_username`, `email`
  - Store user information in the server-side session: `sub`, `nickname`, `preferred_username`, `name`, `email`
  - Display name priority: `preferred_username` > `nickname` > `name` > `sub`

- **BFF login flow**:
  1. SPA sends the browser to `GET /api/auth/login` (full page navigation, not fetch)
  2. API creates `state`, `nonce` and PKCE `code_verifier`, stores them in the session and redirects to SURFconext
  3. SURFconext redirects to `GET /api/auth/callback`
  4. API exchanges the code (authorization_code grant, with client secret and PKCE), validates the ID token, upserts the user in the `users` table, stores the user in the session and redirects to `/`
  5. SPA calls `GET /api/auth/me` on startup to know whether the user is logged in and to get the display name
  6. `POST /api/auth/logout` destroys the session (and optionally redirects to the provider's end-session endpoint)

- **Frontend behaviour**:
  - Unauthenticated users see the public view; authenticated routes redirect to the public view with a "Log in" button
  - Any API response with HTTP 401 sends the SPA back to the logged-out state

### Application Configuration

- **Requirement**: Configuration via an external YAML config file read by the API
- **Details**:
  - Applications that are managed
  - Available environments with:
    - Key (e.g. `prodblauw`)
    - Label (display name)
    - Production flag (boolean)
    - Status rank (integer, used for status priority)
    - Color (HTML color code for UI display)
  - For each application:
    - GitHub releases URL
    - GitHub token (optional, for private repos)
  - OIDC client information:
    - Issuer URL
    - Client ID
    - Client secret
    - Redirect URI
  - Database settings: path to the SQLite file and backup directory
  - Session secret
  - Fallback color for environments without a specified color: `#9ca3af`
- **Secrets**: client secret, session secret and GitHub tokens can be overridden by environment variables (e.g. `OIDC_CLIENT_SECRET`, `SESSION_SECRET`, `GITHUB_TOKEN_<APP>`), so they don't have to live in the YAML file
- **Validation**: the config is validated with Zod at startup; the API refuses to start with a clear error on invalid config
- **Exposure to the SPA**: `GET /api/config` returns only the non-secret parts (applications, environments with label/color/production flag/rank). Secrets never leave the API.

### Release Management

#### Creating Releases

- **Requirement**: Form to add a new release
- **Fields**:
  - Application (dropdown from configured applications)
  - Release type (application release / infrastructure release; selects the deployment steps template)
  - Release number (integer, required)
  - Version (text, required)
  - Previous version on prod (text, optional)
  - Description / Toelichting (text, optional)
  - Tag OpenConext-deploy (text, optional, defaults to release number)
  - Tag surfconext-deployment-environments (text, optional, defaults to release number)
  - Responsible person (dropdown from all users that have ever logged in, defaults to creator)
  - Changes / release notes (textarea, optional, auto-populated from GitHub release)

- **GitHub Integration** (all GitHub calls go through the API, so tokens stay server-side):
  - `GET /api/github/:application/releases` returns available releases from the configured GitHub releases URL, with releases already in the calendar filtered out
  - After selecting an application, the SPA populates the version field with these releases
  - After selecting a version, `GET /api/github/:application/releases/:tag` returns the release notes, which populate the changes textarea
  - Responses are cached in memory for a short time (e.g. 5 minutes) to stay within GitHub rate limits
  - Demo URLs: https://github.com/OpenConext/OpenConext-myconext/releases, https://github.com/OpenConext/openconext-invite/releases

#### Planned Dates per Environment

- **Requirement**: Configurable checklist of environments with planned dates
- **Details**:
  - Each environment row has:
    - Checkbox: "Installed on this environment"
    - Planned date (date picker, optional)
    - Delete button to remove the environment from the list
  - Default list for new releases: `test2`, `test`, `accrood`, `accblauw`, `4eset`, `prodblauw`, `prodrood`, `loadbalancer 50/50`
  - Environments are draggable to change order (e.g. with `@dnd-kit`), and reorderable with the keyboard
  - Auto-save (via `PATCH` calls with optimistic UI updates) when:
    - Checkbox is (un)checked
    - Date is changed
    - Order is changed
  - Release is marked as "behind" if an environment's checkbox is not checked after its planned date has passed
  - Release is marked as "Complete" only if both `prodblauw` and `prodrood` are checked
  - Show highest status in the overview page
  - Progress calculation: (number of checked environments) / (total environments in the list)

#### Deployment Steps

- **Requirement**: Deployment steps from a markdown template with editing capability
- **Details**:
  - Default deployment steps are loaded by the API from markdown files on disk:
    - `config/app-deployment-steps.md` (application releases, default)
    - `config/infra-deployment-steps.md` (infrastructure releases)
  - When a release is created, the matching template is copied into the release, so later template changes don't alter existing releases
  - Steps are rendered from markdown in the SPA (e.g. `react-markdown` + `remark-gfm`), without rendering raw HTML
  - Steps can be edited as markdown (edit/preview toggle)
  - Every code block gets a copy icon that copies its content to the clipboard
  - Maintain the standard workflow steps from the Confluence template "Deployment (The new way!)"

#### Rollback Information

- **Requirement**: Rollback information field
- **Details**:
  - Textarea for rollback information
  - Similar to the rollback section in the Confluence template

### Views

The SPA uses client-side routing (React Router):

| Route | View | Auth |
|---|---|---|
| `/` | Public view (logged out) or Authenticated overview (logged in) | Optional |
| `/releases/new` | Create release form | Required |
| `/releases/:id` | Release detail view | Required |

The API serves `index.html` for all non-`/api` paths so deep links work.

#### Public View (Unauthenticated)

- **Requirement**: Compact list of past and future releases
- **Details**:
  - No authentication required; data comes from `GET /api/public/releases`, which returns only the public fields
  - Show only releases with a planned production date (prodblauw)
  - Display:
    - Application name
    - Planned production date (prodblauw)
    - GitHub-based changes
  - Login button in top right corner

#### Authenticated Overview

- **Requirement**: Full release overview with status and alerts
- **Details**:
  - List all releases
  - Display for each release:
    - Release number (left-aligned)
    - Application name and version
    - Description
    - Planned production date (prodrood)
    - Current status (from highest checked environment), shown as a badge in the environment color
    - Progress bar with percentage
    - Responsible person (display name)
  - Highlighting:
    - Releases behind planned date (using CSS class or color)
    - Overlapping releases (production planned on the same date) - only check prod dates
    - Warning labels after or under the release name
  - Filter options:
    - Filter by responsible person (including "mine")
    - Filter by application
  - Sort by release date or status
  - Filters and sort are kept in the URL query string, so a filtered view can be bookmarked and shared

#### Release Detail View

- **Requirement**: Detailed view of a single release
- **Details**:
  - All fields from the release can be viewed and edited
  - Section order:
    1. Release details
    2. Planned dates (environment checklist)
    3. Context
    4. Deployment (standard workflow)
    5. Rollback information
  - Planned dates display:
    - Checkbox on the left
    - Environment label (with color if configured)
    - Planned date
    - Delete button on the right
    - Each row shows the date only once
  - Compact display of the environment checklist
  - Delete release button (with confirmation)

### Data Persistence

- **Requirement**: All releases and status stored in the SQLite database
- **Details**:
  - Store:
    - Release metadata (application, version, description, etc.)
    - Environment status for each release (installed, planned date, order)
    - User information (from OIDC, for display names)
    - Responsible person for each release
    - Server-side sessions
  - Auto-save for inline edits (checkboxes, dates, reordering)
  - Manual save for the other fields
  - Concurrent edits: every release has an `updated_at`; manual saves send the `updated_at` they started from and the API returns HTTP 409 if the release changed in the meantime, so the user can reload instead of silently overwriting someone else's changes

---

## API

JSON REST API under `/api`. All endpoints except `/api/auth/*`, `/api/public/*` and `/api/health` require a valid session.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness check (also checks the DB file is readable) |
| GET | `/api/auth/login` | Start OIDC login |
| GET | `/api/auth/callback` | OIDC callback |
| GET | `/api/auth/me` | Current user or 401 |
| POST | `/api/auth/logout` | End session |
| GET | `/api/config` | Non-secret configuration (applications, environments) |
| GET | `/api/public/releases` | Releases for the public view |
| GET | `/api/users` | Users who have ever logged in (for the responsible dropdown) |
| GET | `/api/releases` | All releases with computed status, progress, behind and overlap flags; supports `responsible`, `application`, `sort` query params |
| POST | `/api/releases` | Create release (creates default environment rows and copies the deployment steps template) |
| GET | `/api/releases/:id` | Release with its environments |
| PUT | `/api/releases/:id` | Update release fields (manual save, with `updated_at` check) |
| DELETE | `/api/releases/:id` | Delete release |
| POST | `/api/releases/:id/environments` | Add environment row |
| PATCH | `/api/releases/:id/environments/:envId` | Update `installed` and/or `planned_date` (auto-save) |
| DELETE | `/api/releases/:id/environments/:envId` | Remove environment row |
| PUT | `/api/releases/:id/environments/order` | Save new order (array of environment row ids) |
| GET | `/api/templates/deployment-steps?type=app\|infra` | Default deployment steps markdown |
| GET | `/api/github/:application/releases` | Available GitHub releases (filtered) |
| GET | `/api/github/:application/releases/:tag` | Release notes for one GitHub release |

Request and response bodies are defined as Zod schemas in a shared module and used on both sides.

---

## Technical Requirements

### Technology Stack

- **Language**: TypeScript (strict mode) for frontend and backend
- **Runtime**: Node.js, current LTS
- **Frontend**: React, Vite, React Router, TanStack Query (server state, caching, optimistic updates), `@dnd-kit` (drag and drop), `react-markdown` + `remark-gfm`
- **Backend**: Fastify with `@fastify/cookie`, `@fastify/session`, `@fastify/csrf-protection`, `@fastify/rate-limit`, `@fastify/helmet`, `@fastify/static`
- **OIDC**: `openid-client` (handles discovery, JWKS retrieval and ID token validation)
- **Database**: SQLite via `better-sqlite3`, Drizzle ORM + `drizzle-kit`
- **Validation**: Zod
- **Package manager**: npm (or pnpm) workspaces
- **Container**: Docker

### Project Structure

```
release-manager/
├── apps/
│   ├── web/                 # React + Vite SPA (existing setup)
│   │   └── src/
│   │       ├── routes/      # Pages: public, overview, release detail, new release
│   │       ├── components/  # UI components (EnvironmentChecklist, ProgressBar, ...)
│   │       ├── api/         # Typed fetch client + TanStack Query hooks
│   │       └── theme/       # Light/dark mode
│   └── api/                 # Fastify API
│       └── src/
│           ├── routes/      # HTTP handlers only
│           ├── services/    # Business logic (release status, GitHub, auth)
│           ├── db/          # Drizzle schema, migrations, seed
│           └── config/      # YAML loading + Zod validation
├── packages/
│   └── shared/              # Zod schemas, shared types, release status logic
├── config/
│   ├── config.example.yaml
│   ├── app-deployment-steps.md
│   └── infra-deployment-steps.md
├── Dockerfile
└── docker-compose.yml
```

- The release status logic (status, progress, behind, complete, overlap) lives in `packages/shared` as pure functions, so it is unit-testable and can be used by both API and SPA.
- In development, Vite proxies `/api` to the API (`server.proxy` in `vite.config.ts`), so cookies work on one origin.
- In production, the API serves the built SPA from `apps/web/dist` as static files: one container, one origin.

### Frontend

- Modern, simple layout
- Light/dark mode support following OS settings
- Light/dark/auto mode switcher with icon in top right (choice stored in `localStorage`)
- Color scheme for environments, using the configured colors with the fallback color
- Responsive design
- Styling with CSS modules and CSS custom properties (no runtime CSS-in-JS, so no inline styles are needed for CSP)
- Loading indicators for async operations; clear, actionable error messages (toasts for failed auto-saves, with retry)
- Optimistic updates for auto-save, rolled back on error

### Backend

- Thin route handlers; business logic in services; DB access only through Drizzle
- Configuration from external file (path via `CONFIG_PATH` env var)
- HTTP client for external API calls: built-in `fetch`, with timeouts
- CSRF protection for all state-changing requests (double-submit token via `@fastify/csrf-protection`, plus `SameSite=Lax` cookies)
- Rate limiting for login attempts (`/api/auth/*`) and for the GitHub proxy endpoints
- Sessions stored server-side in the SQLite `sessions` table; cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, with a sliding expiry (e.g. 8 hours)
- Structured JSON logging (Fastify's built-in logger, pino)

### Security

- **OIDC Authentication** (performed by the API):
  - ID token signature verification using JWKS from the OIDC provider
  - Validate all required JWT claims (`sub`, `iss`, `exp`, `aud`, `nonce`)
  - Proper algorithm verification (RS256 only)
  - Authorization code flow with PKCE and client secret
  - `state` validated on callback
  - HTTPS required for callback URLs (except `localhost` in development)
  - Session id regenerated after login

- **Content Security**:
  - CSP headers via `@fastify/helmet`: `default-src 'self'`; `script-src 'self'`; `style-src 'self'`; `connect-src 'self'`; `img-src 'self' data:`
  - `form-action` includes the OIDC host
  - No inline scripts or styles in the production build (Vite emits external files)
  - Markdown is rendered without raw HTML

- **Data Validation**:
  - Every API input validated with Zod (body, params, query)
  - React escapes output by default; `dangerouslySetInnerHTML` is not used
  - Drizzle uses parameterized queries; no SQL built by string concatenation

### Deployment

- **Docker**:
  - Multi-stage `Dockerfile`: build stage installs dependencies, builds the SPA and compiles the API; runtime stage is a slim Node image with production dependencies only, running as a non-root user
  - The SQLite file lives on a volume mounted at `/data`
  - `docker-compose.yml` for local development

- **GitHub Actions**:
  - CI workflow for commits to main and PRs
  - Type check (`tsc --noEmit`) for all workspaces
  - ESLint (with `typescript-eslint` strict rules) and Prettier check
  - Vitest unit and integration tests
  - Production build of SPA and API
  - Docker image build
  - Run on the Node.js version used in the Docker image only

- **Local Development**:
  - `docker compose up` should:
    - Start the application (API + built SPA)
    - Create the SQLite database on the volume and apply migrations
    - Populate it with example data based on the Confluence examples when the database is empty
  - `npm run dev` should run the Vite dev server and the API (watch mode) side by side, using a local SQLite file
  - Example data should include releases with the local developer account as responsible
  - For local login without SURFconext, an optional dev-only mock login (`AUTH_MODE=dev`) that is refused when `NODE_ENV=production`

### Development Standards

- **Code Quality**:
  - TypeScript `strict: true`, plus `noUncheckedIndexedAccess`
  - No `any` (ESLint `@typescript-eslint/no-explicit-any` as error)
  - ESLint + Prettier, enforced in CI
  - No deprecated APIs

- **Testing** (Vitest):
  - Release status logic (status, progress, behind, complete, overlap)
  - Database: migrations apply cleanly to an empty SQLite file; repositories tested against an in-memory SQLite database
  - ID token validation (valid token, wrong `aud`, wrong `iss`, expired, bad `nonce`, wrong algorithm)
  - Configuration loading and validation
  - API routes via Fastify's `inject()` (auth required, CSRF, validation errors)
  - React components for the environment checklist and overview (React Testing Library)
  - All tests run in CI

- **Code Structure**:
  - Clear separation of concerns
  - Single responsibility principle
  - No business logic in React components or route handlers
  - Configuration separate from code
  - Environment-specific configuration support

---

## Data Model

### Database Schema (SQLite, defined in Drizzle)

Calculated values (`progress`, `behind`, status, overlap) are **not stored**: they depend on today's date and on the environment rows, so they are computed when releases are read. This avoids stale data.

#### `releases`

| Column | SQLite type | Notes |
|---|---|---|
| `id` | INTEGER PRIMARY KEY | autoincrement |
| `application` | TEXT NOT NULL | key from config applications |
| `release_type` | TEXT NOT NULL | `app` or `infra`, default `app` |
| `release_nr` | INTEGER NOT NULL | |
| `version` | TEXT NOT NULL | |
| `previous_version` | TEXT | |
| `description` | TEXT | |
| `deploy_tag` | TEXT | defaults to `release_nr` |
| `environments_tag` | TEXT | defaults to `release_nr` |
| `changes` | TEXT | from GitHub |
| `deployment_steps` | TEXT | markdown, copied from template |
| `rollback_info` | TEXT | |
| `responsible` | TEXT | FK → `users.sub` |
| `done` | INTEGER NOT NULL DEFAULT 0 | boolean |
| `created_at` | TEXT NOT NULL | ISO timestamp |
| `updated_at` | TEXT NOT NULL | ISO timestamp, used for conflict detection |

Unique index on (`application`, `version`).

#### `release_environments`

| Column | SQLite type | Notes |
|---|---|---|
| `id` | INTEGER PRIMARY KEY | |
| `release_id` | INTEGER NOT NULL | FK → `releases.id`, `ON DELETE CASCADE` |
| `environment` | TEXT NOT NULL | key from config environments |
| `planned_date` | TEXT | `YYYY-MM-DD` |
| `installed` | INTEGER NOT NULL DEFAULT 0 | boolean |
| `sort_order` | INTEGER NOT NULL | renamed from `order`, which is a reserved SQL word |

Unique index on (`release_id`, `environment`); index on (`environment`, `planned_date`) for overlap detection.

#### `users`

| Column | SQLite type | Notes |
|---|---|---|
| `sub` | TEXT PRIMARY KEY | from OIDC |
| `preferred_username` | TEXT | added: first in display name priority |
| `nickname` | TEXT | |
| `name` | TEXT | |
| `email` | TEXT | |
| `last_login` | TEXT | ISO timestamp |

#### `sessions`

| Column | SQLite type | Notes |
|---|---|---|
| `id` | TEXT PRIMARY KEY | session id |
| `data` | TEXT NOT NULL | JSON |
| `expires_at` | TEXT NOT NULL | expired rows cleaned up periodically |

### Changes compared to the PHP/MariaDB specification

- `progress` and `behind` are computed on read instead of stored
- `order` renamed to `sort_order`
- Added `release_type`, `deployment_steps`, `rollback_info` to `releases` (were required by the UI but missing from the schema)
- Added `preferred_username` to `users` (needed for the display name priority)
- Added `sessions` table for server-side sessions

---

## User Experience

### Workflow

1. **Login**:
   - User clicks "Log in" button
   - Redirected to OIDC provider (SURFconext)
   - After authentication, redirected back to the application
   - User sees authenticated overview

2. **Create Release**:
   - User clicks "New Release" button
   - Selects application
   - GitHub releases are fetched and displayed
   - User selects version
   - Changes are auto-populated from GitHub
   - User fills in other fields
   - User saves release

3. **View Overview**:
   - User sees list of all releases
   - Status is highlighted with colors
   - Behind/overlap warnings are visible
   - Progress bars show completion

4. **Edit Release**:
   - User clicks on release
   - All fields are editable
   - Environment checklist can be modified
   - Changes auto-save for checkboxes, dates and reordering
   - Manual save for other fields; navigating away with unsaved changes asks for confirmation

5. **Filter**:
   - User can filter by responsible person
   - User can filter by application
   - "Mine" filter shows releases where user is responsible

### UI/UX Requirements

- **Layout**:
  - Clean, minimal design
  - Consistent spacing and typography
  - Mobile-friendly
  - Accessible (keyboard navigation including drag-and-drop alternatives, ARIA labels, visible focus)

- **Colors**:
  - Environment-specific colors for status badges
  - Fallback color for environments without configured color
  - Light/dark mode support

- **Interactions**:
  - Auto-save for inline edits (checkboxes, dates, reordering)
  - Confirmation for destructive actions
  - Error messages clear and actionable
  - Loading indicators for async operations

---

## Example Data

When running locally, the seed script (`npm run db:seed`, also run automatically on an empty database in Docker) fills the database with example data based on the Confluence release calendar:

- Multiple applications (e.g. OpenConext-myconext, openconext-invite)
- Multiple releases in different states (not started, in progress, complete)
- Different responsible persons (including the local developer account)
- Overlapping production dates to test the highlighting
- Releases behind schedule to test the warning

Seed dates are relative to today, so "behind" and "upcoming" examples stay meaningful.

---

## Special Considerations

1. **Standard Workflow**:
   - The deployment steps follow a standard workflow
   - Steps should be copyable (with copy icons)
   - Maintained in markdown format for easy editing

2. **Release Number**:
   - Tags default to the release number
   - Can be edited
   - GitHub tags are typically just the number

3. **Production Definition**:
   - Production is complete only if both prodrood and prodblauw are checked
   - Use the environment configuration (production flag) to determine which are production

4. **Overlap Detection**:
   - Only check prod dates for overlap (prodblauw and prodrood)
   - Compare planned dates only

5. **Status Priority**:
   - Highest status shown in overview
   - Order: prodrood > prodblauw > accrood > accblauw > 4eset > test > test2
   - Driven by the `rank` field in the environment configuration

---

## Acceptance Criteria

1. ✅ User can log in via OIDC (SURFconext); no tokens are accessible from browser JavaScript
2. ✅ User sees display name (not sub) after login
3. ✅ User can create a new release
4. ✅ GitHub releases are auto-populated
5. ✅ Changes are auto-populated from GitHub
6. ✅ User can edit all release fields
7. ✅ Environment checklist works (check/uncheck, dates, reorder)
8. ✅ Auto-save works for checkboxes, dates, and reordering
9. ✅ Overview shows all releases with correct status
10. ✅ Behind schedule warnings are shown
11. ✅ Overlap warnings are shown
12. ✅ Filter by responsible person works
13. ✅ Filter by application works
14. ✅ Public view shows releases with production dates
15. ✅ Light/dark mode works
16. ✅ Environment colors are shown in overview
17. ✅ Deployment steps are rendered from markdown
18. ✅ Deployment steps can be edited as markdown
19. ✅ Deep links (e.g. `/releases/12`) work after a page reload
20. ✅ Data survives a container restart (SQLite file on a volume) and a backup can be restored
