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
- Dynamic colours are set through React's `style` prop (for example a custom property).
  Assumption, to verify in Phase 7: the CSP does not block this, because browsers only
  block inline `style` attributes written in HTML, not styles set from JavaScript.
- Colours from config are validated as hex values in the config schema (Q17).
