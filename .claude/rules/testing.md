
# Testing Rules

## General

- Tests are part of the implementation, not an optional extra.
- Prefer testing observable behaviour.
- Avoid testing implementation details.
- Never remove or weaken existing tests to make a build pass.

## Required Validation

Before declaring a task complete:

1. Run TypeScript validation.
2. Run ESLint.
3. Run relevant unit tests.
4. Run the production build.

## ESLint Requirements

- ESLint is the mandatory static analysis tool.
- Run `npm run lint` after implementing changes.
- Resolve all ESLint errors before completing a task.
- Do not disable ESLint rules simply to make the build pass.
- Do not use eslint-disable comments without justification.
- If an ESLint rule needs to be disabled, explain why.
- Do not modify eslint.config.mjs without developer approval.
- Never use `npm run lint:fix` on the entire project
  without first inspecting the existing Git changes.

## Test Coverage

- Add tests for new business logic.
- Add regression tests for fixed bugs.
- Cover loading, error and empty states where applicable.
- Test external API failures.
- Test unexpected and malformed API responses.

## Reporting

Always report:
- Commands executed.
- Successful checks.
- Failed checks.
- Checks that could not be executed.
- Known limitations.
- ESLint execution status.
- Number of errors.
- Number of warnings.
- Any unresolved lint issues.

