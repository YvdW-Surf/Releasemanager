# Open Questions and Clarifications

> Status: revised 2026-12-09. Questions from reviewing the
> [ReleaseCalendar requirements specification](../requirements/RELEASECALENDAR-SPEC.md) against
> the repository. ADRs and documents refer to them by ID.
> **Where an answer here differs from the specification, the answer wins.**
>
> Status values: **Decided** (developer answer) · **Interpretation** (developer answer as
> understood by the assistant; confirm in the named phase) · **Deferred** (decided later,
> in the named phase) · **Open**.

## Domain rules (Phase 2)

| ID | Question | Answer | Status |
|---|---|---|---|
| Q1 | Which date is "the" production date? | prodblauw and prodrood are the two production environments (staggered releases). The production date is the **later** of the planned dates of the production environments. If not every production environment has a planned date, the release has **no** production date (not in the public view). | Decided |
| Q2 | Hard-coded prodblauw/prodrood, or the `production` flag in config? | Use the `production` flag; no environment keys are hard-coded. | Decided |
| Q3 | Is `done` set manually or the same as "Complete"? | The same as "Complete", so it is **computed, not stored**: the `done` column is dropped. | Decided |
| Q4 | Rank of `loadbalancer 50/50`? | It is not a status, so it has no rank. Environments without a rank never determine the status. They still count in progress (checked / total, as in the specification). | Decided |
| Q5 | Default environment list: hard-coded or configured? | In the YAML config. All keys must exist in the configured environments (checked at startup). | Decided |
| Q6 | Progress when a release has no environments? | Show **"n/a"** instead of a progress bar. | Decided |
| Q7 | "Behind": time zone, and is today already behind? | Europe/Amsterdam. Behind only when the planned date is **before** today. | Decided |
| Q8 | Which releases trigger an overlap warning? | **Any two releases**, of any application, with a production-environment planned date on the same day. | Decided |
| Q9 | How do release number, version and tags relate to GitHub? | **Revised in Phase 6:** the **GitHub tag fills the version** (as in the specification's create flow); the **release number is an integer typed by the user**. Both are unique per application (Q26). A GitHub release counts as already planned when a release of that application has the tag as version. Reason: the demo repositories tag with versions such as `8.5.6` and `1.2.6` (verified against the GitHub API, 2026-12-09), which cannot be an integer release number. The first decision (release number from the tag) is replaced. | Decided |
| Q10 | Do auto-saves update `releases.updated_at`? | No. | Decided |
| Q26 | Q9 follow-up: the specification has a unique index on (`application`, `version`). Replace it with (`application`, `release_nr`), or keep both? | **Both**: unique (`application`, `release_nr`) and unique (`application`, `version`). | Decided |
| Q28 | A user can delete an environment row from one release. Which production environments count for "complete" and the production date? | Only the production rows in the release's **own list**. A release without production rows is never complete and has no production date. | Decided |
| Q27 | Q9 follow-up: what happens with a GitHub tag that is not a plain number (for example `v1.2.0`)? Skip it, strip a prefix, or let the user type the number? | Resolved by the revised Q9: tags are versions, so any tag is used as is. Tags outside `[A-Za-z0-9._+-]` (max 100) are skipped. **Pre-releases are offered too, flagged** (`prerelease: true`); drafts never. | Decided |
| Q29 | The Confluence app release template differs from the environment config: 4e set counts as production there, ACC blue goes before red, and there are three load balancer steps. Follow the template? | **Yes.** `4eset` is a production environment (it counts for complete, the production date and overlaps); default order `test2`, `test`, `accblauw`, `accrood`, `4eset`, `loadbalancer 100% rood`, `prodblauw`, `loadbalancer 100% blauw`, `prodrood`, `loadbalancer 50/50`. The new load balancer rows have no rank (Q4). Status ranks unchanged. This overrides the default list in the specification. | Decided |

## Integrations and configuration

| ID | Question | Answer | Status |
|---|---|---|---|
| Q11 | GitHub web URLs or `owner/repo` in config? | `owner/repo`. | Decided |
| Q12 | Naming rule for `GITHUB_TOKEN_<APP>`? | Application key in upper case, with every non-alphanumeric character replaced by `_` (`OpenConext-myconext` → `GITHUB_TOKEN_OPENCONEXT_MYCONEXT`). | Decided |
| Q13 | SURFconext: client registered, claims released, `localhost` redirects allowed? | Yes to all (stated by the developer). | Decided |
| Q14 | Is anything from the "PHP/MariaDB specification" still needed? | No. | Decided |
| Q19 | SQLite driver: `better-sqlite3` or `node:sqlite`? | `better-sqlite3` 13 (prebuilt binaries for Linux, macOS and Windows in the package). Stable Drizzle has no `node:sqlite` driver. **Correction (Phase 8):** the package has no lifecycle scripts, but it ships a `binding.gyp`, so a fresh `npm ci` tries an implicit `node-gyp` build (fails without Python and a compiler). The Dockerfile uses `npm ci --ignore-scripts`; the prebuilt binary then loads (verified with a production-only install, 2026-12-10). | Decided |
| Q20 | Session store for `@fastify/session`? | **Own store** on the SQLite `sessions` table (`SqliteSessionStore`), no extra dependency (Phase 4). | Decided |
| Q21 | Backup trigger and restore procedure? | Daily backup triggered by **host cron** (`node apps/api/src/cli/backup.ts` via `docker compose exec`), SQLite online backup, **newest 14 kept**. Restore: **documented manual steps** in [OPERATIONS.md](../OPERATIONS.md), no restore script (developer decision, 2026-12-10). | Decided |

## Security

| ID | Question | Answer | Status |
|---|---|---|---|
| Q15 | When is the dev mock login allowed? | Only when `NODE_ENV=development` **and** `AUTH_MODE=dev`. | Decided |
| Q16 | Public endpoint exposure and rate limiting | Public exposure is intended; the endpoint is rate-limited. | Decided |
| Q17 | Environment colours from config | Validated as hex colours in the config schema. | Decided |
| Q18 | Hosting: TLS, reverse proxy, `Secure` cookies in development | Production runs behind a TLS-terminating reverse proxy. `server.trustProxy` is **configurable and off by default** (`true`, or the proxy's addresses/CIDRs). `Secure` cookies everywhere except `NODE_ENV=development`, so plain-HTTP `localhost` works (Phase 4). | Decided |

## Project

| ID | Question | Answer | Status |
|---|---|---|---|
| Q22 | Product name | **ReleaseCalendar**. Renaming the npm package and the `index.html` title are configuration changes for Phase 1. | Decided |
| Q23 | Confluence content (deployment steps, infra template, rollback section, example releases) | **Mostly received.** App deployment steps from "Template nieuwe app-release" in `config/app-deployment-steps.md`. Example releases from the release overview in `services/seed.ts`, anonymised (made-up people, no internal links). Rollback: the template has only a placeholder, so new releases keep an empty rollback field. The template also changed the environment config (Q29). Infrastructure steps from the infra release template in `config/infra-deployment-steps.md` (production host name and internal dashboard link replaced; its rollback section belongs in the release rollback field). | Decided |
| Q24 | Test file location and export style | Tests next to the code (`*.test.ts(x)`); named exports. | Decided |
| Q25 | Store the specification in the repository? | Yes: [`docs/requirements/RELEASECALENDAR-SPEC.md`](../requirements/RELEASECALENDAR-SPEC.md). | Decided |
