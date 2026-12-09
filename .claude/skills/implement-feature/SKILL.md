---
name: implement-feature
description: Implement a feature using the project's engineering standards.
---

# Implement Feature

## Phase 1 - Understand

- Read the relevant source files.
- Identify existing implementation patterns.
- Understand the expected behaviour.
- Identify dependencies.

## Phase 2 - Specify

Before implementation, establish:

- Expected behaviour.
- Acceptance criteria.
- Relevant edge cases.
- Files likely to change.
- Potential architectural impact.

If important requirements are missing, ask the developer.

## Phase 3 - Plan

Provide an implementation plan.

Identify:
- Files to create.
- Files to modify.
- Dependencies.
- Tests required.
- Potential risks.

Wait for approval if the task requires architectural
changes or expands beyond the agreed scope.

## Phase 4 - Implement

- Follow CLAUDE.md and applicable rules.
- Keep changes focused.
- Avoid unrelated refactoring.
- Add or update tests.
- Do not introduce dependencies without approval.

## Phase 5 - Verify

Run the available project verification commands.

Never report successful checks without executing them.

## Phase 6 - Report

Summarize:

- Implemented functionality.
- Files changed.
- Important decisions.
- Tests and results.
- Outstanding risks.
