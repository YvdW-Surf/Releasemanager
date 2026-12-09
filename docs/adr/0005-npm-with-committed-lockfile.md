# ADR-0005: npm with committed lockfile

- **Status:** Accepted (documents an existing decision)
- **Date:** 2026-12-07

## Context

Dependency versions must be reproducible and pinned through the package manager
([`.claude/rules/github-integrations.md`](../../.claude/rules/github-integrations.md)).

## Decision

Use npm as the package manager and commit `package-lock.json` (lockfile v3).
`package.json` uses caret ranges (for example `^19.2.0`). The lockfile pins the exact
versions that are installed.

## Consequences

- `package.json` and `package-lock.json` must change together. Change dependencies with
  `npm install` / `npm uninstall`, not by hand.
- Installing, removing or updating packages needs developer approval.
- `npm install` can update the lockfile within the caret ranges. `npm ci` installs exactly
  what the lockfile records. The dev container uses `npm install`
  (see [ADR-0008](0008-dev-container-as-reference-environment.md)).
