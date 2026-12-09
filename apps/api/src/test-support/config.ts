import { parseConfig, type ConfigEnvironment } from "../config/load.ts";
import type { AppConfig } from "../config/schema.ts";

export const TEST_SESSION_SECRET = "test-session-secret-with-at-least-32-chars";
export const TEST_ISSUER = "https://op.test";
export const TEST_CLIENT_ID = "releasecalendar";
export const TEST_CLIENT_SECRET = "test-client-secret";
export const TEST_REDIRECT_URI = "http://localhost:5173/api/auth/callback";

/** A minimal valid configuration file for tests. */
export const TEST_CONFIG_YAML = `
database: { path: ":memory:", backupDir: backups }
applications:
  - { key: app, label: App, github: { repository: owner/app } }
environments:
  - { key: test, label: Test, production: false, rank: 1 }
  - { key: prodrood, label: Prod rood, production: true, rank: 2 }
defaultEnvironments: [test, prodrood]
oidc:
  issuer: ${TEST_ISSUER}
  clientId: ${TEST_CLIENT_ID}
  redirectUri: ${TEST_REDIRECT_URI}
`;

/** Environment for a production-like setup (Secure cookie, OIDC login). */
export const TEST_ENV: ConfigEnvironment = {
  NODE_ENV: "test",
  SESSION_SECRET: TEST_SESSION_SECRET,
  OIDC_CLIENT_SECRET: TEST_CLIENT_SECRET,
};

/** Environment for local development with the mock login. */
export const DEV_ENV: ConfigEnvironment = {
  NODE_ENV: "development",
  AUTH_MODE: "dev",
  SESSION_SECRET: TEST_SESSION_SECRET,
};

export function testConfig(
  env: ConfigEnvironment = TEST_ENV,
  extraYaml = "",
): AppConfig {
  return parseConfig(TEST_CONFIG_YAML + extraYaml, "/tmp", env);
}

/** Deployment steps templates for tests. */
export const TEST_TEMPLATES = {
  app: "## App steps\n",
  infra: "## Infra steps\n",
} as const;
