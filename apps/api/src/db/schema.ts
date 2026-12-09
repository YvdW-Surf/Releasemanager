import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Database schema (ADR-0010). Columns follow docs/requirements/RELEASECALENDAR-SPEC.md,
// with the decided changes: no `done` column (computed, Q3) and unique indexes on both
// (application, release_nr) and (application, version) (Q26).
// Dates: planned dates are `YYYY-MM-DD` text, timestamps are ISO-8601 text.
// After changing this file, run `npm run db:generate -w @releasecalendar/api`.

export const users = sqliteTable("users", {
  sub: text("sub").primaryKey(),
  preferredUsername: text("preferred_username"),
  nickname: text("nickname"),
  name: text("name"),
  email: text("email"),
  lastLogin: text("last_login"),
});

export const releases = sqliteTable(
  "releases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Key from the configured applications. */
    application: text("application").notNull(),
    releaseType: text("release_type", { enum: ["app", "infra"] })
      .notNull()
      .default("app"),
    releaseNr: integer("release_nr").notNull(),
    version: text("version").notNull(),
    previousVersion: text("previous_version"),
    description: text("description"),
    deployTag: text("deploy_tag"),
    environmentsTag: text("environments_tag"),
    changes: text("changes"),
    deploymentSteps: text("deployment_steps"),
    rollbackInfo: text("rollback_info"),
    responsible: text("responsible").references(() => users.sub),
    createdAt: text("created_at").notNull(),
    /** Used to detect concurrent edits (HTTP 409). Auto-saves do not change it (Q10). */
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("releases_application_release_nr_unique").on(
      table.application,
      table.releaseNr,
    ),
    uniqueIndex("releases_application_version_unique").on(
      table.application,
      table.version,
    ),
    check(
      "releases_release_type_check",
      sql`${table.releaseType} in ('app', 'infra')`,
    ),
  ],
);

export const releaseEnvironments = sqliteTable(
  "release_environments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    releaseId: integer("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    /** Key from the configured environments. */
    environment: text("environment").notNull(),
    plannedDate: text("planned_date"),
    installed: integer("installed", { mode: "boolean" })
      .notNull()
      .default(false),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("release_environments_release_environment_unique").on(
      table.releaseId,
      table.environment,
    ),
    // Overlap detection looks up production environments by planned date.
    index("release_environments_environment_planned_date_idx").on(
      table.environment,
      table.plannedDate,
    ),
  ],
);

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  /** Session data as JSON. */
  data: text("data").notNull(),
  expiresAt: text("expires_at").notNull(),
});
