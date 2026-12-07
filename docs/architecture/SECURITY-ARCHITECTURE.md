# Security Architecture

> Status: revised 2026-12-07. Rules: [`.claude/rules/security.md`](../../.claude/rules/security.md).

## Trust boundaries

| Boundary | Trust |
|---|---|
| Browser / SPA code | Public. Everything shipped to the browser, including `VITE_` variables, is visible to users |
| External APIs (GitHub) and repository content | Untrusted input |
| Developer environment and AI assistant | Governed by `.claude/settings.json`, the rule files and the dev container |

## Application (verified)

- No authentication or authorization.
- No secrets, tokens or environment variables in source code.
- No `dangerouslySetInnerHTML`; React escapes rendered text by default.
- No Content-Security-Policy in `index.html`.
- The dev server binds to `127.0.0.1` only ([ADR-0007](../adr/0007-local-dev-server-configuration.md)).

## Repository and secrets (verified, documented only)

- `.gitignore` ignores `*.local` (for example `.env.local`) but **not `.env`**.
- The last line of `.gitignore` is `git` with no trailing newline. This ignores any file or
  folder named `git`, and looks unintended.

## AI-assistant guardrails (verified)

See [ADR-0006](../adr/0006-governed-ai-assisted-development.md). Key points:

- The Read tool is denied for `.env`, `.env.*`, `secrets/**`, `*.pem` and `*.key`.
  The `.env.*` rule also blocks `.env.example`.
- `npm install/uninstall/update`, `npx` and `git commit/push/checkout/switch/merge/rebase`
  need confirmation. `git push --force`, `git reset --hard` and `npm publish` are denied.
  Bypass-permissions mode is disabled.
- **Bash sandbox is disabled on purpose** (`enabled: false`). Consequence: the deny rules
  apply only to the Read tool. A shell command such as `cat .env` is not blocked by
  configuration; only the instruction in `security.md` prevents it.
  The dev container is the remaining isolation layer.

## Development environment (verified)

- The dev container runs as user `node` with `--cap-drop=ALL` and
  `--security-opt=no-new-privileges` ([ADR-0008](../adr/0008-dev-container-as-reference-environment.md)).

## Dependency security (verified)

- No CI exists, so there is no automated `npm audit` or other vulnerability scanning.

## Open decisions

- Authentication model for the future "trigger GitHub Actions" capability, and the
  server-side component it implies.
- Content-Security-Policy and security headers (depend on the hosting target).
- Dependency vulnerability scanning and where it runs.
