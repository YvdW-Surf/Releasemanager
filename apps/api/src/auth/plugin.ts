import fastifyCookie from "@fastify/cookie";
import fastifyCsrf from "@fastify/csrf-protection";
import fastifyRateLimit from "@fastify/rate-limit";
import fastifySession from "@fastify/session";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { SessionSettings } from "../config/schema.ts";
import type { DatabaseConnection } from "../db/client.ts";
import { SqliteSessionStore } from "./session-store.ts";
import "./session-types.ts";

export const SESSION_COOKIE = "releasecalendar.sid";
export const CSRF_HEADER = "x-csrf-token";

/** Paths that work without a session (specification, API). Everything else is denied. */
const PUBLIC_PREFIXES = ["/api/auth/", "/api/public/"];
const PUBLIC_PATHS = new Set(["/api/health"]);

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Registers sessions, CSRF protection, rate limiting and the access guard (ADR-0014).
 * Must be registered before the routes.
 */
export async function registerAuth(
  app: FastifyInstance,
  settings: SessionSettings,
  database: DatabaseConnection,
): Promise<void> {
  const store = new SqliteSessionStore(database.db, settings.maxAgeMs);

  await app.register(fastifyCookie);
  await app.register(fastifySession, {
    secret: settings.secret,
    cookieName: SESSION_COOKIE,
    store,
    // Only create a session when there is something to keep (a login in progress).
    saveUninitialized: false,
    // Sliding expiry: every request with a session extends it.
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: settings.secureCookie,
      sameSite: "lax",
      path: "/",
      maxAge: settings.maxAgeMs,
    },
  });
  await app.register(fastifyCsrf, {
    sessionPlugin: "@fastify/session",
    getToken: (request: FastifyRequest) => {
      const value = request.headers[CSRF_HEADER];
      return typeof value === "string" ? value : undefined;
    },
  });
  // Limits are set per route (config.rateLimit); nothing is limited by default.
  await app.register(fastifyRateLimit, { global: false });

  // Default-deny: every /api path needs a logged-in user unless it is public.
  app.addHook("preHandler", async (request, reply) => {
    const path = routePath(request);
    if (!path.startsWith("/api/") || isPublic(path)) {
      return;
    }
    if (request.session.user === undefined) {
      return reply.code(401).send({ error: "unauthorized" });
    }
  });

  // Every state-changing request needs the session's CSRF token in the x-csrf-token header.
  app.addHook("preHandler", (request, reply, done) => {
    if (!STATE_CHANGING_METHODS.has(request.method)) {
      done();
      return;
    }
    app.csrfProtection(request, reply, done);
  });

  const cleanup = setInterval(() => {
    try {
      const removed = store.deleteExpired();
      app.log.debug({ removed }, "Expired sessions removed");
    } catch (error) {
      app.log.error({ err: error }, "Removing expired sessions failed");
    }
  }, CLEANUP_INTERVAL_MS);
  cleanup.unref();
  app.addHook("onClose", () => {
    clearInterval(cleanup);
  });
}

/** The matched route pattern, or the path without query string for unmatched requests. */
function routePath(request: FastifyRequest): string {
  return request.routeOptions.url ?? request.url.split("?", 1)[0] ?? "";
}

function isPublic(path: string): boolean {
  return (
    PUBLIC_PATHS.has(path) ||
    PUBLIC_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}
