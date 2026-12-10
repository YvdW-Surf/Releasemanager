import {
  clientConfigSchema,
  publicReleaseSchema,
  releaseDetailSchema,
  releaseSummarySchema,
  type ReleaseDetail,
  type UpdateReleaseRequest,
} from "@releasecalendar/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { DEV_USER } from "./auth.ts";
import { loggedInApp, type LoggedInApp } from "../test-support/app.ts";
import { TEST_TEMPLATES } from "../test-support/config.ts";

// HTTP behaviour of the releases API: status codes, validation, CSRF, response shapes.
// The business rules are tested in services/releases.test.ts.

const NEW_RELEASE = { application: "app", releaseNr: 7, version: "7.0.0" };

describe("releases API", () => {
  let t: LoggedInApp;

  beforeEach(async () => {
    t = await loggedInApp({ now: () => new Date("2026-06-15T10:00:00Z") });
  });

  afterEach(async () => {
    await t.close();
  });

  async function createRelease(): Promise<ReleaseDetail> {
    const response = await t.request({
      method: "POST",
      url: "/api/releases",
      payload: NEW_RELEASE,
    });
    expect(response.statusCode).toBe(201);
    return releaseDetailSchema.parse(response.json());
  }

  it("requires a session for every releases endpoint", async () => {
    for (const [method, url] of [
      ["GET", "/api/releases"],
      ["GET", "/api/releases/1"],
      ["GET", "/api/config"],
      ["GET", "/api/users"],
      ["GET", "/api/templates/deployment-steps?type=app"],
    ] as const) {
      const response = await t.app.inject({ method, url });
      expect(response.statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it("requires the CSRF token for changes", async () => {
    const response = await t.request({
      method: "POST",
      url: "/api/releases",
      payload: NEW_RELEASE,
      headers: { "x-csrf-token": "forged" },
    });

    expect(response.statusCode).toBe(403);
  });

  it("creates a release with defaults and returns it with 201", async () => {
    const release = await createRelease();

    expect(release).toMatchObject({
      application: "app",
      releaseNr: 7,
      deployTag: "7",
      responsible: DEV_USER.sub,
      deploymentSteps: TEST_TEMPLATES.app,
    });
    expect(release.environments.map((r) => r.environment)).toEqual([
      "test",
      "prodrood",
    ]);
  });

  it("answers 400 with a message for invalid input", async () => {
    const response = await t.request({
      method: "POST",
      url: "/api/releases",
      payload: { ...NEW_RELEASE, releaseNr: "seven", extra: true },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: "bad_request",
      message: expect.stringContaining("releaseNr") as unknown,
    });
  });

  it("answers 400 for a body that is not JSON, keeping Fastify's response", async () => {
    const response = await t.request({
      method: "POST",
      url: "/api/releases",
      payload: "{not json",
      headers: { "content-type": "application/json" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("answers 409 with the field for a duplicate", async () => {
    await createRelease();

    const response = await t.request({
      method: "POST",
      url: "/api/releases",
      payload: NEW_RELEASE,
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: "conflict",
      field: "releaseNr",
    });
  });

  it.each(["abc", "0", "01", "1.5", "-1"])(
    "answers 400 for the release ID %s",
    async (id) => {
      const response = await t.request({
        method: "GET",
        url: `/api/releases/${id}`,
      });
      expect(response.statusCode).toBe(400);
    },
  );

  it("answers 404 for an unknown release", async () => {
    const response = await t.request({
      method: "GET",
      url: "/api/releases/999",
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: "not_found",
      message: "Release not found",
    });
  });

  it("lists releases, resolving responsible=mine to the logged-in user", async () => {
    const release = await createRelease();

    const mine = await t.request({
      method: "GET",
      url: "/api/releases?responsible=mine",
    });
    const others = await t.request({
      method: "GET",
      url: "/api/releases?responsible=urn:someone-else",
    });

    expect(mine.statusCode).toBe(200);
    const items = z.array(releaseSummarySchema).parse(mine.json());
    expect(items.map((r) => r.id)).toEqual([release.id]);
    expect(others.json()).toEqual([]);
  });

  it("rejects unknown list parameters and sort values", async () => {
    for (const query of ["sort=name", "colour=red"]) {
      const response = await t.request({
        method: "GET",
        url: `/api/releases?${query}`,
      });
      expect(response.statusCode, query).toBe(400);
    }
  });

  it("saves with the updatedAt check: 200, then 409 for a stale edit", async () => {
    const release = await createRelease();
    const fields: UpdateReleaseRequest = {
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

    const first = await t.request({
      method: "PUT",
      url: `/api/releases/${String(release.id)}`,
      payload: { ...fields, description: "Saved" },
    });
    const stale = await t.request({
      method: "PUT",
      url: `/api/releases/${String(release.id)}`,
      payload: { ...fields, description: "Overwrites" },
    });

    expect(first.statusCode).toBe(200);
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ error: "conflict" });
  });

  it("auto-saves, adds, reorders and removes environment rows", async () => {
    const release = await createRelease();
    const base = `/api/releases/${String(release.id)}/environments`;
    const [test, prod] = release.environments;

    const patched = await t.request({
      method: "PATCH",
      url: `${base}/${String(test?.id)}`,
      payload: { installed: true },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ installed: true });

    const emptyPatch = await t.request({
      method: "PATCH",
      url: `${base}/${String(test?.id)}`,
      payload: {},
    });
    expect(emptyPatch.statusCode).toBe(400);

    const badDate = await t.request({
      method: "PATCH",
      url: `${base}/${String(test?.id)}`,
      payload: { plannedDate: "2026-02-30" },
    });
    expect(badDate.statusCode).toBe(400);

    const order = await t.request({
      method: "PUT",
      url: `${base}/order`,
      payload: [prod?.id, test?.id],
    });
    expect(order.statusCode).toBe(200);
    expect(order.json<{ id: number }[]>().map((r) => r.id)).toEqual([
      prod?.id,
      test?.id,
    ]);

    const removed = await t.request({
      method: "DELETE",
      url: `${base}/${String(prod?.id)}`,
    });
    expect(removed.statusCode).toBe(204);

    const again = await t.request({
      method: "DELETE",
      url: `${base}/${String(prod?.id)}`,
    });
    expect(again.statusCode).toBe(404);

    const added = await t.request({
      method: "POST",
      url: base,
      payload: { environment: "prodrood" },
    });
    expect(added.statusCode).toBe(201);
  });

  it("deletes a release", async () => {
    const release = await createRelease();
    const url = `/api/releases/${String(release.id)}`;

    expect((await t.request({ method: "DELETE", url })).statusCode).toBe(204);
    expect((await t.request({ method: "GET", url })).statusCode).toBe(404);
  });

  it("hides internal error details behind a generic 500", async () => {
    t.database.close();

    const response = await t.request({ method: "GET", url: "/api/releases" });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      error: "internal",
      message: "Internal server error",
    });
  });
});

describe("supporting endpoints", () => {
  let t: LoggedInApp;

  beforeEach(async () => {
    t = await loggedInApp();
  });

  afterEach(async () => {
    await t.close();
  });

  it("GET /api/config returns no repositories or tokens", async () => {
    const response = await t.request({ method: "GET", url: "/api/config" });

    expect(response.statusCode).toBe(200);
    const config = clientConfigSchema.parse(response.json());
    expect(config.applications).toEqual([{ key: "app", label: "App" }]);
    expect(response.body).not.toContain("owner/app");
  });

  it("GET /api/users lists users with display names only", async () => {
    const response = await t.request({ method: "GET", url: "/api/users" });

    expect(response.json()).toEqual([
      { sub: DEV_USER.sub, displayName: "developer" },
    ]);
    expect(response.body).not.toContain("@");
  });

  it("GET /api/templates/deployment-steps returns the template per type", async () => {
    const infra = await t.request({
      method: "GET",
      url: "/api/templates/deployment-steps?type=infra",
    });
    const invalid = await t.request({
      method: "GET",
      url: "/api/templates/deployment-steps?type=other",
    });

    expect(infra.json()).toEqual({
      type: "infra",
      markdown: TEST_TEMPLATES.infra,
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("GET /api/public/releases works without a session and shows only public fields", async () => {
    const created = await t.request({
      method: "POST",
      url: "/api/releases",
      payload: {
        ...NEW_RELEASE,
        description: "internal note",
        changes: "Public notes",
      },
    });
    const release = releaseDetailSchema.parse(created.json());
    const prod = release.environments.find((r) => r.environment === "prodrood");
    await t.request({
      method: "PATCH",
      url: `/api/releases/${String(release.id)}/environments/${String(prod?.id)}`,
      payload: { plannedDate: "2026-07-01" },
    });

    const response = await t.app.inject({
      method: "GET",
      url: "/api/public/releases",
    });

    expect(response.statusCode).toBe(200);
    expect(z.array(publicReleaseSchema).parse(response.json())).toEqual([
      {
        id: release.id,
        applicationLabel: "App",
        productionDate: "2026-07-01",
        changes: "Public notes",
      },
    ]);
    expect(response.body).not.toContain("internal note");
  });

  it("rate-limits GET /api/public/releases (Q16)", async () => {
    let last = 0;
    for (let i = 0; i < 61; i += 1) {
      last = (
        await t.app.inject({ method: "GET", url: "/api/public/releases" })
      ).statusCode;
    }
    expect(last).toBe(429);
  });
});
