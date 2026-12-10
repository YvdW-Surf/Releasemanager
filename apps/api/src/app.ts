import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import { createOidcClient, type OidcClient } from "./auth/oidc.ts";
import { registerAuth } from "./auth/plugin.ts";
import type { AppConfig } from "./config/schema.ts";
import type { DatabaseConnection } from "./db/client.ts";
import { registerErrorHandler } from "./http/responses.ts";
import { registerWeb } from "./http/web.ts";
import { registerAuthRoutes } from "./routes/auth.ts";
import { registerGithubRoutes } from "./routes/github.ts";
import { registerReferenceRoutes } from "./routes/config.ts";
import { registerHealthRoutes } from "./routes/health.ts";
import { registerReleaseRoutes } from "./routes/releases.ts";
import { GithubClient } from "./services/github.ts";
import { ReleaseService } from "./services/releases.ts";
import type { DeploymentTemplates } from "./services/templates.ts";

export interface AppDependencies {
  readonly config: AppConfig;
  readonly database: DatabaseConnection;
  /** Deployment steps templates, read at startup (services/templates.ts). */
  readonly templates: DeploymentTemplates;
  /** `true`: structured JSON logs (pino). `false`: silent, for tests. */
  readonly logger: boolean;
  /** Replaces the SURFconext client; used by tests. */
  readonly oidc?: OidcClient;
  /** Clock, replaceable in tests. */
  readonly now?: () => Date;
  /** Replaces the GitHub client (fake fetch); used by tests. */
  readonly github?: GithubClient;
  /** The built SPA (apps/web/dist), served outside /api. Undefined: serve only /api. */
  readonly webRoot?: string;
}

/** Builds the Fastify application without starting to listen, so tests can use `inject()`. */
export async function buildApp({
  config,
  database,
  templates,
  logger,
  oidc,
  now,
  github,
  webRoot,
}: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger ? loggerOptions : false,
    trustProxy: config.server.trustProxy,
  });

  registerErrorHandler(app);
  await registerWeb(app, config, webRoot);
  await registerAuth(app, config.session, database);

  registerHealthRoutes(app, database);
  registerAuthRoutes(app, {
    auth: config.auth,
    database,
    oidc:
      config.auth.mode === "oidc"
        ? (oidc ?? createOidcClient(config.auth.oidc))
        : undefined,
    ...(now === undefined ? {} : { now }),
  });

  const releases = new ReleaseService({
    db: database.db,
    config,
    templates,
    ...(now === undefined ? {} : { now }),
  });
  registerReleaseRoutes(app, releases);
  registerGithubRoutes(
    app,
    github ?? new GithubClient(config.applications),
    releases,
  );
  registerReferenceRoutes(app, {
    config,
    db: database.db,
    releases,
    templates,
  });

  return app;
}

const loggerOptions: FastifyServerOptions["logger"] = {
  serializers: {
    req(request) {
      return {
        method: request.method,
        url: redactUrl(request.url),
        remoteAddress: request.ip,
      };
    },
  },
};

/** The login callback carries the one-time authorization code: keep it out of the logs. */
function redactUrl(url: string): string {
  return url.startsWith("/api/auth/callback")
    ? "/api/auth/callback?[redacted]"
    : url;
}
