# ADR-0008: Dev container as the reference development environment

- **Status:** Accepted (documents an existing decision)
- **Date:** 2026-12-07

## Context

Development, including AI-assisted development, should happen in a reproducible and
isolated environment. The Bash sandbox of the AI assistant is disabled
([ADR-0006](0006-governed-ai-assisted-development.md)), so the container is the main
isolation boundary.

## Decision

Use the VS Code dev container in `.devcontainer/`:

- Image: `node:26-trixie-slim`, plus `bubblewrap`, `socat`, `git` and `ca-certificates`.
- Runs as the non-root user `node`.
- `runArgs`: `--cap-drop=ALL`, `--security-opt=no-new-privileges`.
- The workspace is bind-mounted at `/workspace`.
- Port 5173 is forwarded.
- `postCreateCommand`: `npm install`.
- Extensions: `anthropic.claude-code`, `dbaeumer.vscode-eslint`.

## Consequences

- The Node version is defined only by the container image tag. There is no `engines`
  field and no `.nvmrc`, so development outside the container is not pinned to a Node version.
- The image tag is not pinned to a minor version or digest, so rebuilds can pick up a
  newer Node 26 release.
- `npm install` can change `package-lock.json` when the container is created
  (see [ADR-0005](0005-npm-with-committed-lockfile.md)).
- `bubblewrap` and `socat` are installed for the Claude Code sandbox, which is now disabled.
- The workspace bind mount comes from a Windows file system, which is case-insensitive
  (see [ADR-0006](0006-governed-ai-assisted-development.md)).
- `.vscode/setting.json` is misnamed and git-ignored, so its ESLint editor settings have no effect.
