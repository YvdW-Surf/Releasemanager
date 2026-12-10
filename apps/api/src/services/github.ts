import {
  type GithubRelease,
  type GithubReleaseNotes,
  githubTagSchema,
} from "@releasecalendar/shared";
import { z } from "zod";
import type { AppConfig } from "../config/schema.ts";

// GitHub releases proxy (specification, "GitHub Integration"; INTEGRATION-ARCHITECTURE.md).
// All calls go through the API so tokens stay on the server. Responses are untrusted: they are
// validated with Zod and mapped to the application's own models.

const GITHUB_API = "https://api.github.com";
/** One page of the most recent releases. */
const RELEASES_PER_PAGE = 100;
const DEFAULT_TIMEOUT_MS = 10_000;
/** Specification: cache responses for a short time to stay within GitHub's rate limits. */
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_RETRY_AFTER_SECONDS = 60;

/** The fields we use from GitHub's release object; other fields are ignored. */
const rawReleaseSchema = z.object({
  tag_name: z.string(),
  name: z.string().nullable(),
  draft: z.boolean(),
  prerelease: z.boolean(),
  published_at: z.string().nullable(),
  html_url: z.url(),
  body: z.string().nullable().optional(),
});
type RawRelease = z.infer<typeof rawReleaseSchema>;

export type GithubError =
  | { readonly kind: "not_found" }
  | { readonly kind: "rate_limited"; readonly retryAfterSeconds: number }
  /** `reason` is for the log only: it never contains a token. */
  | { readonly kind: "unavailable"; readonly reason: string };

export type GithubResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: GithubError };

export interface GithubClientOptions {
  readonly fetch?: typeof fetch;
  /** Clock in milliseconds, for the cache. */
  readonly now?: () => number;
  readonly timeoutMs?: number;
  readonly cacheTtlMs?: number;
}

type Application = AppConfig["applications"][number];

/**
 * Reads releases of the configured repositories. Successful results are cached in memory per
 * application (list) and per application and tag (notes); failures are not cached.
 */
export class GithubClient {
  readonly #applications: ReadonlyMap<string, Application>;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #timeoutMs: number;
  readonly #cacheTtlMs: number;
  readonly #cache = new Map<string, { expires: number; value: unknown }>();

  constructor(
    applications: readonly Application[],
    options: GithubClientOptions = {},
  ) {
    this.#applications = new Map(applications.map((app) => [app.key, app]));
    this.#fetch = options.fetch ?? fetch;
    this.#now = options.now ?? Date.now;
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.#cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  }

  hasApplication(key: string): boolean {
    return this.#applications.has(key);
  }

  /** The most recent releases, newest first; drafts and unusable tags are left out. */
  async listReleases(
    application: string,
  ): Promise<GithubResult<GithubRelease[]>> {
    return this.#cached<GithubRelease[]>(`list:${application}`, async () => {
      const response = await this.#get(
        application,
        `/releases?per_page=${String(RELEASES_PER_PAGE)}`,
      );
      if (!response.ok) {
        return response;
      }
      const parsed = z.array(z.unknown()).safeParse(response.value);
      if (!parsed.success) {
        return unavailable("release list is not an array");
      }
      // Items that do not match are skipped, so one odd release does not hide the others.
      const releases = parsed.data.flatMap((item) => {
        const release = rawReleaseSchema.safeParse(item);
        return release.success && usable(release.data)
          ? [toRelease(release.data)]
          : [];
      });
      return { ok: true, value: releases };
    });
  }

  /** One release with its notes, by tag. */
  async getRelease(
    application: string,
    tag: string,
  ): Promise<GithubResult<GithubReleaseNotes>> {
    return this.#cached<GithubReleaseNotes>(
      `tag:${application}:${tag}`,
      async () => {
        const response = await this.#get(
          application,
          `/releases/tags/${encodeURIComponent(tag)}`,
        );
        if (!response.ok) {
          return response;
        }
        const release = rawReleaseSchema.safeParse(response.value);
        if (!release.success) {
          return unavailable("release has an unexpected format");
        }
        if (!usable(release.data)) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return {
          ok: true,
          value: {
            tag: release.data.tag_name,
            name: release.data.name,
            notes: release.data.body ?? null,
            url: release.data.html_url,
          },
        };
      },
    );
  }

  async #cached<T>(
    key: string,
    load: () => Promise<GithubResult<T>>,
  ): Promise<GithubResult<T>> {
    const hit = this.#cache.get(key);
    if (hit !== undefined && hit.expires > this.#now()) {
      return { ok: true, value: hit.value as T };
    }
    this.#cache.delete(key);

    const result = await load();
    if (result.ok) {
      this.#cache.set(key, {
        expires: this.#now() + this.#cacheTtlMs,
        value: result.value,
      });
    }
    return result;
  }

  async #get(
    application: string,
    path: string,
  ): Promise<GithubResult<unknown>> {
    const app = this.#applications.get(application);
    if (app === undefined) {
      return { ok: false, error: { kind: "not_found" } };
    }
    const headers: Record<string, string> = {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "ReleaseCalendar",
    };
    if (app.github.token !== undefined) {
      headers.authorization = `Bearer ${app.github.token}`;
    }

    let response: Response;
    try {
      response = await this.#fetch(
        `${GITHUB_API}/repos/${app.github.repository}${path}`,
        { headers, signal: AbortSignal.timeout(this.#timeoutMs) },
      );
    } catch (error) {
      return unavailable(
        error instanceof Error && error.name === "TimeoutError"
          ? "timeout"
          : "network error",
      );
    }

    if (response.status === 404) {
      return { ok: false, error: { kind: "not_found" } };
    }
    if (isRateLimited(response)) {
      return {
        ok: false,
        error: {
          kind: "rate_limited",
          retryAfterSeconds: retryAfter(response, this.#now()),
        },
      };
    }
    if (!response.ok) {
      return unavailable(`HTTP ${String(response.status)}`);
    }
    try {
      const body: unknown = await response.json();
      return { ok: true, value: body };
    } catch {
      return unavailable("response is not JSON");
    }
  }
}

function unavailable(reason: string): GithubResult<never> {
  return { ok: false, error: { kind: "unavailable", reason } };
}

/** Drafts are never offered; tags we cannot put in a URL are skipped. */
function usable(release: RawRelease): boolean {
  return !release.draft && githubTagSchema.safeParse(release.tag_name).success;
}

function toRelease(release: RawRelease): GithubRelease {
  const published =
    release.published_at !== null &&
    z.iso.datetime({ offset: true }).safeParse(release.published_at).success
      ? release.published_at
      : null;
  return {
    tag: release.tag_name,
    name: release.name,
    prerelease: release.prerelease,
    publishedAt: published,
    url: release.html_url,
  };
}

/** GitHub signals rate limiting with 429, or 403 with no requests remaining. */
function isRateLimited(response: Response): boolean {
  return (
    response.status === 429 ||
    (response.status === 403 &&
      response.headers.get("x-ratelimit-remaining") === "0")
  );
}

/** Seconds until a retry makes sense: Retry-After, else x-ratelimit-reset, else 60. */
function retryAfter(response: Response, nowMs: number): number {
  const retry = Number(response.headers.get("retry-after"));
  if (Number.isInteger(retry) && retry > 0) {
    return retry;
  }
  const reset = Number(response.headers.get("x-ratelimit-reset"));
  if (Number.isInteger(reset) && reset > 0) {
    return Math.max(1, Math.ceil(reset - nowMs / 1000));
  }
  return DEFAULT_RETRY_AFTER_SECONDS;
}
