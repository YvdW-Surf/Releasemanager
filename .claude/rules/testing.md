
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
