# ADR-0001: Client-side SPA with React and Vite

- **Status:** Superseded by [ADR-0009](0009-backend-for-frontend-with-fastify.md) on 2026-12-09
- **Date:** 2026-12-07

## Context

The application needs a browser UI. The repository was scaffolded as a Vite + React +
TypeScript project. There is no server-side rendering and no backend in the repository.

## Decision

Build Release Manager as a client-side Single Page Application using React 19 and Vite 7.

## Consequences

- `vite build` produces static output that any static host can serve.
- There is no server-side code, so secrets cannot be used at runtime: everything
  shipped to the browser is public.
- Features that need credentials (for example the future "trigger GitHub Actions"
  capability) will need a separate server-side component, decided in a later ADR.
- Next.js is not used. At the time of writing, the unused `eslint-config-next` entry has
  been removed from `package.json` in the working tree, but that change is not committed.
