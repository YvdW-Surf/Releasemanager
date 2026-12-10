import { beforeEach, describe, expect, it } from "vitest";
import { FakeGithub, json, rawRelease } from "../test-support/fake-github.ts";
import { GithubClient } from "./github.ts";

const APPLICATIONS = [
  { key: "public-app", label: "Public", github: { repository: "owner/app" } },
  {
    key: "private-app",
    label: "Private",
    github: { repository: "owner/private", token: "secret-token" },
  },
];

describe("GithubClient", () => {
  let github: FakeGithub;
  let nowMs: number;
  let client: GithubClient;

  beforeEach(() => {
    github = new FakeGithub();
    nowMs = Date.parse("2026-12-09T12:00:00Z");
    client = new GithubClient(APPLICATIONS, {
      fetch: github.fetch,
      now: () => nowMs,
      timeoutMs: 50,
    });
  });

  it("lists releases mapped to our model, with the GitHub API headers", async () => {
    github.handler = () =>
      json([rawRelease("8.5.6", { prerelease: true }), rawRelease("8.5.2")]);

    const result = await client.listReleases("public-app");

    expect(result).toEqual({
      ok: true,
      value: [
        {
          tag: "8.5.6",
          name: "Release 8.5.6",
          prerelease: true,
          publishedAt: "2026-12-08T10:42:22Z",
          url: "https://github.com/owner/app/releases/tag/8.5.6",
        },
        {
          tag: "8.5.2",
          name: "Release 8.5.2",
          prerelease: false,
          publishedAt: "2026-12-08T10:42:22Z",
          url: "https://github.com/owner/app/releases/tag/8.5.2",
        },
      ],
    });
    const [request] = github.requests;
    expect(request?.url).toBe(
      "https://api.github.com/repos/owner/app/releases?per_page=100",
    );
    expect(request?.headers).toMatchObject({
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "ReleaseCalendar",
    });
    expect(request?.headers).not.toHaveProperty("authorization");
  });

  it("sends the configured token only for its own application", async () => {
    await client.listReleases("private-app");

    expect(github.requests[0]?.headers.authorization).toBe(
      "Bearer secret-token",
    );
  });

  it("skips drafts, malformed items and tags that cannot be used in a URL", async () => {
    github.handler = () =>
      json([
        rawRelease("1.0.0"),
        rawRelease("0.9.0", { draft: true }),
        rawRelease("bad/tag"),
        { tag_name: 42 },
        "not an object",
      ]);

    const result = await client.listReleases("public-app");

    expect(result.ok && result.value.map((r) => r.tag)).toEqual(["1.0.0"]);
  });

  it("keeps a release whose publication date is malformed, without the date", async () => {
    github.handler = () =>
      json([rawRelease("1.0.0", { published_at: "yesterday" })]);

    const result = await client.listReleases("public-app");

    expect(result.ok && result.value[0]?.publishedAt).toBeNull();
  });

  it("reads the notes of one release, encoding the tag in the URL", async () => {
    const result = await client.getRelease("public-app", "1.2.0+build");

    expect(result).toEqual({
      ok: true,
      value: {
        tag: "1.2.0+build",
        name: "Release 1.2.0+build",
        notes: "Notes for 1.2.0+build",
        url: "https://github.com/owner/app/releases/tag/1.2.0+build",
      },
    });
    expect(github.requests[0]?.url).toBe(
      "https://api.github.com/repos/owner/app/releases/tags/1.2.0%2Bbuild",
    );
  });

  it("treats a draft release as not found", async () => {
    github.handler = () => json(rawRelease("1.0.0", { draft: true }));

    expect(await client.getRelease("public-app", "1.0.0")).toEqual({
      ok: false,
      error: { kind: "not_found" },
    });
  });

  describe("cache", () => {
    it("answers repeated requests from the cache for 5 minutes", async () => {
      await client.listReleases("public-app");
      await client.listReleases("public-app");
      await client.getRelease("public-app", "1.2.0");
      await client.getRelease("public-app", "1.2.0");
      expect(github.requests).toHaveLength(2);

      nowMs += 5 * 60 * 1000 + 1;
      await client.listReleases("public-app");
      expect(github.requests).toHaveLength(3);
    });

    it("does not cache failures", async () => {
      github.handler = () => json({ message: "Server Error" }, 500);
      await client.listReleases("public-app");
      github.handler = () => json([rawRelease("1.0.0")]);

      const result = await client.listReleases("public-app");

      expect(result.ok).toBe(true);
      expect(github.requests).toHaveLength(2);
    });
  });

  describe("failures", () => {
    it("reports a missing repository or tag as not found", async () => {
      github.handler = () => json({ message: "Not Found" }, 404);

      expect(await client.listReleases("public-app")).toEqual({
        ok: false,
        error: { kind: "not_found" },
      });
    });

    it("reports an unknown application as not found without calling GitHub", async () => {
      expect(await client.listReleases("nope")).toEqual({
        ok: false,
        error: { kind: "not_found" },
      });
      expect(github.requests).toHaveLength(0);
    });

    it("recognises 429 with Retry-After", async () => {
      github.handler = () => json({}, 429, { "retry-after": "120" });

      expect(await client.listReleases("public-app")).toEqual({
        ok: false,
        error: { kind: "rate_limited", retryAfterSeconds: 120 },
      });
    });

    it("recognises 403 with no requests remaining, using x-ratelimit-reset", async () => {
      github.handler = () =>
        json({ message: "API rate limit exceeded" }, 403, {
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": String(nowMs / 1000 + 300),
        });

      expect(await client.listReleases("public-app")).toEqual({
        ok: false,
        error: { kind: "rate_limited", retryAfterSeconds: 300 },
      });
    });

    it("treats another 403 as unavailable", async () => {
      github.handler = () =>
        json({ message: "Forbidden" }, 403, { "x-ratelimit-remaining": "10" });

      expect(await client.listReleases("public-app")).toEqual({
        ok: false,
        error: { kind: "unavailable", reason: "HTTP 403" },
      });
    });

    it.each([
      ["a timeout", () => new Promise<Response>(() => undefined), "timeout"],
      [
        "a network error",
        () => Promise.reject(new TypeError("fetch failed")),
        "network error",
      ],
      [
        "a body that is not JSON",
        () => Promise.resolve(new Response("<html>", { status: 200 })),
        "response is not JSON",
      ],
      [
        "a list that is not an array",
        () => Promise.resolve(json({ releases: [] })),
        "release list is not an array",
      ],
    ])("reports %s as unavailable", async (_name, handler, reason) => {
      // The fake ignores the abort signal for the timeout case; race it like fetch would.
      github.handler = handler;
      const client = new GithubClient(APPLICATIONS, {
        fetch: (input, init) =>
          Promise.race([
            github.fetch(input, init),
            new Promise<Response>((_resolve, reject) => {
              const signal = init?.signal;
              signal?.addEventListener("abort", () => {
                const reason: unknown = signal.reason;
                reject(reason instanceof Error ? reason : new Error("aborted"));
              });
            }),
          ]),
        timeoutMs: 20,
      });

      expect(await client.listReleases("public-app")).toEqual({
        ok: false,
        error: { kind: "unavailable", reason },
      });
    });

    it("reports a release with an unexpected format as unavailable", async () => {
      github.handler = () => json({ tag_name: "1.0.0" });

      expect(await client.getRelease("public-app", "1.0.0")).toEqual({
        ok: false,
        error: {
          kind: "unavailable",
          reason: "release has an unexpected format",
        },
      });
    });
  });
});
