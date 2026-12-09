
# TypeScript Rules

- Use strict TypeScript.
- Avoid `any`.
- Prefer `unknown` when the type is genuinely unknown.
- Define explicit types for public interfaces.
- Avoid unnecessary type assertions.
- Avoid non-null assertions unless justified.
- Use discriminated unions for complex state.
- Keep types close to the functionality they describe.
- Do not suppress compiler errors with @ts-ignore.
- Prefer @ts-expect-error only when justified and documented.

## External Data

- Never trust external API response types.
- Validate external data at runtime.
- Do not assume GitHub API responses match internal models.
- Map external API models to application domain models.

## React

- Type component props explicitly.
- Use appropriate React event types.
- Avoid unnecessary generic abstractions.
