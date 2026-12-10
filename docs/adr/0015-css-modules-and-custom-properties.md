# ADR-0015: Styling with CSS modules and CSS custom properties

- **Status:** Accepted (source: ReleaseCalendar requirements specification (provided by the developer 2026-12-09))
- **Date:** 2026-12-09

## Context

The current app uses one global stylesheet (template default). The new UI needs light,
dark and auto themes, environment colours from config, and a strict Content-Security-Policy
(`style-src 'self'`).

## Decision

- **CSS modules** per component (supported by Vite without extra dependencies).
- **CSS custom properties** for theme tokens and environment colours.
- No runtime CSS-in-JS.
- Theme: follows the OS by default; a light/dark/auto switcher stores the choice in
  `localStorage` (a UI preference, not sensitive data).
- Environment colours come from config, with fallback `#9ca3af`.

## Consequences

- Vite emits external CSS files, which fits `style-src 'self'`.
- Dynamic colours are set through React's `style` prop (Phase 7: background and text colour
  of status badges and environment dots; text colour is black or white, whichever contrasts
  more). Verified in Phase 8 in the installed source: React DOM 19.3.1 sets styles only with
  `style.setProperty` / `style[name]` (CSSOM) and never writes a `style` attribute; dnd-kit
  adds no `<style>` elements. CSP `style-src` does not govern CSSOM changes, so
  `style-src 'self'` without `'unsafe-inline'` allows them. Not yet checked in a real browser
  with the CSP header (no browser in the dev container).
- The stored theme is applied in `main.tsx` before the first render, not by an inline script
  in `index.html` (the CSP allows none). A page may briefly show the OS theme before that.
- Colours from config are validated as hex values in the config schema (Q17).
