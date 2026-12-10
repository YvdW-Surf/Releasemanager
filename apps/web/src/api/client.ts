import { apiErrorSchema, type ApiError } from "@releasecalendar/shared";

// The only place in the SPA that calls `fetch` (ADR-0013). Every response body is validated
// with a shared Zod schema: a body that does not match is an error, not data (ERROR-HANDLING).

/** Anything with a Zod-style `parse`: throws when `data` does not match. */
export interface ResponseParser<T> {
  parse(data: unknown): T;
}

/** A failed API call. `status` 0 means the request never got an HTTP response. */
export class ApiRequestError extends Error {
  readonly status: number;
  /** The API's error body, when it sent one in the documented format. */
  readonly body: ApiError | undefined;

  constructor(status: number, message: string, body?: ApiError) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.body = body;
  }
}

/** True for a 401: the session is gone, the SPA returns to the logged-out state. */
export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiRequestError && error.status === 401;
}

// The CSRF token comes from GET /api/auth/me. It is kept in memory only, never in storage
// (security.md); a page reload fetches a new one.
let csrfToken: string | undefined;

export function setCsrfToken(token: string | undefined): void {
  csrfToken = token;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function send(
  method: Method,
  path: string,
  body: unknown,
): Promise<Response> {
  const headers: Record<string, string> = { accept: "application/json" };
  // Only with a body: the API rejects an empty body declared as JSON (ERROR-HANDLING).
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }
  if (method !== "GET" && csrfToken !== undefined) {
    headers["x-csrf-token"] = csrfToken;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: "same-origin",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiRequestError(
      0,
      "The server cannot be reached. Check your connection and try again.",
    );
  }

  if (!response.ok) {
    throw await toError(response);
  }
  return response;
}

async function toError(response: Response): Promise<ApiRequestError> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  const parsed = apiErrorSchema.safeParse(payload);
  if (parsed.success) {
    return new ApiRequestError(
      response.status,
      parsed.data.message,
      parsed.data,
    );
  }
  return new ApiRequestError(response.status, defaultMessage(response.status));
}

function defaultMessage(status: number): string {
  switch (status) {
    case 401:
      return "You are not logged in.";
    case 403:
      return "The request was refused. Reload the page and try again.";
    case 429:
      return "Too many requests. Wait a minute and try again.";
    default:
      return `The server answered with an error (HTTP ${String(status)}).`;
  }
}

/** Calls the API and returns the validated JSON body. */
export async function requestJson<T>(
  method: Method,
  path: string,
  parser: ResponseParser<T>,
  body?: unknown,
): Promise<T> {
  const response = await send(method, path, body);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiRequestError(
      response.status,
      "The server sent a response that is not JSON.",
    );
  }
  try {
    return parser.parse(payload);
  } catch (error) {
    console.error(`Unexpected response from ${method} ${path}`, error);
    throw new ApiRequestError(
      response.status,
      "The server sent an unexpected response.",
    );
  }
}

/** Calls the API for an operation without a response body (204). */
export async function requestNoContent(
  method: Method,
  path: string,
  body?: unknown,
): Promise<void> {
  await send(method, path, body);
}
