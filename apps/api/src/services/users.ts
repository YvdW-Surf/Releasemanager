import { getDisplayName, type UserOption } from "@releasecalendar/shared";
import type { SessionUser } from "../auth/session-types.ts";
import type { Db } from "../db/client.ts";
import { users } from "../db/schema.ts";

/** Creates or updates the user after a login, so they can be chosen as responsible person. */
export function upsertUser(db: Db, user: SessionUser, now: Date): void {
  const values = {
    preferredUsername: user.preferredUsername,
    nickname: user.nickname,
    name: user.name,
    email: user.email,
    lastLogin: now.toISOString(),
  };
  db.insert(users)
    .values({ sub: user.sub, ...values })
    .onConflictDoUpdate({ target: users.sub, set: values })
    .run();
}

/**
 * Everyone who has ever logged in, for the responsible-person dropdown, sorted by display
 * name. Only `sub` and the display name leave the API (no e-mail addresses).
 */
export function listUsers(db: Db): UserOption[] {
  return db
    .select({
      sub: users.sub,
      preferredUsername: users.preferredUsername,
      nickname: users.nickname,
      name: users.name,
    })
    .from(users)
    .all()
    .map((user) => ({ sub: user.sub, displayName: getDisplayName(user) }))
    .sort(
      (a, b) =>
        a.displayName.localeCompare(b.displayName, "nl") ||
        a.sub.localeCompare(b.sub),
    );
}
