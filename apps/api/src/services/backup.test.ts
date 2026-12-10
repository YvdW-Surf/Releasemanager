import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type DatabaseConnection } from "../db/client.ts";
import { users } from "../db/schema.ts";
import { backupDatabase, backupFileName } from "./backup.ts";

let dir: string;
let database: DatabaseConnection;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "releasecalendar-backup-"));
  database = openDatabase(join(dir, "data", "releasecalendar.db"));
});

afterEach(() => {
  database.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("backupDatabase", () => {
  it("writes a consistent copy that opens as a database", async () => {
    database.db
      .insert(users)
      .values({
        sub: "user-1",
        preferredUsername: null,
        nickname: null,
        name: "Ada",
        email: null,
        lastLogin: "2026-12-10T09:00:00.000Z",
      })
      .run();

    const result = await backupDatabase(
      database.sqlite,
      join(dir, "backups"),
      new Date("2026-12-10T03:00:00Z"),
    );

    expect(result.file).toBe(
      join(dir, "backups", "releasecalendar-20261210-030000.db"),
    );
    const copy = new Database(result.file, { readonly: true });
    const row = copy.prepare("select name from users").get();
    copy.close();
    expect(row).toEqual({ name: "Ada" });
  });

  it("keeps only the newest backups and never touches other files", async () => {
    const backups = join(dir, "backups");
    await backupDatabase(
      database.sqlite,
      backups,
      new Date("2026-12-01T03:00:00Z"),
    );
    writeFileSync(join(backups, "notes.txt"), "keep me");

    for (const day of [2, 3, 4]) {
      await backupDatabase(
        database.sqlite,
        backups,
        new Date(`2026-12-0${String(day)}T03:00:00Z`),
        2,
      );
    }

    expect(readdirSync(backups).sort()).toEqual([
      "notes.txt",
      "releasecalendar-20261203-030000.db",
      "releasecalendar-20261204-030000.db",
    ]);
  });

  it("names backups so they sort by time", () => {
    expect(backupFileName(new Date("2027-01-02T23:04:05.678Z"))).toBe(
      "releasecalendar-20270102-230405.db",
    );
  });
});
