import type { CreateReleaseRequest } from "@releasecalendar/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type DatabaseConnection,
  IN_MEMORY,
  openDatabase,
} from "../db/client.ts";
import { TEST_TEMPLATES } from "../test-support/config.ts";
import { ReleaseService, type ReleaseServiceOptions } from "./releases.ts";
import type { Result } from "./result.ts";
import { upsertUser } from "./users.ts";

const CONFIG: ReleaseServiceOptions["config"] = {
  applications: [
    {
      key: "myconext",
      label: "MyConext",
      github: { repository: "o/myconext" },
    },
    { key: "invite", label: "Invite", github: { repository: "o/invite" } },
  ],
  environments: [
    { key: "test", label: "Test", production: false, rank: 1 },
    { key: "acc", label: "Acc", production: false, rank: 2 },
    { key: "prodblauw", label: "Prod blauw", production: true, rank: 3 },
    { key: "prodrood", label: "Prod rood", production: true, rank: 4 },
    { key: "lb", label: "Loadbalancer", production: false },
  ],
  defaultEnvironments: ["test", "acc", "prodblauw", "prodrood"],
};

const ALICE = "urn:alice";
const BOB = "urn:bob";

function value<T>(result: Result<T>): T {
  if (!result.ok) {
    throw new Error(`Expected success, got ${JSON.stringify(result.error)}`);
  }
  return result.value;
}

