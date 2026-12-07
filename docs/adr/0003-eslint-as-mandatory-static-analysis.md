# ADR-0003: ESLint as mandatory static analysis

- **Status:** Accepted (documenting an existing decision)
- **Date:** 2026-12-07

## Context

The project requires a consistent, automated quality gate for all source changes,
including changes made by an AI assistant.

## Decision

Use ESLint 10 with a flat config (`eslint.config.mjs`) combining:

- `@eslint/js` recommended
- `typescript-eslint` recommended (**not** type-aware)
- `eslint-plugin-react` recommended + JSX runtime
- `eslint-plugin-react-hooks` recommended
- `eslint-plugin-jsx-a11y` recommended
- project rules: `eqeqeq`, `curly`, `no-debugger`, `no-console` (warn; `warn`/`error` allowed),
  `@typescript-eslint/no-unused-vars` with `_` prefix opt-out

`npm run lint` must pass with no errors before a change is complete. Changes to
`eslint.config.mjs` require developer approval.

## Consequences

- Linting is fast and does not depend on the TypeScript program.
- Type-aware rules (for example floating promises) are not checked.

## Open question

Whether to adopt type-aware linting (`recommendedTypeChecked`) once data access
with promises is introduced.
