/** A GitHub release object as the GitHub REST API returns it (the fields we read, plus noise). */
export function rawRelease(
  tag: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: 1,
    tag_name: tag,
    name: `Release ${tag}`,
    draft: false,
    prerelease: false,
    published_at: "2026-12-08T10:42:22Z",
    html_url: `https://github.com/owner/app/releases/tag/${tag}`,
    body: `Notes for ${tag}`,
    author: { login: "someone" },
    ...overrides,
  };
}

export interface RecordedRequest {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
}

type Handler = (url: URL) => Response | Promise<Response>;

/**
 * Stands in for `fetch` towards api.github.com. Tests set `handler`; every request is recorded.
 * Default: release list ["1.2.0", "1.1.0"] and 404 for anything else.
 */
export class FakeGithub {
  readonly requests: RecordedRequest[] = [];
  handler: Handler = (url) => {
    if (url.pathname.endsWith("/releases")) {
      return json([rawRelease("1.2.0"), rawRelease("1.1.0")]);
    }
    const tag = /\/releases\/tags\/(.+)$/.exec(url.pathname)?.[1];
    return tag === undefined
      ? json({ message: "Not Found" }, 404)
      : json(rawRelease(decodeURIComponent(tag)));
  };

  readonly fetch: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    this.requests.push({ url: url.href, headers });
    return this.handler(url);
  };
}

export function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}
