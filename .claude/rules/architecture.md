
# Architecture Rules

## General

- Follow the existing application architecture.
- Do not introduce new architectural patterns without
  explaining the benefits and trade-offs.
- Keep responsibilities separated.
- Avoid tight coupling between UI components and data sources.

## React

- Use functional React components.
- Keep components focused on a single responsibility.
- Separate reusable components from feature-specific components.
- Avoid unnecessary useEffect hooks.
- Prefer derived state over duplicated state.
- Avoid prop drilling when an existing project pattern
  provides a better solution.

## Application Structure

- Keep API communication outside presentation components.
- Use dedicated services or API clients for external integrations.
- Centralize configuration.
- Do not hardcode environment-specific URLs.
- Avoid business logic inside presentation components.

## Architectural Changes

Always request human approval before:

- Introducing a new state management framework.
- Changing routing architecture.
- Changing the application-wide data access strategy.
- Introducing a new authentication mechanism.
- Changing the build or deployment architecture.
