import { publicReleaseSchema } from "@releasecalendar/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONFIG, detail, FakeApi } from "../test-support/fake-api.ts";
import {
  ApiRequestError,
  requestJson,
  requestNoContent,
  setCsrfToken,
} from "./client.ts";
import { withEnvironments } from "./releases.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  setCsrfToken(undefined);
});

function stub(api: FakeApi): FakeApi {
  vi.stubGlobal("fetch", api.fetch);
  return api;
}

const list = publicReleaseSchema.array();

describe("API client", () => {
  it("sends JSON with the CSRF token on state-changing requests only", async () => {
    const api = stub(
      new FakeApi()
        .on("GET", "/api/public/releases", { body: [] })
        .on("DELETE", "/api/releases/1", { status: 204 })
        .on("PATCH", "/api/x", { body: [] }),
    );
    setCsrfToken("token");

    await requestJson("GET", "/api/public/releases", list);
    await requestNoContent("DELETE", "/api/releases/1");
    await requestJson("PATCH", "/api/x", list, { installed: true });

    const [get, remove, patch] = api.requests;
    expect(get?.headers["x-csrf-token"]).toBeUndefined();
    expect(remove?.headers["x-csrf-token"]).toBe("token");
    // No JSON content type without a body: the API would reject it (ERROR-HANDLING).
    expect(remove?.headers["content-type"]).toBeUndefined();
    expect(patch?.headers["content-type"]).toBe("application/json");
    expect(patch?.body).toEqual({ installed: true });
  });

  it("uses the API's error message and keeps the error body", async () => {
    stub(
      new FakeApi().on("GET", "/api/x", {
        status: 409,
        body: {
          error: "conflict",
          message: "Version exists",
          field: "version",
        },
      }),
    );
    const error = await requestJson("GET", "/api/x", list).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({
      status: 409,
      message: "Version exists",
      body: { field: "version" },
    });
  });

  it("gives a generic message for errors in another format", async () => {
    stub(new FakeApi().on("GET", "/api/x", { status: 403, body: { foo: 1 } }));
    await expect(requestJson("GET", "/api/x", list)).rejects.toMatchObject({
      status: 403,
      message: "The request was refused. Reload the page and try again.",
      body: undefined,
    });
  });

  it("rejects malformed and non-JSON responses", async () => {
    stub(new FakeApi().on("GET", "/api/x", { body: [{ id: -1 }] }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(requestJson("GET", "/api/x", list)).rejects.toMatchObject({
      message: "The server sent an unexpected response.",
    });

    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("<html>", { status: 200 })),
    );
    await expect(requestJson("GET", "/api/x", list)).rejects.toMatchObject({
      message: "The server sent a response that is not JSON.",
    });
  });

  it("reports network failures with status 0", async () => {
    stub(new FakeApi().on("GET", "/api/x", { networkError: true }));
    await expect(requestJson("GET", "/api/x", list)).rejects.toMatchObject({
      status: 0,
    });
  });
});

describe("optimistic environment update", () => {
  it("recomputes status, progress, completion and production date", () => {
    const release = detail();
    const rows = release.environments.map((row) => ({
      ...row,
      installed: true,
    }));

    const updated = withEnvironments(
      release,
      rows,
      CONFIG.environments,
      "2026-12-10",
    );

    expect(updated).toMatchObject({
      status: "prodrood",
      progress: 1,
      complete: true,
      behind: false,
      productionDate: "2026-12-16",
    });

    const late = withEnvironments(
      release,
      [...release.environments].reverse(),
      CONFIG.environments,
      "2026-12-17",
    );
    expect(late.behind).toBe(true);
    expect(late.environments.map((row) => [row.id, row.sortOrder])).toEqual([
      [4, 0],
      [3, 1],
      [2, 2],
      [1, 3],
    ]);
  });
});
