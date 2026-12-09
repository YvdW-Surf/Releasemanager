import type { Session } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type DatabaseConnection,
  IN_MEMORY,
  openDatabase,
} from "../db/client.ts";
import { sessions } from "../db/schema.ts";
import { SqliteSessionStore } from "./session-store.ts";
import "./session-types.ts";

const HOUR = 60 * 60 * 1000;

function session(expires: Date, extra: Record<string, unknown> = {}): Session {
  return {
    cookie: { originalMaxAge: HOUR, expires },
    ...extra,
  };
}

/** Calls a callback-style store method and turns it into a promise. */
function call<T>(
  action: (callback: (error?: Error | null, value?: T) => void) => void,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    action((error, value) => {
      if (error) {
        reject(error);
      } else {
        resolve(value);
      }
    });
  });
}

describe("SqliteSessionStore", () => {
  let connection: DatabaseConnection;
  let now: Date;
  let store: SqliteSessionStore;

  beforeEach(() => {
    connection = openDatabase(IN_MEMORY);
    now = new Date("2026-12-09T12:00:00Z");
    store = new SqliteSessionStore(connection.db, 8 * HOUR, () => now);
  });

  afterEach(() => {
    connection.close();
  });

  it("stores, reads and destroys a session", async () => {
    const user = { sub: "u1", preferredUsername: "jdoe" };
    await call((cb) => {
      store.set("s1", session(new Date(now.getTime() + HOUR), { user }), cb);
    });

    const read = await call<Session | null>((cb) => {
      store.get("s1", cb);
    });
    expect(read?.user).toEqual(user);

    await call((cb) => {
      store.destroy("s1", cb);
    });
    expect(
      await call<Session | null>((cb) => {
        store.get("s1", cb);
      }),
    ).toBeNull();
  });

  it("returns null for an unknown session", async () => {
    expect(
      await call<Session | null>((cb) => {
        store.get("missing", cb);
      }),
    ).toBeNull();
  });

  it("treats an expired session as missing and deletes it", async () => {
    await call((cb) => {
      store.set("s1", session(new Date(now.getTime() + HOUR)), cb);
    });
    now = new Date(now.getTime() + 2 * HOUR);

    expect(
      await call<Session | null>((cb) => {
        store.get("s1", cb);
      }),
    ).toBeNull();
    expect(connection.db.select().from(sessions).all()).toEqual([]);
  });

  it("deletes expired sessions in bulk", async () => {
    await call((cb) => {
      store.set("old", session(new Date(now.getTime() + HOUR)), cb);
    });
    await call((cb) => {
      store.set("new", session(new Date(now.getTime() + 5 * HOUR)), cb);
    });
    now = new Date(now.getTime() + 2 * HOUR);

    expect(store.deleteExpired()).toBe(1);
    expect(
      connection.db.select({ id: sessions.id }).from(sessions).all(),
    ).toEqual([{ id: "new" }]);
  });

  describe("compareAndSet", () => {
    const expires = (): Date => new Date(now.getTime() + HOUR);

    it("replaces the session when the generation matches", async () => {
      await call((cb) => {
        store.set(
          "s1",
          session(expires(), {
            __fastifySessionMetadata: { generation: "g1" },
            step: 1,
          }),
          cb,
        );
      });

      await call((cb) => {
        store.compareAndSet("s1", "g1", session(expires(), { step: 2 }), cb);
      });

      const read = await call<Session | null>((cb) => {
        store.get("s1", cb);
      });
      expect((read as unknown as { step: number }).step).toBe(2);
    });

    it("uses the session ID as generation when there is no metadata", async () => {
      await call((cb) => {
        store.set("s1", session(expires()), cb);
      });

      await expect(
        call((cb) => {
          store.compareAndSet("s1", "s1", session(expires()), cb);
        }),
      ).resolves.toBeUndefined();
    });

    it("fails with ENOENT when the generation changed", async () => {
      await call((cb) => {
        store.set(
          "s1",
          session(expires(), {
            __fastifySessionMetadata: { generation: "g2" },
          }),
          cb,
        );
      });

      await expect(
        call((cb) => {
          store.compareAndSet("s1", "g1", session(expires()), cb);
        }),
      ).rejects.toMatchObject({ code: "ENOENT" });
    });

    it("fails with ENOENT when the session was destroyed", async () => {
      await expect(
        call((cb) => {
          store.compareAndSet("gone", "gone", session(expires()), cb);
        }),
      ).rejects.toMatchObject({ code: "ENOENT" });
    });
  });
});