describe("ReleaseService", () => {
  let connection: DatabaseConnection;
  let now: Date;
  let service: ReleaseService;

  beforeEach(() => {
    connection = openDatabase(IN_MEMORY);
    // 2026-06-15 12:00 in Amsterdam.
    now = new Date("2026-06-15T10:00:00Z");
    for (const [sub, name] of [
      [ALICE, "alice"],
      [BOB, "bob"],
    ] as const) {
      upsertUser(
        connection.db,
        {
          sub,
          preferredUsername: name,
          nickname: null,
          name: null,
          email: null,
        },
        now,
      );
    }
    service = new ReleaseService({
      db: connection.db,
      config: CONFIG,
      templates: TEST_TEMPLATES,
      now: () => now,
    });
  });

  afterEach(() => {
    connection.close();
  });

  function create(input: Partial<CreateReleaseRequest> = {}, creator = ALICE) {
    return value(
      service.create(
        { application: "myconext", releaseNr: 1, version: "1.0.0", ...input },
        creator,
      ),
    );
  }

  /** Sets planned dates / installed flags by environment key. */
  function plan(
    releaseId: number,
    rows: Record<string, { plannedDate?: string | null; installed?: boolean }>,
  ): void {
    const release = value(service.get(releaseId));
    for (const [key, change] of Object.entries(rows)) {
      const row = release.environments.find((r) => r.environment === key);
      if (row === undefined) {
        throw new Error(`No row ${key}`);
      }
      value(service.updateEnvironment(releaseId, row.id, change));
    }
  }

  describe("create", () => {
    it("fills in defaults: type, tags, template, responsible and environments", () => {
      const release = create({ releaseNr: 42 });

      expect(release).toMatchObject({
        releaseType: "app",
        deployTag: "42",
        environmentsTag: "42",
        deploymentSteps: TEST_TEMPLATES.app,
        responsible: ALICE,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        status: null,
        progress: 0,
        behind: false,
        complete: false,
        productionDate: null,
        overlapDates: [],
      });
      expect(
        release.environments.map((r) => [r.environment, r.sortOrder]),
      ).toEqual([
        ["test", 0],
        ["acc", 1],
        ["prodblauw", 2],
        ["prodrood", 3],
      ]);
    });

    it("uses the infra template for infrastructure releases", () => {
      expect(create({ releaseType: "infra" }).deploymentSteps).toBe(
        TEST_TEMPLATES.infra,
      );
    });

    it("keeps explicit values, including an empty responsible", () => {
      const release = create({
        deployTag: "v1",
        deploymentSteps: "custom",
        responsible: null,
      });

      expect(release).toMatchObject({
        deployTag: "v1",
        deploymentSteps: "custom",
        responsible: null,
      });
    });

    it("rejects an unknown application or responsible user", () => {
      expect(
        service.create(
          { application: "nope", releaseNr: 1, version: "1" },
          ALICE,
        ),
      ).toMatchObject({ ok: false, error: { error: "bad_request" } });
      expect(
        service.create(
          {
            application: "myconext",
            releaseNr: 1,
            version: "1",
            responsible: "urn:x",
          },
          ALICE,
        ),
      ).toMatchObject({ ok: false, error: { error: "bad_request" } });
    });

    it("rejects a duplicate release number or version per application (Q26)", () => {
      create({ releaseNr: 1, version: "1.0.0" });

      expect(
        service.create(
          { application: "myconext", releaseNr: 1, version: "2.0.0" },
          ALICE,
        ),
      ).toMatchObject({
        ok: false,
        error: { error: "conflict", field: "releaseNr" },
      });
      expect(
        service.create(
          { application: "myconext", releaseNr: 2, version: "1.0.0" },
          ALICE,
        ),
      ).toMatchObject({
        ok: false,
        error: { error: "conflict", field: "version" },
      });
      // Another application may use the same number and version.
      expect(
        service.create(
          { application: "invite", releaseNr: 1, version: "1.0.0" },
          ALICE,
        ).ok,
      ).toBe(true);
    });
  });

  describe("update (manual save)", () => {
    function fields(release: ReturnType<typeof create>) {
      return {
        application: release.application,
        releaseType: release.releaseType,
        releaseNr: release.releaseNr,
        version: release.version,
        previousVersion: release.previousVersion,
        description: release.description,
        deployTag: release.deployTag,
        environmentsTag: release.environmentsTag,
        changes: release.changes,
        deploymentSteps: release.deploymentSteps,
        rollbackInfo: release.rollbackInfo,
        responsible: release.responsible,
        updatedAt: release.updatedAt,
      };
    }

    it("saves the fields and sets a new updatedAt", () => {
      const release = create();
      now = new Date("2026-06-15T11:00:00Z");

      const updated = value(
        service.update(release.id, {
          ...fields(release),
          description: "New",
          responsible: BOB,
        }),
      );

      expect(updated.description).toBe("New");
      expect(updated.responsible).toBe(BOB);
      expect(updated.updatedAt).toBe("2026-06-15T11:00:00.000Z");
      expect(updated.createdAt).toBe(release.createdAt);
    });

    it("answers 409 when the release changed since the edit started", () => {
      const release = create();
      value(
        service.update(release.id, {
          ...fields(release),
          description: "first",
        }),
      );

      const second = service.update(release.id, {
        ...fields(release),
        description: "second",
      });

      expect(second).toMatchObject({ ok: false, error: { error: "conflict" } });
      expect(value(service.get(release.id)).description).toBe("first");
    });

    it("gives two saves in the same millisecond different updatedAt values", () => {
      const release = create();
      const first = value(service.update(release.id, fields(release)));

      const second = value(service.update(release.id, fields(first)));

      expect(second.updatedAt > first.updatedAt).toBe(true);
    });

    it("checks uniqueness against other releases only", () => {
      const one = create({ releaseNr: 1, version: "1.0.0" });
      create({ releaseNr: 2, version: "2.0.0" });

      expect(service.update(one.id, fields(one)).ok).toBe(true);
      expect(
        service.update(one.id, {
          ...fields(value(service.get(one.id))),
          version: "2.0.0",
        }),
      ).toMatchObject({
        ok: false,
        error: { error: "conflict", field: "version" },
      });
    });

    it("answers 404 for an unknown release", () => {
      const release = create();
      expect(service.update(999, fields(release))).toMatchObject({
        ok: false,
        error: { error: "not_found" },
      });
    });
  });

  describe("environment rows (auto-save)", () => {
    it("updates installed and plannedDate without changing updatedAt (Q10)", () => {
      const release = create();
      const row = release.environments[0];
      now = new Date("2026-06-16T10:00:00Z");

      const updated = value(
        service.updateEnvironment(release.id, row?.id ?? 0, {
          installed: true,
          plannedDate: "2026-06-20",
        }),
      );

      expect(updated).toMatchObject({
        installed: true,
        plannedDate: "2026-06-20",
      });
      expect(value(service.get(release.id)).updatedAt).toBe(release.updatedAt);
    });

    it("only touches rows of the given release", () => {
      const one = create({ releaseNr: 1, version: "1" });
      const two = create({ releaseNr: 2, version: "2" });
      const rowOfTwo = two.environments[0]?.id ?? 0;

      expect(
        service.updateEnvironment(one.id, rowOfTwo, { installed: true }),
      ).toMatchObject({
        ok: false,
        error: { error: "not_found" },
      });
      expect(service.removeEnvironment(one.id, rowOfTwo).ok).toBe(false);
    });

    it("adds a configured environment at the end and rejects unknown or duplicate ones", () => {
      const release = create();

      const added = value(
        service.addEnvironment(release.id, {
          environment: "lb",
          plannedDate: "2026-07-01",
        }),
      );

      expect(added).toMatchObject({
        environment: "lb",
        plannedDate: "2026-07-01",
        installed: false,
        sortOrder: 4,
      });
      expect(
        service.addEnvironment(release.id, { environment: "lb" }),
      ).toMatchObject({
        ok: false,
        error: { error: "conflict", field: "environment" },
      });
      expect(
        service.addEnvironment(release.id, { environment: "nope" }),
      ).toMatchObject({
        ok: false,
        error: { error: "bad_request" },
      });
      expect(service.addEnvironment(999, { environment: "lb" })).toMatchObject({
        ok: false,
        error: { error: "not_found" },
      });
    });

    it("removes a row", () => {
      const release = create();
      const row = release.environments[0]?.id ?? 0;

      expect(service.removeEnvironment(release.id, row).ok).toBe(true);
      expect(value(service.get(release.id)).environments).toHaveLength(3);
    });

    it("reorders rows when given exactly the release's row IDs", () => {
      const release = create();
      const ids = release.environments.map((r) => r.id).reverse();

      const rows = value(service.reorderEnvironments(release.id, ids));

      expect(rows.map((r) => r.id)).toEqual(ids);
      expect(rows.map((r) => r.sortOrder)).toEqual([0, 1, 2, 3]);
    });

    it.each([
      ["a missing row", (ids: number[]) => ids.slice(1)],
      ["a duplicate", (ids: number[]) => [...ids.slice(1), ids[1] ?? 0]],
      ["a row of another release", (ids: number[]) => [...ids.slice(1), 9999]],
    ])("rejects an order with %s", (_name, change) => {
      const release = create();
      const ids = release.environments.map((r) => r.id);

      expect(
        service.reorderEnvironments(release.id, change(ids)),
      ).toMatchObject({
        ok: false,
        error: { error: "bad_request" },
      });
    });
  });

  describe("computed values", () => {
    it("computes status, progress, behind, complete and production date", () => {
      const release = create();
      plan(release.id, {
        test: { installed: true, plannedDate: "2026-06-01" },
        acc: { plannedDate: "2026-06-10" }, // before today, not installed: behind
        prodblauw: { plannedDate: "2026-06-20" },
        prodrood: { plannedDate: "2026-06-22" },
      });

      expect(value(service.get(release.id))).toMatchObject({
        status: "test",
        progress: 0.25,
        behind: true,
        complete: false,
        productionDate: "2026-06-22",
      });
    });

    it("reports overlapping production dates on both releases (Q8)", () => {
      const one = create({ releaseNr: 1, version: "1" });
      const two = create({ application: "invite", releaseNr: 1, version: "1" });
      const three = create({ releaseNr: 3, version: "3" });
      plan(one.id, { prodrood: { plannedDate: "2026-07-01" } });
      plan(two.id, { prodblauw: { plannedDate: "2026-07-01" } });
      plan(three.id, { prodrood: { plannedDate: "2026-07-02" } });

      const overlaps = new Map(
        service.list({ sort: "date" }).map((r) => [r.id, r.overlapDates]),
      );

      expect(overlaps.get(one.id)).toEqual(["2026-07-01"]);
      expect(overlaps.get(two.id)).toEqual(["2026-07-01"]);
      expect(overlaps.get(three.id)).toEqual([]);
      expect(value(service.get(one.id)).overlapDates).toEqual(["2026-07-01"]);
    });
  });

  describe("list", () => {
    it("filters by responsible person and application", () => {
      const mine = create({ releaseNr: 1, version: "1" }, ALICE);
      create({ releaseNr: 2, version: "2" }, BOB);
      const invite = create(
        { application: "invite", releaseNr: 1, version: "1" },
        BOB,
      );

      expect(
        service.list({ sort: "date", responsible: ALICE }).map((r) => r.id),
      ).toEqual([mine.id]);
      expect(
        service.list({ sort: "date", application: "invite" }).map((r) => r.id),
      ).toEqual([invite.id]);
    });

    it("sorts by production date, releases without one last", () => {
      const late = create({ releaseNr: 1, version: "1" });
      const none = create({ releaseNr: 2, version: "2" });
      const early = create({ releaseNr: 3, version: "3" });
      plan(late.id, {
        prodblauw: { plannedDate: "2026-08-01" },
        prodrood: { plannedDate: "2026-08-01" },
      });
      plan(early.id, {
        prodblauw: { plannedDate: "2026-07-01" },
        prodrood: { plannedDate: "2026-07-01" },
      });

      expect(service.list({ sort: "date" }).map((r) => r.id)).toEqual([
        early.id,
        late.id,
        none.id,
      ]);
    });

    it("sorts by status rank, highest first, releases without status last", () => {
      const none = create({ releaseNr: 1, version: "1" });
      const acc = create({ releaseNr: 2, version: "2" });
      const prod = create({ releaseNr: 3, version: "3" });
      plan(acc.id, { acc: { installed: true } });
      plan(prod.id, { prodrood: { installed: true } });

      expect(service.list({ sort: "status" }).map((r) => r.id)).toEqual([
        prod.id,
        acc.id,
        none.id,
      ]);
    });
  });

  describe("listPublic", () => {
    it("returns only releases with a production date and only public fields", () => {
      const planned = create({
        releaseNr: 1,
        version: "1",
        changes: "Fixes",
        description: "internal",
      });
      create({ releaseNr: 2, version: "2" });
      plan(planned.id, {
        prodblauw: { plannedDate: "2026-07-01" },
        prodrood: { plannedDate: "2026-07-02" },
      });

      expect(service.listPublic()).toEqual([
        {
          id: planned.id,
          applicationLabel: "MyConext",
          productionDate: "2026-07-02",
          changes: "Fixes",
        },
      ]);
    });
  });

  it("deletes a release with its environment rows", () => {
    const release = create();

    expect(service.delete(release.id).ok).toBe(true);
    expect(service.get(release.id).ok).toBe(false);
    expect(service.delete(release.id)).toMatchObject({
      ok: false,
      error: { error: "not_found" },
    });
  });
});
