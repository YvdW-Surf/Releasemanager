# Integration Architecture

> Status: **stub**, revised 2026-12-07. No integration is implemented.

## Current state (verified)

- The source code contains no external integrations.
- [`.claude/docs/DEPENDENCIES.MD`](../../.claude/docs/DEPENDENCIES.MD): "No repositories have been approved yet."

## Intended integrations (developer-provided)

### 1. Read version information from public GitHub repositories (planned)

- **Goal:** read version numbers (for example, latest releases or tags) of selected
  open-source repositories.
- **Access:** read-only, public repositories.
- **Assumptions, to verify against current GitHub documentation before design:**
  - Public data can be read without credentials.
  - Unauthenticated REST requests have a low per-IP rate limit, so caching and
    rate-limit handling are required.
  - The GraphQL API requires authentication.

### 2. Trigger GitHub Actions on behalf of a user (future, not designed)

- Would require users to authenticate with GitHub.
- Credentials must not be in frontend code or `VITE_` variables
  ([`security.md`](../../.claude/rules/security.md)). This implies a server-side component,
  which does not exist (see [ADR-0001](../adr/0001-client-side-spa-with-react-and-vite.md)).
- Needs its own design and ADR before implementation.

### Not an integration: ticketing system

The planned self-hosted ticketing system connects to GitHub on its own. It has no
integration with this application (see [SYSTEM-OVERVIEW.md](SYSTEM-OVERVIEW.md)).

## Per-integration record

[`github-integrations.md`](../../.claude/rules/github-integrations.md) defines what must be
verified and how integrations must be built. For each integration, record the results here:

| Item | Content |
|---|---|
| Official repository / owner | |
| License | |
| Maintenance activity | |
| API used and documentation link | |
| Rate limits | |
| Authentication requirements | |
| Failure modes handled | |

## Open decisions

- Which repositories, and which version source (releases, tags or package manifests).
- REST or GraphQL API.
- Caching location and lifetime.
- Whether a server-side component will be introduced, and when.
