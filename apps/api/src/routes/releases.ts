import {
  addEnvironmentSchema,
  createReleaseSchema,
  environmentOrderSchema,
  releaseListQuerySchema,
  updateEnvironmentSchema,
  updateReleaseSchema,
} from "@releasecalendar/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  currentUser,
  idParamSchema,
  parseInput,
  sendError,
} from "../http/responses.ts";
import type { ReleaseService } from "../services/releases.ts";

const releaseParams = z.object({ id: idParamSchema });
const environmentParams = z.object({
  id: idParamSchema,
  envId: idParamSchema,
});

/** `/api/releases/*` (specification, "API"). All routes need a session (access guard). */
export function registerReleaseRoutes(
  app: FastifyInstance,
  releases: ReleaseService,
): void {
  app.get("/api/releases", async (request, reply) => {
    const query = parseInput(reply, releaseListQuerySchema, request.query);
    if (query === undefined) {
      return reply;
    }
    // "mine" is resolved here, so a bookmarked "mine" link works for everyone.
    const responsible =
      query.responsible === "mine"
        ? currentUser(request).sub
        : query.responsible;
    return releases.list({
      ...query,
      ...(responsible === undefined ? {} : { responsible }),
    });
  });

  app.post("/api/releases", async (request, reply) => {
    const body = parseInput(reply, createReleaseSchema, request.body);
    if (body === undefined) {
      return reply;
    }
    const result = releases.create(body, currentUser(request).sub);
    return result.ok
      ? reply.code(201).send(result.value)
      : sendError(reply, result.error);
  });

  app.get("/api/releases/:id", async (request, reply) => {
    const params = parseInput(reply, releaseParams, request.params);
    if (params === undefined) {
      return reply;
    }
    const result = releases.get(params.id);
    return result.ok ? result.value : sendError(reply, result.error);
  });

  app.put("/api/releases/:id", async (request, reply) => {
    const params = parseInput(reply, releaseParams, request.params);
    const body = params && parseInput(reply, updateReleaseSchema, request.body);
    if (params === undefined || body === undefined) {
      return reply;
    }
    const result = releases.update(params.id, body);
    return result.ok ? result.value : sendError(reply, result.error);
  });

  app.delete("/api/releases/:id", async (request, reply) => {
    const params = parseInput(reply, releaseParams, request.params);
    if (params === undefined) {
      return reply;
    }
    const result = releases.delete(params.id);
    return result.ok ? reply.code(204).send() : sendError(reply, result.error);
  });

  app.post("/api/releases/:id/environments", async (request, reply) => {
    const params = parseInput(reply, releaseParams, request.params);
    const body =
      params && parseInput(reply, addEnvironmentSchema, request.body);
    if (params === undefined || body === undefined) {
      return reply;
    }
    const result = releases.addEnvironment(params.id, body);
    return result.ok
      ? reply.code(201).send(result.value)
      : sendError(reply, result.error);
  });

  app.put("/api/releases/:id/environments/order", async (request, reply) => {
    const params = parseInput(reply, releaseParams, request.params);
    const body =
      params && parseInput(reply, environmentOrderSchema, request.body);
    if (params === undefined || body === undefined) {
      return reply;
    }
    const result = releases.reorderEnvironments(params.id, body);
    return result.ok ? result.value : sendError(reply, result.error);
  });

  app.patch("/api/releases/:id/environments/:envId", async (request, reply) => {
    const params = parseInput(reply, environmentParams, request.params);
    const body =
      params && parseInput(reply, updateEnvironmentSchema, request.body);
    if (params === undefined || body === undefined) {
      return reply;
    }
    const result = releases.updateEnvironment(params.id, params.envId, body);
    return result.ok ? result.value : sendError(reply, result.error);
  });

  app.delete(
    "/api/releases/:id/environments/:envId",
    async (request, reply) => {
      const params = parseInput(reply, environmentParams, request.params);
      if (params === undefined) {
        return reply;
      }
      const result = releases.removeEnvironment(params.id, params.envId);
      return result.ok
        ? reply.code(204).send()
        : sendError(reply, result.error);
    },
  );
}
