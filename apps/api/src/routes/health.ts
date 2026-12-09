import type { FastifyInstance } from "fastify";
import { isDatabaseHealthy } from "../db/client.ts";
import type { DatabaseConnection } from "../db/client.ts";

/** `GET /api/health`: liveness check that also checks that the database answers. */
export function registerHealthRoutes(
  app: FastifyInstance,
  database: DatabaseConnection,
): void {
  app.get("/api/health", async (_request, reply) => {
    if (isDatabaseHealthy(database.sqlite)) {
      return { status: "ok" };
    }
    return reply
      .code(503)
      .send({ status: "error", reason: "database unavailable" });
  });
}
