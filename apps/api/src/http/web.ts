import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fastifyHelmet from "@fastify/helmet";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config/schema.ts";

// Security headers for every response, and the built SPA for every path outside /api
// (ADR-0009, SECURITY-ARCHITECTURE).

/** `apps/web/dist`, where `npm run build` puts the SPA (same layout in the Docker image). */
export const DEFAULT_WEB_ROOT = fileURLToPath(
  new URL("../../../web/dist", import.meta.url),
);

/** The SPA build folder if it exists; without it (development with Vite) only /api is served. */
export function findWebRoot(
  path: string = DEFAULT_WEB_ROOT,
): string | undefined {
  return existsSync(`${path}/index.html`) ? path : undefined;
}

/**
 * Content-Security-Policy from the specification. No `'unsafe-inline'`: the build has no
 * inline scripts or styles, and React sets dynamic colours through the CSSOM (ADR-0015).
 * `form-action` includes the OIDC provider. Upgrading to HTTPS only outside development, so
 * `http://localhost` keeps working (Q15, Q18).
 */
export function contentSecurityPolicy(
  config: AppConfig,
): Record<string, string[]> {
  const formAction = ["'self'"];
  if (config.auth.mode === "oidc") {
    formAction.push(new URL(config.auth.oidc.issuer).origin);
  }
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'"],
    "script-src-attr": ["'none'"],
    "style-src": ["'self'"],
    "connect-src": ["'self'"],
    "img-src": ["'self'", "data:"],
    "font-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "frame-ancestors": ["'none'"],
    "form-action": formAction,
  };
  if (config.session.secureCookie) {
    directives["upgrade-insecure-requests"] = [];
  }
  return directives;
}

export async function registerWeb(
  app: FastifyInstance,
  config: AppConfig,
  webRoot: string | undefined,
): Promise<void> {
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: contentSecurityPolicy(config),
    },
    // HSTS only makes sense over HTTPS; browsers ignore it on plain HTTP anyway.
    strictTransportSecurity: config.session.secureCookie,
  });

  if (webRoot !== undefined) {
    await app.register(fastifyStatic, {
      root: webRoot,
      // One route per file that exists at startup, instead of a catch-all: unknown /api paths
      // then still reach the access guard (401) and the 404 handler.
      wildcard: false,
      index: false,
      setHeaders: (reply, path) => {
        // Vite puts a content hash in asset names, so they never change.
        reply.header(
          "cache-control",
          path.includes("/assets/")
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        );
      },
    });
  }

  app.setNotFoundHandler(async (request, reply) => {
    const path = request.url.split("?", 1)[0] ?? "";
    const isApi = path === "/api" || path.startsWith("/api/");
    if (
      webRoot !== undefined &&
      !isApi &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      // Client-side routes such as /releases/12: the SPA decides what to show (deep links).
      return reply.sendFile("index.html");
    }
    return reply.code(404).send({ error: "not_found", message: "Not found" });
  });
}
