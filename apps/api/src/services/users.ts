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
