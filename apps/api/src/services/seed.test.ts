import { describe, expect, it } from "vitest";
import { IN_MEMORY, openDatabase } from "../db/client.ts";
import { DEV_USER } from "../routes/auth.ts";
import { TEST_TEMPLATES, testConfig } from "../test-support/config.ts";
import { ReleaseService } from "./releases.ts";
import { addDays, seedExampleData } from "./seed.ts";
import { listUsers } from "./users.ts";

const NOW = new Date("2026-12-10T09:00:00Z");

function setup(twoApplications = false) {
  const base = testConfig();
  const config = twoApplications
    ? {
        ...base,
        applications: [
          ...base.applications,
          {
            key: "other",
            label: "Other",
            github: { repository: "owner/other" },
          },
        ],
      }
    : base;
  const database = openDatabase(IN_MEMORY);
  const releases = new ReleaseService({
    db: database.db,
    config,
    templates: TEST_TEMPLATES,
    now: () => NOW,
  });
  return { config, database, releases };
}

describe("seedExampleData", () => {
  it("adds releases in every state the specification asks for", () => {
    const { config, database, releases } = setup(true);

    const result = seedExampleData({
      db: database.db,
      config,
      releases,
      now: NOW,
    });

    expect(result).toEqual({ seeded: true, releases: 6 });
    const list = releases.list({ sort: "date" });
    expect(new Set(list.map((release) => release.application))).toEqual(
      new Set(["app", "other"]),
    );
    expect(list.some((release) => release.complete)).toBe(true);
    expect(list.some((release) => release.behind)).toBe(true);
    expect(list.some((release) => release.overlapDates.length > 0)).toBe(true);
    expect(list.some((release) => release.status === null)).toBe(true);
    expect(
      list.some(
        (release) =>
          release.progress !== null &&
          release.progress > 0 &&
          release.progress < 1,
      ),
    ).toBe(true);
    // The mock-login developer is responsible for some, others for the rest.
    expect(list.some((release) => release.responsible === DEV_USER.sub)).toBe(
      true,
    );
    expect(new Set(list.map((release) => release.responsible)).size).toBe(3);
    expect(listUsers(database.db)).toHaveLength(3);
    database.close();
  });

  it("does nothing when the database has releases", () => {
    const { config, database, releases } = setup();
    seedExampleData({ db: database.db, config, releases, now: NOW });

    const again = seedExampleData({
      db: database.db,
      config,
      releases,
      now: NOW,
    });

    expect(again).toEqual({ seeded: false, releases: 0 });
    database.close();
  });

  it("works with a single application", () => {
    const { config, database, releases } = setup();
    expect(config.applications).toHaveLength(1);

    const result = seedExampleData({
      db: database.db,
      config,
      releases,
      now: NOW,
    });

    expect(result.releases).toBe(6);
    database.close();
  });

  it("adds days to calendar dates across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
