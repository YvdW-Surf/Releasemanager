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
| Purpose | Suggest releases and pre-fill the release number (read from the tag) and release notes when creating a release. The version is typed by the user (Q9) |
| Endpoints (our API) | `GET /api/github/:application/releases` (already-used versions filtered out), `GET /api/github/:application/releases/:tag` |
| Configuration | `owner/repo` per application (Q11) |
| Example repositories | `OpenConext/OpenConext-myconext`, `OpenConext/openconext-invite` |
| Credentials | Optional per-application token for private repositories; overridable with `GITHUB_TOKEN_<APP>`, where `<APP>` is the application key in upper case with every non-alphanumeric character replaced by `_` (Q12) |
| Caching | In memory, about 5 minutes |
| HTTP client | Built-in `fetch`, with timeouts |
| Rate limiting | Our endpoints are rate-limited. GitHub's own limits (lower without a token) must be verified against current GitHub documentation |
| Failure modes | Rate limit exceeded, repository or tag not found, timeout, malformed response, tag that is not a plain number (Q27) |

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
