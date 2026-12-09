import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { stringify } from "yaml";
import {
  ConfigError,
  type ConfigEnvironment,
  githubTokenVariable,
  loadConfig,
  parseConfig,
} from "./load.ts";

const SECRET = "x".repeat(32);

/** Secrets a non-development start needs; tests add or override variables. */
const BASE_ENV: ConfigEnvironment = {
  NODE_ENV: "production",
  SESSION_SECRET: SECRET,
  OIDC_CLIENT_SECRET: "client-secret",
};

const EXAMPLE_CONFIG = fileURLToPath(
  new URL("../../../../config/config.example.yaml", import.meta.url),
);

function validConfig(): Record<string, unknown> {
  return {
    database: { path: "db/test.db", backupDir: "/backups" },
    applications: [
      {
        key: "OpenConext-myconext",
        label: "myconext",
        github: { repository: "OpenConext/OpenConext-myconext" },
      },
    ],
    environments: [
      { key: "test", label: "Test", production: false, rank: 1 },
      { key: "prodrood", label: "Prod rood", production: true, rank: 2 },
      { key: "loadbalancer 50/50", label: "LB", production: false },
    ],
    defaultEnvironments: ["test", "prodrood"],
    oidc: {
      issuer: "https://connect.test.surfconext.nl",
      clientId: "releasecalendar",
      redirectUri: "https://releases.example.org/api/auth/callback",
    },
  };
}

function parse(
  config: Record<string, unknown>,
  env: ConfigEnvironment = {},
): ReturnType<typeof parseConfig> {
  return parseConfig(stringify(config), "/etc/releasecalendar", {
    ...BASE_ENV,
    ...env,
  });
}

function expectInvalid(config: Record<string, unknown>, message: string): void {
  expect(() => parse(config)).toThrow(ConfigError);
  expect(() => parse(config)).toThrow(message);
}

describe("parseConfig", () => {
  it("accepts a valid configuration and fills in defaults", () => {
    const config = parse(validConfig());

    expect(config.server).toEqual({
      host: "127.0.0.1",
      port: 3000,
      trustProxy: false,
    });
    expect(config.fallbackColor).toBe("#9ca3af");
    expect(config.environments).toHaveLength(3);
  });

  it("resolves relative database paths against the configuration directory", () => {
    const config = parse(validConfig());

    expect(config.database.path).toBe("/etc/releasecalendar/db/test.db");
    expect(config.database.backupDir).toBe("/backups");
  });

  it("takes GitHub tokens from GITHUB_TOKEN_<APP> variables (Q12)", () => {
    const config = parse(validConfig(), {
      GITHUB_TOKEN_OPENCONEXT_MYCONEXT: "secret-token",
    });

    expect(config.applications[0]?.github.token).toBe("secret-token");
  });

  it("ignores an empty token variable", () => {
    const config = parse(validConfig(), {
      GITHUB_TOKEN_OPENCONEXT_MYCONEXT: "",
    });

    expect(config.applications[0]?.github.token).toBeUndefined();
  });

  it("rejects text that is not YAML", () => {
    expect(() => parseConfig("key: [unclosed", "/", {})).toThrow(
      "Configuration is not valid YAML",
    );
  });

  it("rejects duplicate environment keys", () => {
    const config = validConfig();
    config.environments = [
      { key: "test", label: "A", production: false },
      { key: "test", label: "B", production: false },
    ];
    config.defaultEnvironments = [];
    expectInvalid(config, 'Duplicate environment key "test"');
  });

  it("rejects duplicate ranks", () => {
    const config = validConfig();
    config.environments = [
      { key: "a", label: "A", production: false, rank: 1 },
      { key: "b", label: "B", production: false, rank: 1 },
    ];
    config.defaultEnvironments = [];
    expectInvalid(config, 'Duplicate environment rank "1"');
  });

  it("rejects default environments that are not configured (Q5)", () => {
    const config = validConfig();
    config.defaultEnvironments = ["test", "prodblauw"];
    expectInvalid(config, 'Unknown environment "prodblauw"');
  });

  it("rejects a GitHub repository that is not owner/repo (Q11)", () => {
    const config = validConfig();
    config.applications = [
      {
        key: "x",
        label: "X",
        github: { repository: "https://github.com/OpenConext/x/releases" },
      },
    ];
    expectInvalid(config, "Expected owner/repo");
  });

  it("rejects colours that are not hex codes (Q17)", () => {
    const config = validConfig();
    config.fallbackColor = "red; background: url(x)";
    expectInvalid(config, "Expected a hex colour");
  });

  it("rejects unknown fields, so typos are noticed", () => {
    const config = { ...validConfig(), databse: {} };
    expectInvalid(config, "databse");
  });
});

