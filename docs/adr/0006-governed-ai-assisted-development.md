# ADR-0006: Governed AI-assisted development

- **Status:** Accepted (documents an existing decision; revised 2026-12-07)
- **Date:** 2026-12-07

## Context

Claude Code is used as a development assistant. Its actions must be bounded, and
its output must meet the same quality gates as human changes.

## Decision

- Behaviour is defined in [`.claude/CLAUDE.MD`](../../.claude/CLAUDE.MD),
  [`.claude/rules/`](../../.claude/rules/), [`.claude/docs/`](../../.claude/docs/) and
  `.claude/skills/` (implement-feature, integrate-library, review-changes).
- Permissions in `.claude/settings.json`:
  - **allow:** `npm run lint/typecheck/test/build/verify`, `git status`, `git diff`, `git log *`
  - **ask:** `npm install/uninstall/update`, `npx`, `git commit/push/checkout/switch/merge/rebase`
  - **deny:** Read of `.env`, `.env.*`, `secrets/**`, `*.pem`, `*.key`; `git push --force`,
    `git reset --hard`, `npm publish`
  - Bypass-permissions mode is disabled.
- **The Bash sandbox is disabled** (`enabled: false`, `failIfUnavailable: false`).
  This is an intentional, lasting decision. The dev container
  ([ADR-0008](0008-dev-container-as-reference-environment.md)) is the isolation boundary.
- A Stop hook runs `npm run verify` (typecheck, lint, test, build).

## Consequences

- Shell commands are not restricted at OS level inside the container.
- The Read deny rules do not apply to Bash. A command such as `cat .env` is not blocked
  by configuration; only the instruction in [`security.md`](../../.claude/rules/security.md)
  prevents it.
- The Stop hook passes since Vitest was installed ([ADR-0004](0004-vitest-as-test-runner.md)).
- `.claude/CLAUDE.MD` and `.claude/skills/integrate-library/SKILL.MD` use an upper-case
  extension. They are found today because the workspace is a case-insensitive Windows mount.
  On a case-sensitive file system they may not load (assumption, not tested).
- `.claude/hooks/` exists but is empty and not tracked by git.
