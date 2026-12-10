# ADR-0007: Local dev server configuration

- **Status:** Accepted (documents an existing decision)
- **Date:** 2026-12-07

## Context

Development runs in a dev container on WSL2, with the workspace on a Windows mount.
Native file-change events are unreliable on such mounts.

## Decision

In `apps/web/vite.config.ts` (moved from the root in Phase 1b):

- `server.host: '127.0.0.1'`: the dev server listens only on the loopback interface.
- `server.watch.usePolling: true`: file changes are detected by polling.

- `server.proxy` (and `preview.proxy`): `/api` is forwarded to the API on
  `http://127.0.0.1:3000` (Phase 7). The SPA, the session cookie and the OIDC callback
  (`http://localhost:5173/api/auth/callback` in `config.example.yaml`) then share one origin,
  as in production where the API serves the SPA. Run `npm run dev:api` and `npm run dev`
  together.

## Consequences

- The dev server is not exposed to the network.
- Polling uses slightly more CPU during development.
- `devcontainer.json` forwards port 5173. VS Code port forwarding connects to the
  container's loopback interface, so the dev server is expected to be reachable from the
  host browser despite the `127.0.0.1` binding (assumption, not tested).
