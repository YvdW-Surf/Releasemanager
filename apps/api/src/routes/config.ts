import {
  type ClientConfig,
  type DeploymentSteps,
  deploymentStepsQuerySchema,
} from "@releasecalendar/shared";
import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config/schema.ts";
import type { Db } from "../db/client.ts";
import { parseInput } from "../http/responses.ts";
import type { ReleaseService } from "../services/releases.ts";
import type { DeploymentTemplates } from "../services/templates.ts";
import { listUsers } from "../services/users.ts";

/** Q16: the public endpoint is meant to be reachable by anyone, so it is rate-limited. */
const PUBLIC_RATE_LIMIT = { max: 60, timeWindow: "1 minute" };

export interface ReferenceRouteDependencies {
  readonly config: AppConfig;
  readonly db: Db;
  readonly releases: ReleaseService;
  readonly templates: DeploymentTemplates;
}

/**
 * Supporting endpoints: `/api/config`, `/api/users`, `/api/templates/deployment-steps`
 * (session required) and `/api/public/releases` (public).
 */
export function registerReferenceRoutes(
  app: FastifyInstance,
  { config, db, releases, templates }: ReferenceRouteDependencies,
): void {
  // Built once: the configuration does not change while the API runs.
  // Only non-secret fields; repositories and tokens stay on the server.
  const clientConfig: ClientConfig = {
    applications: config.applications.map(({ key, label }) => ({ key, label })),
    environments: config.environments,
    defaultEnvironments: config.defaultEnvironments,
    fallbackColor: config.fallbackColor,
  };

  app.get("/api/config", () => clientConfig);

  app.get("/api/users", () => listUsers(db));

  app.get("/api/templates/deployment-steps", async (request, reply) => {
    const query = parseInput(reply, deploymentStepsQuerySchema, request.query);
    if (query === undefined) {
      return reply;
    }
    const steps: DeploymentSteps = {
      type: query.type,
      markdown: templates[query.type],
    };
    return steps;
  });

  app.get(
    "/api/public/releases",
    { config: { rateLimit: PUBLIC_RATE_LIMIT } },
    () => releases.listPublic(),
  );
}
