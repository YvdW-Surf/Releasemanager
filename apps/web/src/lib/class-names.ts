/**
 * Joins CSS class names, skipping missing ones. CSS-module classes are typed
 * `string | undefined` (noUncheckedIndexedAccess), so they cannot go into a template literal.
 */
export function classNames(...names: (string | false | undefined)[]): string {
  return names
    .filter((name) => typeof name === "string" && name !== "")
    .join(" ");
}
