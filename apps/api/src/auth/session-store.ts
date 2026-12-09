import type { SessionStore } from "@fastify/session";
import { eq, lte } from "drizzle-orm";
import type { Session } from "fastify";
import type { Db } from "../db/client.ts";
import { sessions } from "../db/schema.ts";

type Callback = (error?: Error) => void;
type GetCallback = (error: Error | null, session?: Session | null) => void;

/** Key under which @fastify/session stores its metadata in the session object. */
const METADATA_KEY = "__fastifySessionMetadata";

/**
 * @fastify/session store backed by the SQLite `sessions` table (Q20).
 * better-sqlite3 is synchronous, so each method is atomic within the API process.
 */
export class SqliteSessionStore implements SessionStore {
  readonly #db: Db;
  readonly #maxAgeMs: number;
  readonly #now: () => Date;

  /**
   * @param maxAgeMs Lifetime used when a session has no cookie expiry.
   * @param now Clock, replaceable in tests.
   */
  constructor(db: Db, maxAgeMs: number, now: () => Date = () => new Date()) {
    this.#db = db;
    this.#maxAgeMs = maxAgeMs;
    this.#now = now;
  }

  set(sessionId: string, session: Session, callback: Callback): void {
    this.#run(callback, () => {
      const row = this.#toRow(sessionId, session);
      this.#db
        .insert(sessions)
        .values(row)
        .onConflictDoUpdate({
          target: sessions.id,
          set: { data: row.data, expiresAt: row.expiresAt },
        })
        .run();
    });
  }

  get(sessionId: string, callback: GetCallback): void {
    try {
      callback(null, this.#read(sessionId));
    } catch (error) {
      callback(toError(error));
    }
  }

  /**
   * Replaces the session only if it still exists with the expected generation, so a slow
   * request cannot bring back a session that was destroyed or regenerated meanwhile.
   */
  compareAndSet(
    sessionId: string,
    expectedGeneration: string,
    session: Session,
    callback: Callback,
  ): void {
    this.#run(callback, () => {
      this.#db.transaction((tx) => {
        const stored = tx
          .select({ data: sessions.data })
          .from(sessions)
          .where(eq(sessions.id, sessionId))
          .get();
        if (
          stored === undefined ||
          generationOf(parseSession(stored.data), sessionId) !==
            expectedGeneration
        ) {
          throw Object.assign(
            new Error("The session does not exist or has changed"),
            { code: "ENOENT" },
          );
        }
        const row = this.#toRow(sessionId, session);
        tx.update(sessions)
          .set({ data: row.data, expiresAt: row.expiresAt })
          .where(eq(sessions.id, sessionId))
          .run();
      });
    });
  }

  destroy(sessionId: string, callback: Callback): void {
    this.#run(callback, () => {
      this.#db.delete(sessions).where(eq(sessions.id, sessionId)).run();
    });
  }

  /** Deletes all expired sessions and returns how many were removed. */
  deleteExpired(): number {
    return this.#db
      .delete(sessions)
      .where(lte(sessions.expiresAt, this.#now().toISOString()))
      .run().changes;
  }

  #read(sessionId: string): Session | null {
    const row = this.#db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .get();
    if (row === undefined) {
      return null;
    }
    if (row.expiresAt <= this.#now().toISOString()) {
      this.#db.delete(sessions).where(eq(sessions.id, sessionId)).run();
      return null;
    }
    return parseSession(row.data);
  }

  #toRow(sessionId: string, session: Session): typeof sessions.$inferInsert {
    const expires =
      session.cookie.expires ??
      new Date(this.#now().getTime() + this.#maxAgeMs);
    return {
      id: sessionId,
      data: JSON.stringify(session),
      expiresAt: new Date(expires).toISOString(),
    };
  }

  #run(callback: Callback, action: () => void): void {
    try {
      action();
    } catch (error) {
      callback(toError(error));
      return;
    }
    callback();
  }
}

/**
 * Restores a stored session. The data was written by this store from a session object, so
 * it is trusted to have the session shape; @fastify/session rebuilds the cookie from it.
 */
function parseSession(data: string): Session {
  return JSON.parse(data) as Session;
}

function generationOf(session: Session, sessionId: string): string {
  const metadata: unknown = (session as unknown as Record<string, unknown>)[
    METADATA_KEY
  ];
  if (
    typeof metadata === "object" &&
    metadata !== null &&
    "generation" in metadata &&
    typeof metadata.generation === "string"
  ) {
    return metadata.generation;
  }
  return sessionId;
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
