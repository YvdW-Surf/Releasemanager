import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import {
  type AppConfig,
  type AuthSettings,
  type FileConfig,
  fileConfigSchema,
  type SessionSettings,
} from "./schema.ts";

/** Minimum length of the session secret. */
export const MIN_SESSION_SECRET_LENGTH = 32;

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The configuration could not be read or is invalid. The message is meant for operators. */
export class ConfigError extends Error {
  override readonly name = "ConfigError";
}

/** Environment variables the configuration reads. */
export type ConfigEnvironment = Readonly<Record<string, string | undefined>>;

/** Reads, validates and completes the configuration file at `path`. */
export async function loadConfig(
  path: string,
  env: ConfigEnvironment,
): Promise<AppConfig> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    throw new ConfigError(
      `Cannot read configuration file ${path}: ${describe(error)}`,
    );
  }
  return parseConfig(text, dirname(resolve(path)), env);
}

/**
 * Parses and validates configuration text.
 * - Relative database paths are resolved against `configDir`.
 * - `GITHUB_TOKEN_<APP>` environment variables override application tokens (Q12).
 * - `SESSION_SECRET` and `OIDC_CLIENT_SECRET` override the secrets in the file.
 * - `AUTH_MODE` and `NODE_ENV` decide the login mode and the Secure cookie (Q15).
 */
export function parseConfig(
  text: string,
  configDir: string,
  env: ConfigEnvironment,
): AppConfig {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (error) {
    throw new ConfigError(
      `Configuration is not valid YAML: ${describe(error)}`,
    );
  }

  const result = fileConfigSchema.safeParse(raw);
  if (!result.success) {
    throw new ConfigError(
      `Invalid configuration:\n${z.prettifyError(result.error)}`,
    );
  }
  const { session, oidc, ...config } = result.data;

  return {
    ...config,
    session: resolveSession(session, env),
    auth: resolveAuth(oidc, env),
    database: {
      path: resolve(configDir, config.database.path),
      backupDir: resolve(configDir, config.database.backupDir),
    },
    applications: config.applications.map((application) => {
      const token = env[githubTokenVariable(application.key)];
      return token === undefined || token === ""
        ? application
        : { ...application, github: { ...application.github, token } };
    }),
  };
}

/**
 * Name of the environment variable with the GitHub token of an application: the key in
 * upper case, every non-alphanumeric character replaced by `_` (Q12).
 * `OpenConext-myconext` → `GITHUB_TOKEN_OPENCONEXT_MYCONEXT`.
 */
export function githubTokenVariable(applicationKey: string): string {
  return `GITHUB_TOKEN_${applicationKey.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
}

function resolveSession(
  session: FileConfig["session"],
  env: ConfigEnvironment,
): SessionSettings {
  const development = env.NODE_ENV === "development";
  // In development only, a missing secret is replaced by a random one, so no secret has to
  // be written down for local work. Sessions then end when the API restarts.
  const secret =
    nonEmpty(env.SESSION_SECRET) ??
    session.secret ??
    (development ? randomBytes(32).toString("hex") : undefined);
  if (secret === undefined || secret.length < MIN_SESSION_SECRET_LENGTH) {
    throw new ConfigError(
      `A session secret of at least ${String(MIN_SESSION_SECRET_LENGTH)} characters is required: set SESSION_SECRET or session.secret`,
    );
  }
  return {
    secret,
    maxAgeMs: session.maxAgeHours * 60 * 60 * 1000,
    // Plain-HTTP localhost only works without Secure; everywhere else it is required.
    secureCookie: !development,
  };
}

function resolveAuth(
  oidc: FileConfig["oidc"],
  env: ConfigEnvironment,
): AuthSettings {
  const mode = nonEmpty(env.AUTH_MODE) ?? "oidc";

  if (mode === "dev") {
    // Fail closed: the mock login must never be reachable outside local development (Q15).
    if (env.NODE_ENV !== "development") {
      throw new ConfigError(
        "AUTH_MODE=dev is only allowed together with NODE_ENV=development",
      );
    }
    return { mode: "dev" };
  }
  if (mode !== "oidc") {
    throw new ConfigError(`AUTH_MODE must be "oidc" or "dev", not "${mode}"`);
  }

  if (oidc === undefined) {
    throw new ConfigError(
      "The oidc section is required (unless AUTH_MODE=dev)",
    );
  }
  const clientSecret = nonEmpty(env.OIDC_CLIENT_SECRET) ?? oidc.clientSecret;
  if (clientSecret === undefined) {
    throw new ConfigError(
      "The OIDC client secret is required: set OIDC_CLIENT_SECRET or oidc.clientSecret",
    );
  }
  const redirect = new URL(oidc.redirectUri);
  if (
    redirect.protocol !== "https:" &&
    !LOCAL_HOSTNAMES.has(redirect.hostname)
  ) {
    throw new ConfigError(
      "oidc.redirectUri must use https (plain http is only allowed for localhost)",
    );
  }
  return { mode: "oidc", oidc: { ...oidc, clientSecret } };
}

function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value === "" ? undefined : value;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
