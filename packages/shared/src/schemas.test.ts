import { describe, expect, it } from "vitest";
import {
  environmentConfigSchema,
  hexColorSchema,
  isoDateSchema,
  releaseEnvironmentSchema,
} from "./schemas.ts";

describe("isoDateSchema", () => {
  it.each(["2026-12-09", "2024-02-29"])("accepts %s", (value) => {
    expect(isoDateSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    "2026-02-30",
    "2026-02-29",
    "2026-13-01",
    "2026-1-01",
    "2026-12-09T10:00",
    "",
  ])("rejects %j", (value) => {
    expect(isoDateSchema.safeParse(value).success).toBe(false);
  });
});

describe("hexColorSchema", () => {
  it.each(["#9ca3af", "#FFF", "#a1B2c3"])("accepts %s", (value) => {
    expect(hexColorSchema.safeParse(value).success).toBe(true);
  });

  it.each(["9ca3af", "#12345", "red", "#9ca3af;background:url(x)", "#ggg"])(
    "rejects %j",
    (value) => {
      expect(hexColorSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("environmentConfigSchema", () => {
  const valid = {
    key: "prodrood",
    label: "Prod rood",
    production: true,
    rank: 7,
    color: "#dc2626",
  };

  it("accepts a complete environment", () => {
    expect(environmentConfigSchema.parse(valid)).toEqual(valid);
  });

  it("accepts an environment without rank and colour (Q4)", () => {
    const result = environmentConfigSchema.safeParse({
      key: "loadbalancer 50/50",
      label: "Loadbalancer 50/50",
      production: false,
    });
    expect(result.success).toBe(true);
  });

  it.each([
    ["an empty key", { ...valid, key: "  " }],
    ["a non-integer rank", { ...valid, rank: 1.5 }],
    ["an invalid colour", { ...valid, color: "red" }],
    ["a missing production flag", { key: "x", label: "X" }],
    ["an unknown field (typo)", { ...valid, prodution: true }],
  ])("rejects %s", (_name, value) => {
    expect(environmentConfigSchema.safeParse(value).success).toBe(false);
  });
});

describe("releaseEnvironmentSchema", () => {
  const valid = {
    id: 1,
    environment: "prodrood",
    plannedDate: "2026-12-17",
    installed: false,
    sortOrder: 0,
  };

  it("accepts a row with and without a planned date", () => {
    expect(releaseEnvironmentSchema.safeParse(valid).success).toBe(true);
    expect(
      releaseEnvironmentSchema.safeParse({ ...valid, plannedDate: null })
        .success,
    ).toBe(true);
  });

  it.each([
    ["an impossible date", { ...valid, plannedDate: "2026-02-30" }],
    ["a missing planned date", { ...valid, plannedDate: undefined }],
    ["installed as 0/1", { ...valid, installed: 1 }],
    ["a negative sort order", { ...valid, sortOrder: -1 }],
  ])("rejects %s", (_name, value) => {
    expect(releaseEnvironmentSchema.safeParse(value).success).toBe(false);
  });
});
