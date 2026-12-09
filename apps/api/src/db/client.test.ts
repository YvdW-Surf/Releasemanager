import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { type DatabaseConnection, IN_MEMORY, openDatabase } from "./client.ts";
import { releaseEnvironments, releases } from "./schema.ts";

const NOW = "2026-12-09T12:00:00.000Z";

function newRelease(
  overrides: Partial<typeof releases.$inferInsert> = {},
): typeof releases.$inferInsert {
  return {
    application: "OpenConext-myconext",
    releaseNr: 42,
    version: "8.1.0",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe("openDatabase", () => {
  let connection: DatabaseConnection | undefined;
  let directory: string | undefined;

  afterEach(async () => {
    connection?.close();
    connection = undefined;
    if (directory !== undefined) {
      await rm(directory, { recursive: true, force: true });
      directory = undefined;
    }
  });

  it("applies the migrations to an empty database", () => {
    connection = openDatabase(IN_MEMORY);

    const tables = connection.sqlite
      .prepare(
        "select name from sqlite_master where type = 'table' and name not like '\\_\\_%' escape '\\' and name != 'sqlite_sequence' order by name",
      )
      .pluck()
      .all();
    expect(tables).toEqual([
      "release_environments",
      "releases",
      "sessions",
      "users",
    ]);
  });

  it("creates the file and directory, and uses WAL mode", async () => {
    directory = await mkdtemp(join(tmpdir(), "releasecalendar-db-"));
    connection = openDatabase(join(directory, "nested", "test.db"));

    expect(connection.sqlite.pragma("journal_mode", { simple: true })).toBe(
      "wal",
    );
  });

  it("can be opened again without re-applying migrations", async () => {
    directory = await mkdtemp(join(tmpdir(), "releasecalendar-db-"));
    const path = join(directory, "test.db");
    openDatabase(path).close();

    connection = openDatabase(path);

    expect(connection.db.select().from(releases).all()).toEqual([]);
  });

  it("enables foreign keys and the busy timeout", () => {
    connection = openDatabase(IN_MEMORY);

    expect(connection.sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(connection.sqlite.pragma("busy_timeout", { simple: true })).toBe(
      5000,
    );
  });
});

describe("schema constraints", () => {
  let connection: DatabaseConnection;

  afterEach(() => {
    connection.close();
  });

  it("deletes environment rows together with their release", () => {
    connection = openDatabase(IN_MEMORY);
    const { db } = connection;
    const [release] = db
      .insert(releases)
      .values(newRelease())
      .returning()
      .all();
    if (release === undefined) {
      throw new Error("insert returned nothing");
    }
    db.insert(releaseEnvironments)
      .values({ releaseId: release.id, environment: "prodrood", sortOrder: 0 })
      .run();

    db.delete(releases).where(eq(releases.id, release.id)).run();

    expect(db.select().from(releaseEnvironments).all()).toEqual([]);
  });

  it("stores booleans and defaults as expected", () => {
    connection = openDatabase(IN_MEMORY);
    const { db } = connection;
    const [release] = db
      .insert(releases)
      .values(newRelease())
      .returning()
      .all();
    const [row] = db
      .insert(releaseEnvironments)
      .values({
        releaseId: release?.id ?? 0,
        environment: "test",
        sortOrder: 0,
      })
      .returning()
      .all();

    expect(release?.releaseType).toBe("app");
    expect(row?.installed).toBe(false);
    expect(row?.plannedDate).toBeNull();
  });

  it.each([
    ["the same release number", { version: "9.0.0" }],
    ["the same version", { releaseNr: 43 }],
  ])(
    "rejects a second release of one application with %s (Q26)",
    (_name, change) => {
      connection = openDatabase(IN_MEMORY);
      const { db } = connection;
      db.insert(releases).values(newRelease()).run();

      expect(() =>
        db.insert(releases).values(newRelease(change)).run(),
      ).toThrow(/UNIQUE constraint failed/);
    },
  );

  it("allows the same release number for different applications", () => {
    connection = openDatabase(IN_MEMORY);
    const { db } = connection;
    db.insert(releases).values(newRelease()).run();
    db.insert(releases)
      .values(newRelease({ application: "openconext-invite" }))
      .run();

    expect(db.select().from(releases).all()).toHaveLength(2);
  });

  it("rejects an environment row for a release that does not exist", () => {
    connection = openDatabase(IN_MEMORY);

    expect(() =>
      connection.db
        .insert(releaseEnvironments)
        .values({ releaseId: 999, environment: "test", sortOrder: 0 })
        .run(),
    ).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("rejects an unknown release type", () => {
    connection = openDatabase(IN_MEMORY);

    expect(() =>
      connection.sqlite
        .prepare(
          "insert into releases (application, release_type, release_nr, version, created_at, updated_at) values ('a', 'other', 1, '1', ?, ?)",
        )
        .run(NOW, NOW),
    ).toThrow(/CHECK constraint failed/);
  });
});
