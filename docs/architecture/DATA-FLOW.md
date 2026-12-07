# Data Flow

> Status: **stub**, revised 2026-12-07. To be completed when the first integration is designed.

## Current state (verified)

The application has no data flow: no state, context, stores, data fetching,
routing or use of environment variables (`import.meta.env`).

## Required by project rules (not implemented)

[`.claude/rules/architecture.md`](../../.claude/rules/architecture.md),
[`typescript.md`](../../.claude/rules/typescript.md) and
[`github-integrations.md`](../../.claude/rules/github-integrations.md) together describe
this pipeline for external data:

```
External API ──▶ API client / service ──▶ runtime validation ──▶ mapping to domain model ──▶ UI
                  (isolated, typed)          (untrusted input)      (internal types)
```

## Open decisions

| Decision | Notes |
|---|---|
| State management approach | React built-ins or a library (a new library needs approval) |
| Server-state / data-fetching approach | Plain `fetch` in a service, or a data-fetching library |
| Runtime validation | Hand-written type guards or a schema library |
| Caching strategy | Relevant because of GitHub rate limits (see [INTEGRATION-ARCHITECTURE.md](INTEGRATION-ARCHITECTURE.md)) |
| Routing | Not needed yet; changing routing architecture needs approval |
