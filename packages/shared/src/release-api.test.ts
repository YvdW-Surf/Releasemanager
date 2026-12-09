import { describe, expect, it } from "vitest";
import {
  addEnvironmentSchema,
  createReleaseSchema,
  environmentOrderSchema,
  releaseListQuerySchema,
  updateEnvironmentSchema,
  updateReleaseSchema,
} from "./release-api.ts";

const MINIMAL = { application: "app", releaseNr: 12, version: "12.0.0" };

describe("createReleaseSchema", () => {
  it("needs only application, release number and version", () => {
    expect(createReleaseSchema.parse(MINIMAL)).toEqual(MINIMAL);
  });

  it.each([
    ["no version", { application: "app", releaseNr: 1 }],
    ["a blank version", { ...MINIMAL, version: "   " }],
    ["a release number of 0", { ...MINIMAL, releaseNr: 0 }],
    ["a fractional release number", { ...MINIMAL, releaseNr: 1.5 }],
    ["a release number as text", { ...MINIMAL, releaseNr: "12" }],
    ["an unknown release type", { ...MINIMAL, releaseType: "hotfix" }],
    ["an unknown field", { ...MINIMAL, done: true }],
  ])("rejects %s", (_name, input) => {
    expect(createReleaseSchema.safeParse(input).success).toBe(false);
  });

  it("trims the version", () => {
    expect(
      createReleaseSchema.parse({ ...MINIMAL, version: " 1.2 " }).version,
    ).toBe("1.2");
  });
});

describe("updateReleaseSchema", () => {
  const full = {
    ...MINIMAL,
    releaseType: "app",
    previousVersion: null,
    description: null,
    deployTag: "12",
    environmentsTag: "12",
    changes: null,
    deploymentSteps: null,
    rollbackInfo: null,
    responsible: null,
    updatedAt: "2026-06-15T10:00:00.000Z",
  };

  it("accepts all fields with the updatedAt the edit started from", () => {
    expect(updateReleaseSchema.safeParse(full).success).toBe(true);
  });

  it("requires updatedAt and every field (a PUT replaces the release)", () => {
    const { updatedAt: _updatedAt, ...withoutTimestamp } = full;
    const { description: _description, ...withoutDescription } = full;

    expect(updateReleaseSchema.safeParse(withoutTimestamp).success).toBe(false);
    expect(updateReleaseSchema.safeParse(withoutDescription).success).toBe(
      false,
    );
  });
});

describe("environment requests", () => {
  it("needs installed and/or plannedDate in a PATCH", () => {
    expect(updateEnvironmentSchema.safeParse({}).success).toBe(false);
    expect(updateEnvironmentSchema.safeParse({ installed: true }).success).toBe(
      true,
    );
    expect(
      updateEnvironmentSchema.safeParse({ plannedDate: null }).success,
    ).toBe(true);
    expect(
      updateEnvironmentSchema.safeParse({ plannedDate: "2026-02-30" }).success,
    ).toBe(false);
  });

  it("needs an environment key to add a row", () => {
    expect(addEnvironmentSchema.safeParse({}).success).toBe(false);
    expect(
      addEnvironmentSchema.safeParse({ environment: "test" }).success,
    ).toBe(true);
  });

  it("needs a non-empty list of positive integer IDs as order", () => {
    expect(environmentOrderSchema.safeParse([3, 1, 2]).success).toBe(true);
    expect(environmentOrderSchema.safeParse([]).success).toBe(false);
    expect(environmentOrderSchema.safeParse([1, -2]).success).toBe(false);
  });
});

describe("releaseListQuerySchema", () => {
  it("sorts by date by default", () => {
    expect(releaseListQuerySchema.parse({})).toEqual({ sort: "date" });
  });

  it("rejects unknown sort values and parameters", () => {
    expect(releaseListQuerySchema.safeParse({ sort: "name" }).success).toBe(
      false,
    );
    expect(releaseListQuerySchema.safeParse({ page: "2" }).success).toBe(false);
  });
});
