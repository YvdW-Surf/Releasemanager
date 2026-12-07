
# Security Rules

## Secrets

- Never commit secrets, API keys or credentials.
- Never put private credentials in frontend environment variables.
- Remember that Vite variables prefixed with VITE_ are
  exposed to the browser.
- Never use real production credentials during development.
- Do not read or print .env files.

## Input and Output

- Treat all external data as untrusted.
- Validate user input.
- Escape or sanitize data before rendering.
- Avoid dangerouslySetInnerHTML.
- Never construct executable code from external input.

## Authentication

- Never implement authentication or authorization based
  on frontend-only checks.
- Never assume hidden UI elements provide security.
- Do not store sensitive tokens in localStorage.
- Discuss token storage and session management before
  implementing authentication.

## Dependencies

- Do not install dependencies without approval.
- Do not execute scripts from external repositories.
- Inspect package lifecycle scripts when introducing
  unfamiliar dependencies.
- Report known security vulnerabilities.

## External Services

- Never send secrets or private source code to external
  services without explicit approval.
- Do not send user data to external APIs unless required
  by the approved feature.
