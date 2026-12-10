import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type Database from "better-sqlite3";

// Database backups (Q21): triggered daily by host cron, kept on the data volume.
// SQLite's online backup copies a consistent snapshot while the API keeps running.

/** How many backups are kept; older ones are deleted after a successful backup (Q21). */
export const BACKUPS_TO_KEEP = 14;

const BACKUP_FILE = /^releasecalendar-\d{8}-\d{6}\.db$/;

export interface BackupResult {
  readonly file: string;
  readonly removed: readonly string[];
}

/** `releasecalendar-20261210-030000.db` (UTC), so names sort by time. */
export function backupFileName(now: Date): string {
  const stamp = now
    .toISOString()
    .slice(0, 19)
    .replace(/[-:]/g, "")
    .replace("T", "-");
  return `releasecalendar-${stamp}.db`;
}

export async function backupDatabase(
  sqlite: Database.Database,
  backupDir: string,
  now: Date,
  keep: number = BACKUPS_TO_KEEP,
): Promise<BackupResult> {
  await mkdir(backupDir, { recursive: true });
  const file = join(backupDir, backupFileName(now));
  await sqlite.backup(file);

  // Only files this function made are ever deleted.
  const backups = (await readdir(backupDir))
    .filter((name) => BACKUP_FILE.test(name))
    .sort()
    .reverse();
  const removed = backups.slice(keep).map((name) => join(backupDir, name));
  for (const old of removed) {
    await rm(old);
  }
  return { file, removed };
}
