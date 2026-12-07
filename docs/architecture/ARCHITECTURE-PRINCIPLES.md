# Architecture Principles

> Status: revised 2026-12-07.
>
> **Source of truth:** the principles are defined in [`.claude/CLAUDE.MD`](../../.claude/CLAUDE.MD)
> and [`.claude/rules/`](../../.claude/rules/). This document does not repeat them. It only
> records which of them tooling enforces, and the known deviations.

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

## Enforcement status (verified)

| Principle | Mechanism | Status |
|---|---|---|
| Strict typing (`strict`, unused locals/parameters, switch fallthrough) | `tsconfig.app.json`, `tsconfig.node.json` | Enforced by `npm run typecheck` and `npm run build` (both `tsc -b`) |
| Only erasable TypeScript syntax (no `enum`, `namespace`, parameter properties) | `erasableSyntaxOnly` | As above |
| Type-only imports use `import type` | `verbatimModuleSyntax` | As above |
| React, hooks and accessibility rules | `eslint-plugin-react`, `-react-hooks`, `-jsx-a11y` (recommended) | Enforced by `npm run lint` |
| `eqeqeq`, `curly`, `no-debugger`, `no-console` (warn; `warn`/`error` allowed), no unused vars (`_` prefix opt-out) | `eslint.config.mjs` | Enforced by `npm run lint` |
| Type-aware lint rules (for example floating promises) | — | Not enforced (see [ADR-0003](../adr/0003-eslint-as-mandatory-static-analysis.md)) |
| Tests pass | `npm run test` | **Broken**: Vitest is not installed (see [ADR-0004](../adr/0004-vitest-as-test-runner.md)) |
| All checks before completion | `npm run verify`, Claude Code Stop hook | **Broken**: fails at the test step |

All other principles in the rule files are **convention only**. No tooling checks them.

## Known deviations (verified)

- `src/main.tsx` uses a non-null assertion on `document.getElementById('root')`
  (Vite template default). [`typescript.md`](../../.claude/rules/typescript.md) requires a
  justification; none is recorded.
