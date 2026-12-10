import { type ApiError, githubTagSchema } from "@releasecalendar/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { parseInput } from "../http/responses.ts";
import type { GithubClient, GithubError } from "../services/github.ts";
import type { ReleaseService } from "../services/releases.ts";

/** Specification: rate limiting for the GitHub proxy endpoints. Per client IP. */
const GITHUB_RATE_LIMIT = { max: 30, timeWindow: "1 minute" };

const applicationParams = z.strictObject({
  application: z.string().min(1).max(100),
});
const tagParams = applicationParams.extend({ tag: githubTagSchema });

/** `/api/github/*`: GitHub releases of the configured applications (session required). */
export function registerGithubRoutes(
  app: FastifyInstance,
  github: GithubClient,
  releases: ReleaseService,
): void {
  const config = { rateLimit: GITHUB_RATE_LIMIT };

  app.get(
    "/api/github/:application/releases",
    { config },
    async (request, reply) => {
      const params = parseInput(reply, applicationParams, request.params);
      if (params === undefined) {
        return reply;
      }
      if (!github.hasApplication(params.application)) {
        return unknownApplication(reply);
      }
      const result = await github.listReleases(params.application);
      if (!result.ok) {
        return sendGithubError(request, reply, result.error);
      }
      // Releases already in the calendar are not offered again (tag = version, Q9).
      const planned = releases.versionsOf(params.application);
      return result.value.filter((release) => !planned.has(release.tag));
    },
  );

  app.get(
    "/api/github/:application/releases/:tag",
    { config },
    async (request, reply) => {
      const params = parseInput(reply, tagParams, request.params);
      if (params === undefined) {
        return reply;
      }
      if (!github.hasApplication(params.application)) {
        return unknownApplication(reply);
      }
      const result = await github.getRelease(params.application, params.tag);
      return result.ok
        ? result.value
        : sendGithubError(request, reply, result.error);
    },
  );
}

function unknownApplication(reply: FastifyReply): FastifyReply {
  const body: ApiError = {
    error: "not_found",
    message: "Unknown application",
  };
  return reply.code(404).send(body);
}

function sendGithubError(
  request: FastifyRequest,
  reply: FastifyReply,
  error: GithubError,
): FastifyReply {
  switch (error.kind) {
    case "not_found": {
      const body: ApiError = {
        error: "not_found",
        message: "Repository or release not found on GitHub",
      };
      return reply.code(404).send(body);
    }
    case "rate_limited": {
      request.log.warn(
        { retryAfterSeconds: error.retryAfterSeconds },
        "GitHub rate limit reached",
      );
      const body: ApiError = {
        error: "github_rate_limited",
        message: "GitHub's rate limit is reached; try again later",
      };
      return reply
        .code(503)
        .header("retry-after", String(error.retryAfterSeconds))
        .send(body);
    }
    case "unavailable": {
      request.log.warn({ reason: error.reason }, "GitHub request failed");
      const body: ApiError = {
        error: "github_unavailable",
        message: "GitHub cannot be reached right now",
      };
      return reply.code(502).send(body);
    }
  }
}
