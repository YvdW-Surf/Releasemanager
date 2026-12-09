import {
  environmentConfigSchema,
  FALLBACK_ENVIRONMENT_COLOR,
  hexColorSchema,
} from "@releasecalendar/shared";
import { z } from "zod";

// Schema of the YAML configuration file (CONFIG_PATH). The loader (load.ts) combines it with
// environment variables into the final AppConfig.

const applicationConfigSchema = z.strictObject({
  key: z.string().trim().min(1),
  label: z.string().trim().min(1),
  github: z.strictObject({
    /** `owner/repo` (Q11). */
    repository: z
      .string()
      .regex(
        /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/,
        "Expected owner/repo, for example OpenConext/OpenConext-myconext",
      ),
    /** Optional, for private repositories. Overridable with GITHUB_TOKEN_<APP> (Q12). */
    token: z.string().min(1).optional(),
  }),
});

const oidcConfigSchema = z.strictObject({
  /** SURFconext issuer, for example https://connect.test.surfconext.nl */
  issuer: z.url({
    protocol: /^https$/,
    error: "The OIDC issuer must use https",
  }),
  clientId: z.string().min(1),
  /** Better set with OIDC_CLIENT_SECRET. */
  clientSecret: z.string().min(1).optional(),
  /** Must end in /api/auth/callback and be registered with SURFconext. */
  redirectUri: z.url({ protocol: /^https?$/ }),
});

export const fileConfigSchema = z
  .strictObject({
    server: z
      .strictObject({
        host: z.string().min(1).default("127.0.0.1"),
        port: z.int().min(1).max(65535).default(3000),
        /**
         * Fastify `trustProxy` (Q18): false (default), true, or the proxy's addresses/CIDRs.
         * Needed behind a TLS-terminating proxy, or the Secure session cookie is never set.
         * Prefer addresses over true: with true, anyone reaching the API directly can spoof
         * their IP with X-Forwarded-For.
         */
        trustProxy: z
          .union([
            z.boolean(),
            z.string().min(1),
            z.array(z.string().min(1)).min(1),
          ])
          .default(false),
      })
      .prefault({}),
    session: z
      .strictObject({
        /** Better set with SESSION_SECRET. At least 32 characters. */
        secret: z.string().min(1).optional(),
        /** Sliding expiry. */
        maxAgeHours: z.number().positive().default(8),
      })
      .prefault({}),
    /** Required unless AUTH_MODE=dev. */
    oidc: oidcConfigSchema.optional(),
    database: z.strictObject({
      /** SQLite file. A relative path is relative to the configuration file. */
      path: z.string().min(1),
      /** Directory for backups. A relative path is relative to the configuration file. */
      backupDir: z.string().min(1),
    }),
    applications: z.array(applicationConfigSchema).min(1),
    environments: z.array(environmentConfigSchema).min(1),
    /** Environment keys for the checklist of a new release (Q5). */
    defaultEnvironments: z.array(z.string().min(1)),
    fallbackColor: hexColorSchema.default(FALLBACK_ENVIRONMENT_COLOR),
  })
  .superRefine((config, context) => {
    reportDuplicates(
      config.applications.map((application) => application.key),
      ["applications"],
      "application key",
      context,
    );
    reportDuplicates(
      config.environments.map((environment) => environment.key),
      ["environments"],
      "environment key",
      context,
    );
    reportDuplicates(
      config.environments.flatMap((environment) =>
        environment.rank === undefined ? [] : [String(environment.rank)],
      ),
      ["environments"],
      "environment rank",
      context,
    );
    reportDuplicates(
      config.defaultEnvironments,
      ["defaultEnvironments"],
      "default environment",
      context,
    );

    const known = new Set(
      config.environments.map((environment) => environment.key),
    );
    config.defaultEnvironments.forEach((key, index) => {
      if (!known.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["defaultEnvironments", index],
          message: `Unknown environment "${key}"; it must be listed under environments`,
        });
      }
    });
  });

/** The configuration file as written. */
export type FileConfig = z.infer<typeof fileConfigSchema>;

/** OIDC settings with the client secret resolved. */
export type OidcSettings = Required<z.infer<typeof oidcConfigSchema>>;

/** How users log in (Q15). */
export type AuthSettings =
  | { readonly mode: "oidc"; readonly oidc: OidcSettings }
  | { readonly mode: "dev" };

export interface SessionSettings {
  readonly secret: string;
  readonly maxAgeMs: number;
  /** The cookie's Secure attribute. False only with NODE_ENV=development. */
  readonly secureCookie: boolean;
}

/** The validated configuration combined with environment variables (see load.ts). */
export type AppConfig = Omit<FileConfig, "session" | "oidc"> & {
  readonly session: SessionSettings;
  readonly auth: AuthSettings;
};

function reportDuplicates(
  values: readonly string[],
  path: readonly PropertyKey[],
  what: string,
  context: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      context.addIssue({
        code: "custom",
        path: [...path],
        message: `Duplicate ${what} "${value}"`,
      });
    }
    seen.add(value);
  }
}
