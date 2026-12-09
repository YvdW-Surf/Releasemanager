# ADR-0003: ESLint (strict, type-aware) and Prettier as mandatory checks

- **Status:** Accepted (revised 2026-12-09, Phase 1c)
- **Date:** 2026-12-07

## Context

The project requires a consistent, automated quality gate for all source changes,
including changes made by an AI assistant. The ReleaseCalendar specification requires
typescript-eslint strict rules, `no-explicit-any` as an error, no deprecated APIs, and a
Prettier check in CI ([ADR-0016](0016-single-container-deployment-and-ci.md)).

## Decision

### ESLint

ESLint 10 with a flat config (`eslint.config.mjs`) combining:

- `@eslint/js` recommended
- `typescript-eslint` **`strictTypeChecked`** (chosen by the developer over `strict`): type-aware
  rules, using `parserOptions.projectService` to find the tsconfig of each file. Includes
  `no-explicit-any`, `no-non-null-assertion`, `no-floating-promises` and `no-deprecated`.
- Type-aware rules are switched off (`disableTypeChecked`) for plain `.js/.mjs/.cjs` files,
  which are in no tsconfig.
- `eslint-plugin-react` recommended + JSX runtime
- `eslint-plugin-react-hooks` recommended
- `eslint-plugin-jsx-a11y` recommended
- project rules: `eqeqeq`, `curly`, `no-debugger`, `no-console` (warn; `warn`/`error` allowed),
  `@typescript-eslint/no-unused-vars` with `_` prefix opt-out

### Prettier

- `prettier` ^3.10.2 (MIT, official repository, no dependencies), **default settings**
  (double quotes, semicolons, 80 columns); there is no Prettier config file.
- `.prettierignore` excludes `package-lock.json`, all Markdown files and `.claude/`.
  Prettier would realign every Markdown table, and the AI-assistant rules change only on purpose.
- `eslint-config-prettier` is **not** used: none of the enabled ESLint configs contain
  formatting rules, so there is nothing to switch off. (The package was also the target of a
  supply-chain attack in July 2025.)
- Scripts: `npm run format` (write) and `npm run format:check` (check).

### Gate

`npm run verify` runs typecheck, lint, format check, tests and build. All must pass before a
change is complete. Changes to `eslint.config.mjs` require developer approval.

## Consequences

- Verified on a copy of the project: the rules reject unchecked index access (with
  `noUncheckedIndexedAccess`, [ADR-0002](0002-strict-typescript-configuration.md)), floating
  promises, `any`, and deprecated APIs.
- Linting is slower, because it builds the TypeScript program.
- New TypeScript files must belong to a tsconfig, or the type-aware rules report an error.
- The non-null assertion in `apps/web/src/main.tsx` was replaced by an explicit check.
- Existing code was reformatted once with Prettier (8 files).

## Peer dependency override (2026-12-09)

`eslint-plugin-react` 7.37.5 and `eslint-plugin-jsx-a11y` 6.10.2 (the latest releases) declare
support for ESLint up to version 9 only. With ESLint 10, every plain `npm install` failed
with a peer-dependency error.

Decision: `package.json` has `overrides` that let only these two plugins use the project's
ESLint version (`"eslint": "$eslint"`). Linting works with ESLint 10. Other peer-dependency
conflicts still surface. **Remove the overrides** when both plugins officially support ESLint 10.
