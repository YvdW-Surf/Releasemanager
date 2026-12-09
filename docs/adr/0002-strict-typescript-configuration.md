# ADR-0002: Strict TypeScript configuration

- **Status:** Accepted (documents an existing decision)
- **Date:** 2026-12-07

## Context

The project rules require strongly typed, explicit code and forbid suppressing
compiler errors ([`.claude/rules/typescript.md`](../../.claude/rules/typescript.md)).

## Decision

Use TypeScript ~5.9 with a solution-style configuration:

- The root `tsconfig.json` contains `"files": []` and references each workspace
  (`apps/web`). `apps/web/tsconfig.json` in turn references `tsconfig.app.json` (`src/`)
  and `tsconfig.node.json` (`vite.config.ts`). Paths are relative to `apps/web/` since Phase 1b.
- Both referenced configs enable:
  - `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`,
    `noUncheckedIndexedAccess` (since Phase 1c)
  - `erasableSyntaxOnly`: only syntax that can be stripped without transformation
    (no `enum`, `namespace` or constructor parameter properties)
  - `verbatimModuleSyntax`: type-only imports must use `import type`
  - `noUncheckedSideEffectImports`
  - `moduleResolution: bundler`, `noEmit` (Vite does the transpilation)

## Consequences

- Use union types or `as const` objects instead of `enum`.
- Type checking must use build mode (`tsc -b`) to follow the project references.
  `npm run typecheck` and `npm run build` both do this, so type errors fail both.

## Resolved issue (2026-12-07, not yet committed)

`npm run typecheck` used to run `tsc --noEmit` on the solution file. Without `-b`, `tsc` does
not follow references, so it checked **0 files** and always succeeded.

The script is now `tsc -b --verbose`. Verified:

- It checks both `tsconfig.app.json` and `tsconfig.node.json` (since Phase 1b in `apps/web/`).
- It fails on a deliberate type error (exit code 2, `error TS2322`). This was tested on a copy of the project.
- It emits no JavaScript, because both configs set `noEmit`.

Notes:

- No build info is written, so both projects are fully re-checked on every run, including
  twice in `npm run verify` (in `typecheck` and in `build`). This takes about 1 second today.
- `--verbose` prints the build steps on every run. Plain `tsc -b` would do the same check
  with quieter output.

## `noUncheckedIndexedAccess` (Phase 1c, 2026-12-09)

Required by the ReleaseCalendar specification and enabled in both `apps/web` configs.
Index access (`list[0]`, `record[key]`) has type `T | undefined`, so the code must handle the
missing case. Verified on a copy of the project: an unchecked `list[0]` assigned to `string`
fails with `error TS2322`.