describe("parseConfig: sessions", () => {
  it("takes the session secret from SESSION_SECRET and sets a Secure cookie", () => {
    const config = parse(validConfig());

    expect(config.session).toEqual({
      secret: SECRET,
      maxAgeMs: 8 * 60 * 60 * 1000,
      secureCookie: true,
    });
  });

  it("prefers SESSION_SECRET over session.secret", () => {
    const config = parse({
      ...validConfig(),
      session: { secret: "y".repeat(32) },
    });

    expect(config.session.secret).toBe(SECRET);
  });

  it("rejects a missing or short session secret outside development", () => {
    expect(() => parse(validConfig(), { SESSION_SECRET: "" })).toThrow(
      "A session secret of at least 32 characters is required",
    );
    expect(() => parse(validConfig(), { SESSION_SECRET: "short" })).toThrow(
      ConfigError,
    );
  });

  it("generates a random secret in development and drops Secure", () => {
    const env = { NODE_ENV: "development", SESSION_SECRET: "" };
    const first = parse(validConfig(), env).session;
    const second = parse(validConfig(), env).session;

    expect(first.secret).toHaveLength(64);
    expect(first.secret).not.toBe(second.secret);
    expect(first.secureCookie).toBe(false);
  });
});

describe("parseConfig: authentication", () => {
  it("uses OIDC by default with the client secret from OIDC_CLIENT_SECRET", () => {
    const config = parse(validConfig());

    expect(config.auth).toEqual({
      mode: "oidc",
      oidc: {
        issuer: "https://connect.test.surfconext.nl",
        clientId: "releasecalendar",
        clientSecret: "client-secret",
        redirectUri: "https://releases.example.org/api/auth/callback",
      },
    });
  });

  it("allows AUTH_MODE=dev only with NODE_ENV=development (Q15)", () => {
    expect(
      parse(validConfig(), { NODE_ENV: "development", AUTH_MODE: "dev" }).auth,
    ).toEqual({ mode: "dev" });
    for (const NODE_ENV of ["production", "test", ""]) {
      expect(() =>
        parse(validConfig(), { NODE_ENV, AUTH_MODE: "dev" }),
      ).toThrow(
        "AUTH_MODE=dev is only allowed together with NODE_ENV=development",
      );
    }
  });

  it("rejects an unknown AUTH_MODE", () => {
    expect(() => parse(validConfig(), { AUTH_MODE: "none" })).toThrow(
      'AUTH_MODE must be "oidc" or "dev"',
    );
  });

  it("requires the oidc section and a client secret in OIDC mode", () => {
    const { oidc: _oidc, ...withoutOidc } = validConfig();
    expect(() => parse(withoutOidc)).toThrow("The oidc section is required");
    expect(() => parse(validConfig(), { OIDC_CLIENT_SECRET: "" })).toThrow(
      "The OIDC client secret is required",
    );
  });

  it("requires an https issuer and an https redirect URI except on localhost", () => {
    const config = validConfig();
    const oidc = config.oidc as Record<string, unknown>;

    expectInvalid(
      { ...config, oidc: { ...oidc, issuer: "http://op.example" } },
      "issuer",
    );
    expectInvalid(
      {
        ...config,
        oidc: { ...oidc, redirectUri: "http://releases.example.org/cb" },
      },
      "oidc.redirectUri must use https",
    );
    expect(
      parse({
        ...config,
        oidc: {
          ...oidc,
          redirectUri: "http://localhost:5173/api/auth/callback",
        },
      }).auth.mode,
    ).toBe("oidc");
  });
});

describe("githubTokenVariable", () => {
  it("upper-cases the key and replaces other characters with _", () => {
    expect(githubTokenVariable("OpenConext-myconext")).toBe(
      "GITHUB_TOKEN_OPENCONEXT_MYCONEXT",
    );
    expect(githubTokenVariable("a.b c")).toBe("GITHUB_TOKEN_A_B_C");
  });
});

describe("loadConfig", () => {
  let directory: string | undefined;

  afterEach(async () => {
    if (directory !== undefined) {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("reads a file and resolves paths against its directory", async () => {
    directory = await mkdtemp(join(tmpdir(), "releasecalendar-config-"));
    const path = join(directory, "config.yaml");
    await writeFile(path, stringify(validConfig()));

    const config = await loadConfig(path, BASE_ENV);

    expect(config.database.path).toBe(join(directory, "db/test.db"));
  });

  it("reports a missing file as a ConfigError", async () => {
    await expect(loadConfig("/does/not/exist.yaml", {})).rejects.toThrow(
      "Cannot read configuration file",
    );
  });

  it("accepts config/config.example.yaml", async () => {
    const config = await loadConfig(EXAMPLE_CONFIG, BASE_ENV);

    expect(config.defaultEnvironments).toContain("loadbalancer 50/50");
  });
});
