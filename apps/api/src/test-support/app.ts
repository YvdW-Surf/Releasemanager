import type {
  FastifyInstance,
  InjectOptions,
  LightMyRequestResponse,
} from "fastify";
import { type AppDependencies, buildApp } from "../app.ts";
import { CSRF_HEADER, SESSION_COOKIE } from "../auth/plugin.ts";
import {
  type DatabaseConnection,
  IN_MEMORY,
  openDatabase,
} from "../db/client.ts";
import { DEV_ENV, TEST_TEMPLATES, testConfig } from "./config.ts";

/** inject() options; extra cookies only as an object, so they can be merged. */
export type TestRequestOptions = Omit<InjectOptions, "cookies"> & {
  readonly cookies?: Readonly<Record<string, string>>;
};

export interface LoggedInApp {
  readonly app: FastifyInstance;
  readonly database: DatabaseConnection;
  /** inject() with the developer's session cookie and CSRF token. */
  readonly request: (
    options: TestRequestOptions,
  ) => Promise<LightMyRequestResponse>;
  readonly close: () => Promise<void>;
}

/** An app in development mode (mock login) with the developer logged in. */
export async function loggedInApp({
  now,
  github,
  webRoot,
}: Pick<
  AppDependencies,
  "now" | "github" | "webRoot"
> = {}): Promise<LoggedInApp> {
  const database = openDatabase(IN_MEMORY);
  const app = await buildApp({
    config: testConfig(DEV_ENV),
    database,
    templates: TEST_TEMPLATES,
    logger: false,
    ...(now === undefined ? {} : { now }),
    ...(github === undefined ? {} : { github }),
    ...(webRoot === undefined ? {} : { webRoot }),
  });

  const login = await app.inject({ method: "GET", url: "/api/auth/login" });
  const cookie = login.cookies.find((c) => c.name === SESSION_COOKIE)?.value;
  if (cookie === undefined) {
    throw new Error("Development login did not set a session cookie");
  }
  const me = await app.inject({
    method: "GET",
    url: "/api/auth/me",
    cookies: { [SESSION_COOKIE]: cookie },
  });
  const { csrfToken } = me.json<{ csrfToken: string }>();

  return {
    app,
    database,
    request: (options) =>
      app.inject({
        ...options,
        cookies: { [SESSION_COOKIE]: cookie, ...options.cookies },
        headers: { [CSRF_HEADER]: csrfToken, ...options.headers },
      }),
    close: async () => {
      await app.close();
      database.close();
    },
  };
}
