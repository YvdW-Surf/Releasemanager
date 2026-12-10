# Operations

> Status: Phase 8, 2026-12-10. How to run ReleaseCalendar in Docker, back it up and restore it.

## Run locally with Docker

On a host with Docker (the dev container has none, [ADR-0016](adr/0016-single-container-deployment-and-ci.md)):

```sh
docker compose up --build
```

Then open <http://localhost:3000> and choose **Log in** (mock login, no SURFconext).

- The database is created on the `data` volume and migrations run on startup.
- Example data is seeded only when the database has no releases. It is made up (Q23); dates
  are relative to the day it is seeded.
- The port is published on `127.0.0.1` only. This setup runs in development mode
  (`NODE_ENV=development`, `AUTH_MODE=dev`): anyone who reaches it is logged in. Never expose it.
- `docker compose down` keeps the data; `docker compose down -v` deletes the volume and with it
  the database and its backups.

## Production settings

The same image, with different settings:

| Setting | Value |
|---|---|
| `NODE_ENV` | `production` (the image default) |
| `AUTH_MODE` | not set (OIDC) |
| `CONFIG_PATH` | a mounted YAML file with the `oidc` section and `server.trustProxy` set to the reverse proxy (Q18); see `config/config.docker.yaml` |
| `SESSION_SECRET`, `OIDC_CLIENT_SECRET` | environment variables, never in the YAML file |
| `GITHUB_TOKEN_<APP>` | optional, raises the GitHub rate limit (INTEGRATION-ARCHITECTURE) |
| Volume | `/data`, owned by the image's `node` user |
| Command | the image default (`node apps/api/src/main.ts`); do **not** run the seed script |

The seed script refuses to run unless `NODE_ENV=development`.

## Backup (Q21)

`node apps/api/src/cli/backup.ts` (`npm run db:backup` in the repository) writes a consistent
copy with SQLite's online backup, safe while the API runs:

- File: `<backupDir>/releasecalendar-YYYYMMDD-HHMMSS.db` (UTC); `backupDir` is `/data/backups`
  in Docker.
- After a successful backup only the newest **14** are kept. Other files in the folder are
  never deleted.
- Exit code 1 on failure, so cron can report it.

Daily from host cron:

```cron
0 3 * * * cd /path/to/repo && docker compose exec -T app node apps/api/src/cli/backup.ts
```

The backups are on the same volume as the database. Copy them off the host as well (for
example with the host's own backup), or a lost volume takes the backups with it. Backups
contain personal data (names, e-mail addresses) and the server-side sessions, including OIDC
tokens: store them as carefully as the database.

## Restore (Q21)

Rehearsed on 2026-12-10 against a copy of the image's files.

1. Stop the application: `docker compose stop app`.
2. Open a shell on the volume (the `sh` replaces the service's command, so nothing else starts):
   `docker compose run --rm --no-deps app sh`
3. In that shell:

   ```sh
   cd /data
   ls backups                                    # pick a backup
   cp releasecalendar.db releasecalendar.db.before-restore
   rm -f releasecalendar.db-wal releasecalendar.db-shm
   cp backups/releasecalendar-YYYYMMDD-HHMMSS.db releasecalendar.db
   exit
   ```

4. Start again: `docker compose start app`. Migrations newer than the backup run on startup.
5. Everyone has to log in again if the backup predates their session.

Remove `releasecalendar.db.before-restore` once the restored data has been checked.
