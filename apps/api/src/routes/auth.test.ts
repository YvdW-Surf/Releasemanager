import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { createOidcClient } from "../auth/oidc.ts";
import { CSRF_HEADER, SESSION_COOKIE } from "../auth/plugin.ts";
import type { ConfigEnvironment } from "../config/load.ts";
import {
  type DatabaseConnection,
  IN_MEMORY,
  openDatabase,
} from "../db/client.ts";
import { sessions, users } from "../db/schema.ts";
import {
  DEV_ENV,
  TEST_ENV,
  TEST_TEMPLATES,
  testConfig,
} from "../test-support/config.ts";
import { FakeOidcProvider } from "../test-support/fake-oidc-provider.ts";

/** Requests as they arrive through a TLS-terminating reverse proxy. */
const VIA_HTTPS_PROXY = { "x-forwarded-proto": "https" };

interface TestApp {
  readonly app: FastifyInstance;
  readonly database: DatabaseConnection;
  readonly provider: FakeOidcProvider;
}

let current: TestApp | undefined;

afterEach(async () => {
  if (current !== undefined) {
    await current.app.close();
    current.database.close();
    current = undefined;
  }
});

async function setup(env: ConfigEnvironment, extraYaml = ""): Promise<TestApp> {
  const config = testConfig(env, extraYaml);
  const database = openDatabase(IN_MEMORY);
  const provider = new FakeOidcProvider();
  const app = await buildApp({
    config,
    database,
    templates: TEST_TEMPLATES,
    logger: false,
    ...(config.auth.mode === "oidc"
      ? { oidc: createOidcClient(config.auth.oidc, { fetch: provider.fetch }) }
      : {}),
  });
  // Stand-ins for the protected routes of later phases.
  app.get("/api/protected", () => ({ ok: true }));
  app.post("/api/protected", () => ({ ok: true }));
  current = { app, database, provider };
  return current;
}

function sessionCookie(response: LightMyRequestResponse) {
  return response.cookies.find((cookie) => cookie.name === SESSION_COOKIE);
}

function requireSessionCookie(response: LightMyRequestResponse): string {
  const cookie = sessionCookie(response);
  if (cookie === undefined) {
    throw new Error(`No ${SESSION_COOKIE} cookie in the response`);
  }
  return cookie.value;
}

describe("access guard", () => {
  it("denies /api paths without a session and allows the public ones", async () => {
    const { app } = await setup(DEV_ENV);

    const denied = await app.inject({ method: "GET", url: "/api/protected" });
    expect(denied.statusCode).toBe(401);
    expect(denied.json()).toEqual({ error: "unauthorized" });

    const health = await app.inject({ method: "GET", url: "/api/health" });
    expect(health.statusCode).toBe(200);
  });

  it("denies unknown /api paths instead of revealing they do not exist", async () => {
    const { app } = await setup(DEV_ENV);

    const response = await app.inject({ method: "GET", url: "/api/unknown" });

    expect(response.statusCode).toBe(401);
  });
});

describe("development login (AUTH_MODE=dev)", () => {
  async function devLogin(app: FastifyInstance): Promise<string> {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/login",
    });
    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe("/");
    return requireSessionCookie(response);
  }

  async function csrfToken(
    app: FastifyInstance,
    cookie: string,
  ): Promise<string> {
    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { [SESSION_COOKIE]: cookie },
    });
    const body: unknown = me.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("csrfToken" in body) ||
      typeof body.csrfToken !== "string"
    ) {
      throw new Error("No CSRF token in /api/auth/me");
    }
    return body.csrfToken;
  }

  it("logs in as the fixed developer with an HttpOnly, SameSite=Lax cookie without Secure", async () => {
    const { app, database } = await setup(DEV_ENV);

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/login",
    });

    expect(sessionCookie(response)).toMatchObject({
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
    });
    expect(sessionCookie(response)?.secure).toBeUndefined();
    expect(database.db.select({ sub: users.sub }).from(users).all()).toEqual([
      { sub: "dev-user" },
    ]);
  });

  it("returns the current user without tokens", async () => {
    const { app } = await setup(DEV_ENV);
    const cookie = await devLogin(app);

    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { [SESSION_COOKIE]: cookie },
    });

    expect(me.statusCode).toBe(200);
    expect(me.json()).toEqual({
      sub: "dev-user",
      displayName: "developer",
      preferredUsername: "developer",
      nickname: null,
      name: "Local Developer",
      email: "developer@localhost",
      csrfToken: expect.any(String) as unknown,
    });
  });

  it("returns 401 from /api/auth/me without a session", async () => {
    const { app } = await setup(DEV_ENV);

    const me = await app.inject({ method: "GET", url: "/api/auth/me" });

    expect(me.statusCode).toBe(401);
  });

  it("allows protected reads with a session", async () => {
    const { app } = await setup(DEV_ENV);
    const cookie = await devLogin(app);

    const response = await app.inject({
      method: "GET",
      url: "/api/protected",
      cookies: { [SESSION_COOKIE]: cookie },
    });

    expect(response.statusCode).toBe(200);
  });

  it("requires the CSRF token for state-changing requests", async () => {
    const { app } = await setup(DEV_ENV);
    const cookie = await devLogin(app);
    const token = await csrfToken(app, cookie);

    const without = await app.inject({
      method: "POST",
      url: "/api/protected",
      cookies: { [SESSION_COOKIE]: cookie },
    });
    const wrong = await app.inject({
      method: "POST",
      url: "/api/protected",
      cookies: { [SESSION_COOKIE]: cookie },
      headers: { [CSRF_HEADER]: "forged" },
    });
    const valid = await app.inject({
      method: "POST",
      url: "/api/protected",
      cookies: { [SESSION_COOKIE]: cookie },
      headers: { [CSRF_HEADER]: token },
    });

    expect(without.statusCode).toBe(403);
    expect(wrong.statusCode).toBe(403);
    expect(valid.statusCode).toBe(200);
  });

  it("logs out with a CSRF token and ends the session", async () => {
    const { app } = await setup(DEV_ENV);
    const cookie = await devLogin(app);
    const token = await csrfToken(app, cookie);

    const withoutToken = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      cookies: { [SESSION_COOKIE]: cookie },
    });
    expect(withoutToken.statusCode).toBe(403);

    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      cookies: { [SESSION_COOKIE]: cookie },
      headers: { [CSRF_HEADER]: token },
    });
    expect(logout.statusCode).toBe(204);

    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      cookies: { [SESSION_COOKIE]: cookie },
    });
    expect(me.statusCode).toBe(401);
  });

  it("has no OIDC callback", async () => {
    const { app } = await setup(DEV_ENV);

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/callback?code=x&state=y",
    });

    expect(response.statusCode).toBe(404);
  });
});

