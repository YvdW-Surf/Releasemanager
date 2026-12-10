import {
  githubReleaseNotesSchema,
  githubReleaseSchema,
} from "@releasecalendar/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { GithubClient } from "../services/github.ts";
import { loggedInApp, type LoggedInApp } from "../test-support/app.ts";
import { testConfig } from "../test-support/config.ts";
import { FakeGithub, json, rawRelease } from "../test-support/fake-github.ts";

// HTTP behaviour of the GitHub proxy; GitHub handling itself is in services/github.test.ts.

describe("GitHub proxy API", () => {
  let github: FakeGithub;
  let t: LoggedInApp;

  beforeEach(async () => {
    github = new FakeGithub();
    t = await loggedInApp({
      github: new GithubClient(testConfig().applications, {
        fetch: github.fetch,
      }),
    });
  });

  afterEach(async () => {
    await t.close();
  });

  it("requires a session", async () => {
    const response = await t.app.inject({
      method: "GET",
      url: "/api/github/app/releases",
    });

    expect(response.statusCode).toBe(401);
    expect(github.requests).toHaveLength(0);
  });

  it("lists GitHub releases, leaving out versions already in the calendar (Q9)", async () => {
    await t.request({
      method: "POST",
      url: "/api/releases",
      payload: { application: "app", releaseNr: 1, version: "1.1.0" },
    });

    const response = await t.request({
      method: "GET",
      url: "/api/github/app/releases",
    });

    expect(response.statusCode).toBe(200);
    const releases = z.array(githubReleaseSchema).parse(response.json());
    expect(releases.map((r) => r.tag)).toEqual(["1.2.0"]);
  });

  it("returns the notes of one release", async () => {
    const response = await t.request({
      method: "GET",
      url: "/api/github/app/releases/1.2.0",
    });

    expect(response.statusCode).toBe(200);
    expect(githubReleaseNotesSchema.parse(response.json()).notes).toBe(
      "Notes for 1.2.0",
    );
  });

  it("answers 404 for an unknown application without calling GitHub", async () => {
    const response = await t.request({
      method: "GET",
      url: "/api/github/unknown/releases",
    });

    expect(response.statusCode).toBe(404);
    expect(github.requests).toHaveLength(0);
  });

  it("answers 400 for a tag with characters outside the allowed set", async () => {
    const response = await t.request({
      method: "GET",
      url: "/api/github/app/releases/..%2F..%2Fsecrets",
    });

    expect(response.statusCode).toBe(400);
    expect(github.requests).toHaveLength(0);
  });

  it("answers 404 when GitHub does not know the tag", async () => {
    github.handler = () => json({ message: "Not Found" }, 404);

    const response = await t.request({
      method: "GET",
      url: "/api/github/app/releases/9.9.9",
    });

    expect(response.statusCode).toBe(404);
  });

  it("answers 503 with Retry-After when GitHub's rate limit is reached", async () => {
    github.handler = () => json({}, 429, { "retry-after": "90" });

    const response = await t.request({
      method: "GET",
      url: "/api/github/app/releases",
    });

    expect(response.statusCode).toBe(503);
    expect(response.headers["retry-after"]).toBe("90");
    expect(response.json()).toMatchObject({ error: "github_rate_limited" });
  });

  it("answers 502 without details when GitHub fails", async () => {
    github.handler = () => json({ message: "boom" }, 500);

    const response = await t.request({
      method: "GET",
      url: "/api/github/app/releases",
    });

    expect(response.statusCode).toBe(502);
    expect(response.json()).toEqual({
      error: "github_unavailable",
      message: "GitHub cannot be reached right now",
    });
  });

  it("rate-limits the proxy to 30 requests per minute", async () => {
    let last = 0;
    for (let i = 0; i < 31; i += 1) {
      last = (
        await t.request({ method: "GET", url: "/api/github/app/releases" })
      ).statusCode;
    }

    expect(last).toBe(429);
    // The cache kept GitHub traffic to one request.
    expect(github.requests).toHaveLength(1);
  });

  it("never returns the token", async () => {
    const tokenConfig = testConfig(undefined, "").applications.map((app) => ({
      ...app,
      github: { ...app.github, token: "ghp_secret" },
    }));
    const app = await loggedInApp({
      github: new GithubClient(tokenConfig, {
        fetch: () => Promise.resolve(json([rawRelease("2.0.0")])),
      }),
    });
    try {
      const response = await app.request({
        method: "GET",
        url: "/api/github/app/releases",
      });
      expect(response.body).not.toContain("ghp_secret");
    } finally {
      await app.close();
    }
  });
});
