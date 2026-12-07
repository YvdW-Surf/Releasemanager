---
name: integrate-library
description: Evaluate and integrate an external open-source library or GitHub project.
---

# Open Source Integration

## Step 1 - Identify

Establish:

- Official GitHub repository.
- Repository owner.
- Project purpose.
- Latest stable release.
- Licence.
- Maintenance activity.

## Step 2 - Evaluate

Check:

- Compatibility with the current React application.
- TypeScript support.
- Browser compatibility.
- Dependencies.
- Security advisories.
- API stability.
- Documentation quality.

## Step 3 - Architecture

Before integration, explain:

- Why the project is needed.
- Alternatives considered.
- Integration approach.
- Expected dependencies.
- Security implications.
- Maintenance implications.

## Step 4 - Approval

Do not install packages, clone repositories,
or execute external scripts without approval.

## Step 5 - Implementation

- Isolate external integration logic.
- Use adapters where appropriate.
- Define internal types.
- Validate external data.
- Handle errors and rate limits.
- Avoid coupling UI components to external APIs.

## Step 6 - Verification

- Add integration tests.
- Verify error handling.
- Verify compatibility.
- Document the dependency and its licence.
