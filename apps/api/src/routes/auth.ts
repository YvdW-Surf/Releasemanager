import { getDisplayName } from "@releasecalendar/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { OidcClient } from "../auth/oidc.ts";
import type { SessionUser, StoredTokens } from "../auth/session-types.ts";
import type { AuthSettings } from "../config/schema.ts";
import type { DatabaseConnection } from "../db/client.ts";
import { upsertUser } from "../services/users.ts";

/** 20 requests per minute per client IP on /api/auth/* (ADR-0014). */
const AUTH_RATE_LIMIT = { max: 20, timeWindow: "1 minute" };

/** Where the browser goes after a failed login; the SPA shows a message. */
const LOGIN_FAILED_PATH = "/?login=failed";

/** The fixed user of the development mock login (AUTH_MODE=dev, Q15). */
export const DEV_USER: SessionUser = {
  sub: "dev-user",
  preferredUsername: "developer",
  nickname: null,
  name: "Local Developer",
  email: "developer@localhost",
};

export interface AuthRouteDependencies {
  readonly auth: AuthSettings;
  readonly database: DatabaseConnection;
  /** Required when auth.mode is "oidc". */
  readonly oidc: OidcClient | undefined;
  readonly now?: () => Date;
}

/** `/api/auth/*`: login, callback, current user, logout. */
export function registerAuthRoutes(
  app: FastifyInstance,
  { auth, database, oidc, now = () => new Date() }: AuthRouteDependencies,
): void {
  const config = { rateLimit: AUTH_RATE_LIMIT };

  const completeLogin = async (
    request: FastifyRequest,
    reply: FastifyReply,
    user: SessionUser,
    tokens: StoredTokens | undefined,
  ): Promise<FastifyReply> => {
    upsertUser(database.db, user, now());
    // New session ID after login, so a session ID known before login is worthless.
    await request.session.regenerate();
    request.session.user = user;
    if (tokens !== undefined) {
      request.session.tokens = tokens;
    }
    return reply.redirect("/");
  };

  app.get("/api/auth/login", { config }, async (request, reply) => {
    if (auth.mode === "dev") {
      return completeLogin(request, reply, DEV_USER, undefined);
    }
    const { url, pendingLogin } = await requireOidc(oidc).startLogin();
    request.session.pendingLogin = pendingLogin;
    return reply.redirect(url.href);
  });

  app.get("/api/auth/callback", { config }, async (request, reply) => {
    if (auth.mode === "dev") {
      return reply.code(404).send({ error: "not found" });
    }
    const pendingLogin = request.session.pendingLogin;
    request.session.pendingLogin = undefined;
    if (pendingLogin === undefined) {
      request.log.warn("Login callback without a login in progress");
      return reply.redirect(LOGIN_FAILED_PATH);
    }

    const queryStart = request.url.indexOf("?");
    const query = queryStart === -1 ? "" : request.url.slice(queryStart);
    let result: Awaited<ReturnType<OidcClient["finishLogin"]>>;
    try {
      result = await requireOidc(oidc).finishLogin(query, pendingLogin);
    } catch (error) {
      request.log.warn({ err: error }, "Login refused");
      return reply.redirect(LOGIN_FAILED_PATH);
    }
    return completeLogin(request, reply, result.user, result.tokens);
  });

  app.get("/api/auth/me", { config }, async (request, reply) => {
    const user = request.session.user;
    if (user === undefined) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    // Tokens are never part of the response.
    return {
      sub: user.sub,
      displayName: getDisplayName(user),
      preferredUsername: user.preferredUsername,
      nickname: user.nickname,
      name: user.name,
      email: user.email,
      csrfToken: reply.generateCsrf(),
    };
  });

  app.post("/api/auth/logout", { config }, async (request, reply) => {
    await request.session.destroy();
    return reply.code(204).send();
  });
}

function requireOidc(oidc: OidcClient | undefined): OidcClient {
  if (oidc === undefined) {
    throw new Error("OIDC client missing while auth mode is oidc");
  }
  return oidc;
}
