/** Name fields of a user, as received from SURFconext. */
export interface UserNames {
  readonly sub: string;
  readonly preferredUsername?: string | null;
  readonly nickname?: string | null;
  readonly name?: string | null;
}

/**
 * The name to show for a user: preferred_username > nickname > name > sub
 * (specification, "Display name priority"). Empty or whitespace-only values are skipped.
 */
export function getDisplayName(user: UserNames): string {
  for (const candidate of [user.preferredUsername, user.nickname, user.name]) {
    const trimmed = candidate?.trim();
    if (trimmed !== undefined && trimmed !== "") {
      return trimmed;
    }
  }
  return user.sub;
}
