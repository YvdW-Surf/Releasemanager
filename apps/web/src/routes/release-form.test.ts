import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../api/client.ts";
import { detail } from "../test-support/fake-api.ts";
import { parseOverviewParams, toOverviewParams } from "./overview-params.ts";
import {
  conflictField,
  draftFromRelease,
  emptyDraft,
  isDirty,
  toCreateRequest,
  toUpdateRequest,
} from "./release-form.ts";

describe("release form", () => {
  const filled = {
    ...emptyDraft("user-1"),
    application: "myconext",
    releaseNr: " 42 ",
    version: " 8.5.7 ",
  };

  it("builds a create request and leaves defaults to the API", () => {
    expect(toCreateRequest(filled)).toEqual({
      ok: true,
      value: {
        application: "myconext",
        releaseType: "app",
        releaseNr: 42,
        version: "8.5.7",
        previousVersion: null,
        description: null,
        changes: null,
        responsible: "user-1",
      },
    });
    const withTags = toCreateRequest({
      ...filled,
      deployTag: " 42a ",
      responsible: "",
    });
    expect(withTags.ok && withTags.value.deployTag).toBe("42a");
    expect(withTags.ok && "responsible" in withTags.value).toBe(false);
  });

  it("reports field errors", () => {
    const result = toCreateRequest({
      ...emptyDraft(""),
      releaseNr: "4.5",
      version: "  ",
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        application: "Choose an application.",
        releaseNr: "Enter a whole number greater than 0.",
        version: "Enter a version (at most 100 characters).",
      },
    });
    for (const releaseNr of ["0", "-1", "", "1e3", "12345678901"]) {
      const invalid = toCreateRequest({ ...filled, releaseNr });
      expect(invalid.ok, releaseNr).toBe(false);
    }
  });

  it("round-trips a release into an update request with every field", () => {
    const release = detail({ deployTag: null, rollbackInfo: null });
    const draft = draftFromRelease(release);
    expect(isDirty(draft, release)).toBe(false);
    expect(isDirty({ ...draft, rollbackInfo: "x" }, release)).toBe(true);

    expect(toUpdateRequest(draft, release.updatedAt)).toEqual({
      ok: true,
      value: {
        application: "myconext",
        releaseType: "app",
        releaseNr: 41,
        version: "8.5.6",
        previousVersion: "8.5.5",
        description: "Login fixes",
        deployTag: null,
        environmentsTag: "41",
        changes: "## Fixes\n\n- login",
        deploymentSteps: "1. Deploy\n\n```sh\nmake deploy\n```",
        rollbackInfo: null,
        responsible: "user-2",
        updatedAt: "2026-12-01T10:00:00.000Z",
      },
    });
  });

  it("recognises duplicate-field conflicts only", () => {
    const duplicate = new ApiRequestError(409, "Duplicate", {
      error: "conflict",
      message: "Duplicate",
      field: "version",
    });
    expect(conflictField(duplicate)).toBe("version");
    expect(
      conflictField(
        new ApiRequestError(409, "Changed", {
          error: "conflict",
          message: "Changed",
        }),
      ),
    ).toBeUndefined();
    expect(conflictField(new Error("x"))).toBeUndefined();
  });
});

describe("overview parameters", () => {
  it("reads filters and falls back for unknown values", () => {
    expect(
      parseOverviewParams(
        new URLSearchParams("responsible=mine&application=invite&sort=status"),
      ),
    ).toEqual({ responsible: "mine", application: "invite", sort: "status" });
    expect(
      parseOverviewParams(new URLSearchParams("responsible=&sort=size")),
    ).toEqual({ sort: "date" });
  });

  it("writes only what differs from the defaults", () => {
    expect(toOverviewParams({ sort: "date" }).toString()).toBe("");
    expect(
      toOverviewParams({ application: "invite", sort: "status" }).toString(),
    ).toBe("application=invite&sort=status");
  });
});
