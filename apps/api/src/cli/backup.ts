import { openDatabase } from "../db/client.ts";
import { backupDatabase } from "../services/backup.ts";
import { loadConfigOrExit } from "../startup.ts";

// npm run db:backup: a consistent copy of the database in database.backupDir, keeping the
// newest 14 (Q21). Safe while the API runs. Host cron runs it daily, for example:
//   0 3 * * * cd /path/to/repo && docker compose exec -T app node apps/api/src/cli/backup.ts
// Exit code 1 on failure, so cron can report it.

const { config } = await loadConfigOrExit();
const database = openDatabase(config.database.path);
try {
  const result = await backupDatabase(
    database.sqlite,
    config.database.backupDir,
    new Date(),
  );
  console.warn(`Backup written: ${result.file}`);
  for (const removed of result.removed) {
    console.warn(`Old backup removed: ${removed}`);
  }
} catch (error) {
  console.error("Backup failed", error);
  process.exitCode = 1;
} finally {
  database.close();
}
