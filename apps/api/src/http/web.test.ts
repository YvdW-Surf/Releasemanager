import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../app.ts";
import { IN_MEMORY, openDatabase } from "../db/client.ts";
import { loggedInApp } from "../test-support/app.ts";
import {
  DEV_ENV,
  TEST_ISSUER,
  TEST_TEMPLATES,
  testConfig,
} from "../test-support/config.ts";
import { contentSecurityPolicy, findWebRoot } from "./web.ts";

const INDEX_HTML = '<!doctype html><div id="root"></div>';

let webRoot: string;

beforeAll(() => {
  webRoot = mkdtempSync(join(tmpdir(), "releasecalendar-web-"));
  writeFileSync(join(webRoot, "index.html"), INDEX_HTML);
  mkdirSync(join(webRoot, "assets"));
  writeFileSync(join(webRoot, "assets", "index-abc123.js"), "export {};");
  writeFileSync(join(webRoot, "favicon.svg"), "<svg/>");
});

afterAll(() => {
  rmSync(webRoot, { recursive: true, force: true });
});

async function anonymousApp(options: { webRoot?: string; dev?: boolean } = {}) {
  const database = openDatabase(IN_MEMORY);
  const app = await buildApp({
    config: options.dev === true ? testConfig(DEV_ENV) : testConfig(),
    database,
    templates: TEST_TEMPLATES,
    logger: false,
    ...(options.webRoot === undefined ? {} : { webRoot: options.webRoot }),
  });
  return {
    app,
    close: async () => {
      await app.close();
      database.close();
    },
  };
}

describe("security headers", () => {
  it("sends the specification's CSP, with the OIDC provider in form-action", async () => {
    const { app, close } = await anonymousApp({ webRoot });
    const response = await app.inject({ method: "GET", url: "/api/health" });
    await close();

    expect(response.headers["content-security-policy"]).toBe(
      "default-src 'self';script-src 'self';script-src-attr 'none';style-src 'self';" +
        "connect-src 'self';img-src 'self' data:;font-src 'self';object-src 'none';" +
        `base-uri 'self';frame-ancestors 'none';form-action 'self' ${TEST_ISSUER};` +
        "upgrade-insecure-requests",
    );
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["strict-transport-security"]).toBeDefined();
  });

  it("does not upgrade to HTTPS or send HSTS in development", async () => {
    const { app, close } = await anonymousApp({ dev: true });
    const response = await app.inject({ method: "GET", url: "/api/health" });
    await close();

    const csp = String(response.headers["content-security-policy"]);
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(csp).toMatch(/form-action 'self'(;|$)/);
    expect(response.headers["strict-transport-security"]).toBeUndefined();
  });

  it("never allows inline scripts or styles", () => {
    const directives = contentSecurityPolicy(testConfig());
    expect(JSON.stringify(directives)).not.toContain("unsafe");
  });
});

describe("serving the SPA", () => {
  it("serves files, and index.html for client-side routes", async () => {
    const { app, close } = await anonymousApp({ webRoot });

    const root = await app.inject({ method: "GET", url: "/" });
    const deepLink = await app.inject({
      method: "GET",
      url: "/releases/12?tab=x",
    });
    const asset = await app.inject({
      method: "GET",
      url: "/assets/index-abc123.js",
    });
    const favicon = await app.inject({ method: "GET", url: "/favicon.svg" });
    await close();

    for (const page of [root, deepLink]) {
      expect(page.statusCode).toBe(200);
      expect(page.body).toBe(INDEX_HTML);
      expect(page.headers["content-type"]).toContain("text/html");
      expect(page.headers["cache-control"]).toBe("no-cache");
    }
    expect(asset.statusCode).toBe(200);
    expect(asset.headers["cache-control"]).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(favicon.headers["cache-control"]).toBe("no-cache");
  });

  it("keeps /api answers: 401 without a session, JSON 404 with one", async () => {
    const anonymous = await anonymousApp({ webRoot });
    const unauthenticated = await anonymous.app.inject({
      method: "GET",
      url: "/api/nope",
    });
    await anonymous.close();

    const { request, close } = await loggedInApp({ webRoot });
    const unknown = await request({ method: "GET", url: "/api/nope" });
    const post = await request({ method: "POST", url: "/releases/12" });
    await close();

    expect(unauthenticated.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({
      error: "not_found",
      message: "Not found",
    });
    expect(post.statusCode).toBe(404);
  });

  it("does not serve files outside the build folder", async () => {
    const { app, close } = await anonymousApp({ webRoot });
    const response = await app.inject({
      method: "GET",
      url: "/assets/..%2f..%2fetc%2fpasswd",
    });
    await close();

    // Unknown paths get the SPA, never a file from elsewhere.
    expect(response.body).toBe(INDEX_HTML);
  });

  it("serves only /api without a build", async () => {
    const { app, close } = await anonymousApp();
    const response = await app.inject({ method: "GET", url: "/" });
    await close();

    expect(response.statusCode).toBe(404);
    expect(findWebRoot(join(webRoot, "missing"))).toBeUndefined();
    expect(findWebRoot(webRoot)).toBe(webRoot);
  });
});