describe("OIDC login behind a TLS proxy", () => {
  const TRUST_PROXY = "server: { trustProxy: true }\n";

  async function startLogin(app: FastifyInstance) {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/login",
      headers: VIA_HTTPS_PROXY,
    });
    expect(response.statusCode).toBe(302);
    return {
      location: String(response.headers.location),
      cookie: requireSessionCookie(response),
      response,
    };
  }

  it("logs in, renews the session ID and keeps tokens on the server", async () => {
    const { app, database, provider } = await setup(TEST_ENV, TRUST_PROXY);
    const login = await startLogin(app);

    expect(login.location.startsWith(`${provider.issuer}/authorize?`)).toBe(
      true,
    );
    expect(sessionCookie(login.response)).toMatchObject({
      secure: true,
      httpOnly: true,
      sameSite: "Lax",
    });

    // @fastify/session v11 keeps the store key and rotates a signed generation ID on
    // regenerate(); a cookie with an old generation no longer finds the session.
    const generations = () =>
      database.db
        .select({ data: sessions.data })
        .from(sessions)
        .all()
        .map((row) => {
          const parsed = JSON.parse(row.data) as {
            __fastifySessionMetadata?: { generation?: string };
          };
          return parsed.__fastifySessionMetadata?.generation;
        });
    const beforeLogin = generations();
    expect(beforeLogin).toHaveLength(1);

    const callback = await app.inject({
      method: "GET",
      url: `/api/auth/callback?${provider.authorize(login.location)}`,
      headers: VIA_HTTPS_PROXY,
      cookies: { [SESSION_COOKIE]: login.cookie },
    });
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe("/");
    const cookie = requireSessionCookie(callback);
    expect(cookie).not.toBe(login.cookie);
    const afterLogin = generations();
    expect(afterLogin).toHaveLength(1);
    expect(afterLogin[0]).toBeDefined();
    expect(afterLogin[0]).not.toBe(beforeLogin[0]);

    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: VIA_HTTPS_PROXY,
      cookies: { [SESSION_COOKIE]: cookie },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      sub: "urn:collab:person:example.org:jdoe",
      displayName: "jdoe",
    });
    expect(me.body).not.toContain("test-access-token");

    // The tokens are kept server-side only.
    const stored = database.db
      .select({ data: sessions.data })
      .from(sessions)
      .all();
    expect(stored[0]?.data).toContain("test-access-token");

    // The session from before the login no longer exists.
    const old = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: VIA_HTTPS_PROXY,
      cookies: { [SESSION_COOKIE]: login.cookie },
    });
    expect(old.statusCode).toBe(401);
  });

  it("redirects to the failure page when the ID token is refused", async () => {
    const { app, provider } = await setup(TEST_ENV, TRUST_PROXY);
    const login = await startLogin(app);
    provider.signingMode = "none";

    const callback = await app.inject({
      method: "GET",
      url: `/api/auth/callback?${provider.authorize(login.location)}`,
      headers: VIA_HTTPS_PROXY,
      cookies: { [SESSION_COOKIE]: login.cookie },
    });

    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe("/?login=failed");
    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: VIA_HTTPS_PROXY,
      cookies: { [SESSION_COOKIE]: login.cookie },
    });
    expect(me.statusCode).toBe(401);
  });

  it("redirects to the failure page when no login is in progress", async () => {
    const { app } = await setup(TEST_ENV, TRUST_PROXY);

    const callback = await app.inject({
      method: "GET",
      url: "/api/auth/callback?code=test-code&state=guess",
      headers: VIA_HTTPS_PROXY,
    });

    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe("/?login=failed");
  });

  it("does not send the Secure cookie over plain HTTP", async () => {
    const { app } = await setup(TEST_ENV);

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/login",
    });

    expect(response.statusCode).toBe(302);
    expect(sessionCookie(response)).toBeUndefined();
  });

  it("ignores X-Forwarded-Proto when the proxy is not trusted (Q18)", async () => {
    const { app } = await setup(TEST_ENV);

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/login",
      headers: VIA_HTTPS_PROXY,
    });

    expect(sessionCookie(response)).toBeUndefined();
  });
});

describe("rate limiting", () => {
  it("allows 20 requests per minute on /api/auth/*", async () => {
    const { app } = await setup(DEV_ENV);

    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1) {
      const response = await app.inject({ method: "GET", url: "/api/auth/me" });
      statuses.push(response.statusCode);
    }

    expect(statuses.slice(0, 20).every((status) => status === 401)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});
