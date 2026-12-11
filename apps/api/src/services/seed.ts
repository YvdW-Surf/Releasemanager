import { toReleaseDate, type IsoDate } from "@releasecalendar/shared";
import type { SessionUser } from "../auth/session-types.ts";
import type { AppConfig } from "../config/schema.ts";
import type { Db } from "../db/client.ts";
import { DEV_USER } from "../routes/auth.ts";
import type { ReleaseService } from "./releases.ts";
import { upsertUser } from "./users.ts";

// Example data for local runs (specification, "Example Data"). Release numbers, versions and
// descriptions follow the Confluence release overview (Q23); people are made up and dates are
// relative to today, so "behind" and "upcoming" stay meaningful. Application 0 stands for eduID
// (myconext), application 1 for Invite. Only the configured applications and default
// environments are used.

/** Example colleagues; the mock-login developer is responsible for some releases too. */
export const EXAMPLE_USERS: readonly SessionUser[] = [
  {
    sub: "example-anna",
    preferredUsername: "anna",
    nickname: null,
    name: "Anna de Vries",
    email: "anna@example.org",
  },
  {
    sub: "example-bram",
    preferredUsername: "bram",
    nickname: null,
    name: "Bram Jansen",
    email: "bram@example.org",
  },
];

/**
 * The plan of one example release. Row `i` of the default environment list gets the planned
 * date today + `firstDay` + i × `everyDays`; the first `installed` rows are checked.
 */
interface ExampleRelease {
  readonly application: number;
  readonly releaseNr: number;
  readonly version: string;
  readonly description: string;
  readonly responsible: string;
  readonly firstDay: number;
  readonly everyDays: number;
  readonly installed: number | "all";
  readonly releaseType?: "app" | "infra";
}

const EXAMPLES: readonly ExampleRelease[] = [
  {
    // Complete: everything installed, in the past.
    application: 0,
    releaseNr: 731,
    version: "8.5.5",
    description: "eduID 8.5.5 (security fix)",
    responsible: "example-anna",
    firstDay: -30,
    everyDays: 3,
    installed: "all",
  },
  {
    // In progress; its production dates overlap with the next release.
    application: 0,
    releaseNr: 737,
    version: "8.5.6",
    description: "eduID 8.5.6 (security fix)",
    responsible: DEV_USER.sub,
    firstDay: -6,
    everyDays: 2,
    installed: 3,
  },
  {
    // Same schedule as the release above, other application: overlapping production dates.
    application: 1,
    releaseNr: 702,
    version: "1.2.4",
    description: "Invite 1.2.4",
    responsible: "example-bram",
    firstDay: -6,
    everyDays: 2,
    installed: 3,
  },
  {
    // Behind: the second environment should have been installed days ago.
    application: 1,
    releaseNr: 736,
    version: "1.2.6",
    description: "Invite 1.2.6",
    responsible: DEV_USER.sub,
    firstDay: -10,
    everyDays: 3,
    installed: 1,
  },
  {
    // Not started: everything in the future.
    application: 0,
    releaseNr: 738,
    version: "8.6.0",
    description: "eduID 8.6.0 (made-up future release)",
    responsible: "example-anna",
    firstDay: 14,
    everyDays: 2,
    installed: 0,
  },
  {
    // Infrastructure release without dates.
    application: 1,
    releaseNr: 735,
    version: "lb-2026.12",
    description: "Load balancer changes",
    responsible: "example-bram",
    firstDay: 0,
    everyDays: 0,
    installed: 0,
    releaseType: "infra",
  },
];

const EXAMPLE_CHANGES =
  "## Changes (example)\n\n- Fixed the login page on small screens\n- Updated dependencies\n\n```sh\n# example command\nmake check\n```\n";

export interface SeedResult {
  readonly seeded: boolean;
  readonly releases: number;
}

/** Fills an empty database with example data. Does nothing when any release exists. */
export function seedExampleData({
  db,
  config,
  releases,
  now,
}: {
  readonly db: Db;
  readonly config: Pick<AppConfig, "applications">;
  readonly releases: ReleaseService;
  readonly now: Date;
}): SeedResult {
  if (releases.list({ sort: "date" }).length > 0) {
    return { seeded: false, releases: 0 };
  }

  for (const user of [DEV_USER, ...EXAMPLE_USERS]) {
    upsertUser(db, user, now);
  }

  const today = toReleaseDate(now);
  let created = 0;
  for (const example of EXAMPLES) {
    // With one configured application, every example goes to it; release numbers and
    // versions then still differ, because both are unique per application.
    const application =
      config.applications[example.application] ?? config.applications[0];
    if (application === undefined) {
      break;
    }
    const result = releases.create(
      {
        application: application.key,
        releaseType: example.releaseType ?? "app",
        releaseNr:
          config.applications.length > example.application
            ? example.releaseNr
            : example.releaseNr + 100 * example.application,
        version: example.version,
        description: example.description,
        changes: EXAMPLE_CHANGES,
        rollbackInfo: "Redeploy the previous version (example).",
        responsible: example.responsible,
      },
      example.responsible,
    );
    if (!result.ok) {
      throw new Error(`Seeding failed: ${result.error.message}`);
    }
    created += 1;

    result.value.environments.forEach((row, index) => {
      const plannedDate =
        example.everyDays === 0 && example.firstDay === 0
          ? null
          : addDays(today, example.firstDay + index * example.everyDays);
      const installed =
        example.installed === "all" || index < example.installed;
      const update = releases.updateEnvironment(result.value.id, row.id, {
        plannedDate,
        installed,
      });
      if (!update.ok) {
        throw new Error(`Seeding failed: ${update.error.message}`);
      }
    });
  }
  return { seeded: true, releases: created };
}

/** `2026-12-10` + 3 → `2026-12-13`, on calendar dates (no time zone shifts). */
export function addDays(date: IsoDate, days: number): IsoDate {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
