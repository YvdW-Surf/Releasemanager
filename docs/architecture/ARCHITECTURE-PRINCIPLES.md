# Architecture Principles

> Status: revised 2026-12-09.
>
> **Source of truth:** the general principles are defined in [`.claude/CLAUDE.MD`](../../.claude/CLAUDE.MD)
> and [`.claude/rules/`](../../.claude/rules/). This document does not repeat them. It records
> the principles specific to ReleaseCalendar, which tooling enforces them, and known deviations.

## Rule files

| File | Covers |
|---|---|
| [`.claude/CLAUDE.MD`](../../.claude/CLAUDE.MD) | Core principles, working agreement, quality requirements, git rules, execution budget |
| [`architecture.md`](../../.claude/rules/architecture.md) | Separation of concerns, React structure, changes that need approval |
| [`typescript.md`](../../.claude/rules/typescript.md) | Strict typing, `unknown` over `any`, runtime validation of external data |
| [`security.md`](../../.claude/rules/security.md) | Secrets, input/output, authentication, dependencies |
| [`github-integrations.md`](../../.claude/rules/github-integrations.md) | Repository vetting, API integration, rate limits |
| [`testing.md`](../../.claude/rules/testing.md) | Required checks, ESLint requirements, coverage, reporting |
| [`.claude/docs/DEPENDENCIES.MD`](../../.claude/docs/DEPENDENCIES.MD) | Dependency evaluation and approval |

## Principles specific to ReleaseCalendar (decided)

| Principle | ADR |
|---|---|
| Secrets and tokens stay in the API; the browser holds only an `HttpOnly` session cookie | [0009](../adr/0009-backend-for-frontend-with-fastify.md), [0014](../adr/0014-oidc-authentication-with-server-side-sessions.md) |
| One definition per payload: shared Zod schemas, used on both sides | [0011](../adr/0011-shared-zod-schemas-and-domain-logic.md) |
| Release status rules are pure functions in `packages/shared` | [0011](../adr/0011-shared-zod-schemas-and-domain-logic.md) |
| Calculated values are computed on read, never stored | [0010](../adr/0010-sqlite-with-drizzle-orm.md) |
| No business logic in React components or route handlers | [APPLICATION-STRUCTURE.md](APPLICATION-STRUCTURE.md) |
| Server state lives in TanStack Query, not copied into component state | [0013](../adr/0013-react-router-and-tanstack-query.md) |
| Configuration outside the code (YAML + environment variables), validated at startup | [0016](../adr/0016-single-container-deployment-and-ci.md) |
| One API instance owns the database | [0010](../adr/0010-sqlite-with-drizzle-orm.md) |

## Enforcement status (verified)

| Principle | Mechanism | Status |
|---|---|---|
| Strict typing (`strict`, unused locals/parameters, switch fallthrough) | `apps/web/tsconfig.app.json`, `apps/web/tsconfig.node.json` | Enforced by `npm run typecheck` and `npm run build` (both `tsc -b`) |
| Only erasable TypeScript syntax (no `enum`, `namespace`, parameter properties) | `erasableSyntaxOnly` | As above |
| Type-only imports use `import type` | `verbatimModuleSyntax` | As above |
| React, hooks and accessibility rules | `eslint-plugin-react`, `-react-hooks`, `-jsx-a11y` (recommended) | Enforced by `npm run lint` |
| `eqeqeq`, `curly`, `no-debugger`, `no-console` (warn; `warn`/`error` allowed), no unused vars (`_` prefix opt-out) | `eslint.config.mjs` | Enforced by `npm run lint` |
| typescript-eslint `strictTypeChecked`: no `any`, no non-null assertions, no floating promises, no deprecated APIs | `eslint.config.mjs` | Enforced by `npm run lint` (see [ADR-0003](../adr/0003-eslint-as-mandatory-static-analysis.md)) |
| Unchecked index access | `noUncheckedIndexedAccess` | Enforced by `npm run typecheck` and `npm run build` |
| Consistent formatting (Prettier defaults; Markdown and `.claude/` excluded) | `prettier`, `.prettierignore` | Enforced by `npm run format:check` |
| Tests pass | `npm run test` (Vitest, React Testing Library, jsdom) | Enforced (see [ADR-0004](../adr/0004-vitest-as-test-runner.md)) |
| All checks before completion | `npm run verify`, Claude Code Stop hook | Enforced: typecheck, lint, format check, test, build |

The principles specific to ReleaseCalendar (table above) are convention only; no tooling checks them.

## Known deviations (verified)

None known. (The non-null assertion in `apps/web/src/main.tsx` was replaced by an explicit
check in Phase 1c.)
