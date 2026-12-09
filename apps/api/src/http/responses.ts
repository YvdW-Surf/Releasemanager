import type { ApiError } from "@releasecalendar/shared";
import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { z } from "zod";
import type { SessionUser } from "../auth/session-types.ts";
import type { ServiceError } from "../services/result.ts";

const STATUS_BY_KIND: Readonly<Record<ServiceError["error"], number>> = {
  bad_request: 400,
  not_found: 404,
  conflict: 409,
};

/**
 * Validates request input with a Zod schema. On failure it sends 400 and returns
 * `undefined`; the handler then returns the reply.
 */
export function parseInput<T>(
  reply: FastifyReply,
  schema: z.ZodType<T>,
  value: unknown,
): T | undefined {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  const body: ApiError = {
    error: "bad_request",
    message: z.prettifyError(result.error),
  };
  void reply.code(400).send(body);
  return undefined;
}

/** Sends a service error with its HTTP status. */
export function sendError(
  reply: FastifyReply,
  error: ServiceError,
): FastifyReply {
  const body: ApiError = error;
  return reply.code(STATUS_BY_KIND[error.error]).send(body);
}

/** Route parameter that is a database ID: a positive integer without sign or leading zeros. */
export const idParamSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,14}$/, "Expected a positive integer ID")
  .transform(Number);

/**
 * The logged-in user. The access guard (auth/plugin.ts) already answered 401 for requests
 * without one, so a missing user here is a programming error.
 */
export function currentUser(request: FastifyRequest): SessionUser {
  const user = request.session.user;
  if (user === undefined) {
    throw new Error(`No user on ${request.method} ${request.url}`);
  }
  return user;
}

/**
 * Errors with a 4xx status (bad JSON, CSRF, rate limit) keep Fastify's default response.
 * Everything else is logged and answered with a generic 500, so internal details such as
 * SQL errors never reach the client.
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (
      error.statusCode !== undefined &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    ) {
      // Rethrown errors go to Fastify's default handler.
      throw error;
    }
    request.log.error({ err: error }, "Request failed");
    const body: ApiError = {
      error: "internal",
      message: "Internal server error",
    };
    return reply.code(500).send(body);
  });
}
