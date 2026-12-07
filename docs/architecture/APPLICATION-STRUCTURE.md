# Application Structure

> Status: revised 2026-12-07.

## Current state (verified)

```
index.html              Entry HTML; mounts /src/main.tsx into #root (title: "Hello World")
src/
  main.tsx              createRoot + <StrictMode> + <App />
  App.tsx               Single static component (default export, no props)
  index.css             Global stylesheet (element selectors)
vite.config.ts          Vite config (React plugin, dev server settings, see ADR-0007)
tsconfig.json           Solution file: "files": [] plus references to the two configs below
tsconfig.app.json       Type-checks src/ (browser, DOM libs, vite/client types)
tsconfig.node.json      Type-checks vite.config.ts (Node context)
eslint.config.mjs       ESLint flat config (see ADR-0003)
package.json            Scripts: dev, build, preview, lint, lint:fix, typecheck, test, verify
.devcontainer/          Reference development environment (see ADR-0008)
.claude/                AI-assistant charter, rules, skills, docs and permissions (see ADR-0006)
  hooks/                Empty directory, not tracked by git
docs/                   Architecture documentation and ADRs
```

Observations:

- The source is not split into features, components, services, hooks or types yet.
- Styling is global CSS, carried over from the template. No CSS modules or CSS-in-JS.
  This has not been decided on purpose.
- Components are functional; `App` uses a default export.
- There are no test files.

## Known issues (verified, documented only)

| Issue | Detail |
|---|---|
| Upper-case file names | `.claude/CLAUDE.MD` and `.claude/skills/integrate-library/SKILL.MD` use an upper-case extension. They are found today only because the workspace is a case-insensitive Windows (drvfs) mount. On a case-sensitive file system they may not be found by tools that expect `CLAUDE.md` / `SKILL.md` (assumption, not tested). |
| `.vscode/setting.json` | Misnamed (VS Code reads `settings.json`), so it has no effect. It is also git-ignored, so it is not shared. |
| `index.html` title | Still "Hello World" instead of the product name. |

## Layering required by project rules (not implemented)

See [`.claude/rules/architecture.md`](../../.claude/rules/architecture.md): presentation
components without API calls or business logic, dedicated services / API clients for
external integrations, and centralized configuration.

## Open decisions

These should be recorded as ADRs once made:

- Folder strategy: feature-based (`src/features/<feature>/…`) or layer-based
  (`src/components`, `src/services`, …).
- Named or default exports.
- Test file location (`*.test.tsx` next to the code, or a separate `tests/` folder).
- Styling approach (global CSS, CSS modules, other).
- Location of centralized configuration.
