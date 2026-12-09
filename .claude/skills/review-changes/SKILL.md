---
name: review-changes
description: Review code changes for correctness, quality and security.
---

# Code Review

Review the current changes without modifying files.

## Review Areas

1. Functional correctness.
2. TypeScript correctness.
3. React best practices.
4. Maintainability.
5. Security vulnerabilities.
6. Performance implications.
7. Error handling.
8. Test coverage.
9. Architectural consistency.

## Git

Inspect:

- git status
- git diff
- git diff --check

Never discard or modify existing user changes.

## Findings

Classify findings as:

- Critical
- High
- Medium
- Low

For every finding provide:

- File and line reference.
- Explanation.
- Potential impact.
- Suggested resolution.

Distinguish confirmed defects from potential concerns.

Do not modify code during a review.
