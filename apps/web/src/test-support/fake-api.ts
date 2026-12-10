import type {
  ClientConfig,
  CurrentUser,
  ReleaseDetail,
  ReleaseSummary,
  UserOption,
} from "@releasecalendar/shared";

// A stand-in for the API in component tests: `fetch` is replaced by `FakeApi.fetch`, which
// answers from registered handlers and records every request.

export interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly search: URLSearchParams;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
}

export interface FakeResponse {
  readonly status?: number;
  readonly body?: unknown;
  /** Simulates a network failure: `fetch` rejects. */
  readonly networkError?: boolean;
}

type Handler = (
  request: RecordedRequest,
) => FakeResponse | Promise<FakeResponse>;

export class FakeApi {
  readonly requests: RecordedRequest[] = [];
  readonly #handlers = new Map<string, Handler>();

  /** Answers `method path` (path without query) with a fixed response or a handler. */
  on(method: string, path: string, response: FakeResponse | Handler): this {
    this.#handlers.set(
      `${method} ${path}`,
      typeof response === "function" ? response : () => response,
    );
    return this;
  }

  /** Requests made to `method path`. */
  calls(method: string, path: string): RecordedRequest[] {
    return this.requests.filter(
      (request) => request.method === method && request.path === path,
    );
  }

  readonly fetch = async (
    input: RequestInfo | URL,
    init: RequestInit = {},
  ): Promise<Response> => {
    const url = new URL(
      input instanceof Request ? input.url : String(input),
      "http://localhost",
    );
    const method = init.method ?? "GET";
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => {
      headers[key] = value;
    });
    const request: RecordedRequest = {
      method,
      path: url.pathname,
      search: url.searchParams,
      headers,
      body:
        typeof init.body === "string"
          ? (JSON.parse(init.body) as unknown)
          : undefined,
    };
    this.requests.push(request);

    const handler = this.#handlers.get(`${method} ${url.pathname}`);
    const response: FakeResponse = handler
      ? await handler(request)
      : { status: 404, body: { error: "not_found", message: "No handler" } };
    if (response.networkError === true) {
      throw new TypeError("Failed to fetch");
    }
    const status = response.status ?? 200;
    return new Response(
      status === 204 || response.body === undefined
        ? null
        : JSON.stringify(response.body),
      { status, headers: { "content-type": "application/json" } },
    );
  };
}

export const CONFIG: ClientConfig = {
  applications: [
    { key: "myconext", label: "OpenConext myconext" },
    { key: "invite", label: "OpenConext invite" },
  ],
  environments: [
    { key: "test", label: "Test", production: false, rank: 1 },
    { key: "acc", label: "Acceptance", production: false, rank: 2 },
    {
      key: "prodblauw",
      label: "Prod blauw",
      production: true,
      rank: 3,
      color: "#1d4ed8",
    },
    {
      key: "prodrood",
      label: "Prod rood",
      production: true,
      rank: 4,
      color: "#dc2626",
    },
  ],
  defaultEnvironments: ["test", "acc", "prodblauw", "prodrood"],
  fallbackColor: "#9ca3af",
};

export const ME: CurrentUser = {
  sub: "user-1",
  displayName: "Ada Lovelace",
  preferredUsername: "ada",
  nickname: null,
  name: "Ada Lovelace",
  email: "ada@example.org",
  csrfToken: "csrf-token-1",
};

export const USERS: UserOption[] = [
  { sub: "user-1", displayName: "Ada Lovelace" },
  { sub: "user-2", displayName: "Grace Hopper" },
];

export function summary(
  overrides: Partial<ReleaseSummary> = {},
): ReleaseSummary {
  return {
    id: 12,
    application: "myconext",
    releaseType: "app",
    releaseNr: 41,
    version: "8.5.6",
    description: "Login fixes",
    responsible: "user-2",
    updatedAt: "2026-12-01T10:00:00.000Z",
    status: "acc",
    progress: 0.5,
    behind: false,
    complete: false,
    productionDate: "2026-12-16",
    overlapDates: [],
    ...overrides,
  };
}

export function detail(overrides: Partial<ReleaseDetail> = {}): ReleaseDetail {
  return {
    id: 12,
    application: "myconext",
    releaseType: "app",
    releaseNr: 41,
    version: "8.5.6",
    previousVersion: "8.5.5",
    description: "Login fixes",
    deployTag: "41",
    environmentsTag: "41",
    changes: "## Fixes\n\n- login",
    deploymentSteps: "1. Deploy\n\n```sh\nmake deploy\n```",
    rollbackInfo: "Redeploy 8.5.5",
    responsible: "user-2",
    createdAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    environments: [
      {
        id: 1,
        environment: "test",
        plannedDate: "2026-12-02",
        installed: true,
        sortOrder: 0,
      },
      {
        id: 2,
        environment: "acc",
        plannedDate: "2026-12-09",
        installed: true,
        sortOrder: 1,
      },
      {
        id: 3,
        environment: "prodblauw",
        plannedDate: "2026-12-16",
        installed: false,
        sortOrder: 2,
      },
      {
        id: 4,
        environment: "prodrood",
        plannedDate: "2026-12-16",
        installed: false,
        sortOrder: 3,
      },
    ],
    status: "acc",
    progress: 0.5,
    behind: false,
    complete: false,
    productionDate: "2026-12-16",
    overlapDates: [],
    ...overrides,
  };
}

/** A FakeApi with a logged-in user and the reference data most pages need. */
export function loggedInApi(): FakeApi {
  return new FakeApi()
    .on("GET", "/api/auth/me", { body: ME })
    .on("GET", "/api/config", { body: CONFIG })
    .on("GET", "/api/users", { body: USERS });
}

export function loggedOutApi(): FakeApi {
  return new FakeApi().on("GET", "/api/auth/me", {
    status: 401,
    body: { error: "unauthorized" },
  });
}
