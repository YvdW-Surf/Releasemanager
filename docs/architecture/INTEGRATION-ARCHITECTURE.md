# Integration Architecture

> Status: revised 2026-12-09. No integration is implemented yet.

## Current state (verified)

- The source code contains no external integrations.
- [`.claude/docs/DEPENDENCIES.MD`](../../.claude/docs/DEPENDENCIES.MD): "No repositories have been approved yet."

## Target integrations (decided)

All integrations run in the API. The browser talks only to `/api`
([ADR-0009](../adr/0009-backend-for-frontend-with-fastify.md)).

### 1. SURFconext (OIDC identity provider)

| Item | Content |
|---|---|
| Purpose | User login ([ADR-0014](../adr/0014-oidc-authentication-with-server-side-sessions.md)) |
| Environment | Test: `https://connect.test.surfconext.nl/`. Production issuer: configured per deployment |
| Protocol | OIDC authorization code flow with PKCE and client secret; discovery and JWKS via `openid-client` |
| Scopes / claims | `openid profile email`; `name`, `nickname`, `preferred_username`, `email` |
| Credentials | Client ID and secret in config; secret overridable with `OIDC_CLIENT_SECRET` |
| Failure modes | Provider unreachable, invalid `state`, invalid ID token, user cancels login |
| Prerequisites | Developer states: client registered, `preferred_username` and `nickname` released, `localhost` redirect URIs allowed on test (Q13) |

### 2. GitHub Releases (read-only)

| Item | Content |
|---|---|
| Purpose | Suggest releases and pre-fill the **version** (the tag) and release notes when creating a release. The release number is typed by the user (Q9, revised) |
| Endpoints (our API) | `GET /api/github/:application/releases`: the 100 most recent releases (one page), newest first, without drafts and without tags already used as a version of that application; pre-releases flagged. `GET /api/github/:application/releases/:tag`: tag, name, notes (Markdown), URL. Implemented in Phase 6 (`apps/api/src/services/github.ts`, `routes/github.ts`) |
| Configuration | `owner/repo` per application (Q11) |
| Example repositories | `OpenConext/OpenConext-myconext`, `OpenConext/openconext-invite` |
| Credentials | Optional per-application token for private repositories; overridable with `GITHUB_TOKEN_<APP>`, where `<APP>` is the application key in upper case with every non-alphanumeric character replaced by `_` (Q12) |
| Caching | In memory, 5 minutes, per application (list) and per application and tag (notes). Only successful responses are cached. Lost on restart |
| HTTP client | Built-in `fetch`, 10 s timeout, headers `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`, `User-Agent: ReleaseCalendar`; `Authorization: Bearer` only when the application has a token |
| Validation | Responses are untrusted: checked with Zod and mapped to our own models (`packages/shared/src/github-api.ts`). Unusable list items are skipped; an unusable single release is an error |
| Rate limiting | Our endpoints: 30 requests per minute per IP. GitHub (verified 2026-12-09 from response headers): 60 requests per hour per IP without a token; with a token GitHub documents 5,000 per hour. GitHub signals its limit with 429, or 403 with `x-ratelimit-remaining: 0` |
| Failure modes | Unknown application, repository or tag → 404; GitHub rate limit → 503 with `Retry-After`; timeout, network error, other HTTP error or malformed response → 502. Details are logged, never sent to the browser |
| Verified repositories (2026-12-09) | `OpenConext/OpenConext-myconext` and `OpenConext/openconext-invite`: owner the OpenConext organization, license Apache-2.0, not archived, pushed on 2026-12-09. Tags are versions (`8.5.6`, `1.2.6`); many releases are pre-releases (58 of the 100 most recent for myconext) |

For each repository, record the items required by
[`github-integrations.md`](../../.claude/rules/github-integrations.md) (owner, license,
maintenance) when it is added to the configuration.

### 3. Local files

| File | Use |
|---|---|
| YAML configuration (`CONFIG_PATH`) | Applications, environments, OIDC, database, session secret |
| `config/app-deployment-steps.md`, `config/infra-deployment-steps.md` | Deployment step templates, copied into a release when it is created |

### Not an integration

- **Confluence:** only the source of the templates and example data, copied once
  (content still needed: Q23).
- **Ticketing system:** connects to GitHub on its own; no integration with this application.

## Open decisions

Q23 (Confluence content), Q27 (non-numeric tags): see [OPEN-QUESTIONS.md](OPEN-QUESTIONS.md).
