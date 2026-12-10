import { z } from "zod";
import {
  environmentConfigSchema,
  hexColorSchema,
  isoDateSchema,
  releaseEnvironmentSchema,
} from "./schemas.ts";

// Request and response bodies of the releases API (specification, "API"). The API validates
// requests with these schemas; the SPA validates responses with them.

export const RELEASE_TYPES = ["app", "infra"] as const;
export const releaseTypeSchema = z.enum(RELEASE_TYPES);
export type ReleaseType = z.infer<typeof releaseTypeSchema>;

/** Optional free text. `null` clears the field. */
function optionalText(maxLength: number) {
  return z.string().max(maxLength).nullable();
}

const shortText = z.string().trim().min(1).max(100);

/** Release fields a user edits with a manual save. */
const releaseFieldsSchema = z.strictObject({
  /** Key of a configured application. */
  application: z.string().min(1),
  releaseType: releaseTypeSchema,
  /** Typed by the user; unique per application (Q9, Q26). */
  releaseNr: z.int().positive(),
  /** Usually a GitHub tag such as 8.5.6; unique per application (Q9, Q26). */
  version: shortText,
  previousVersion: optionalText(100),
  description: optionalText(10_000),
  /** Tag in OpenConext-deploy; defaults to the release number. */
  deployTag: optionalText(100),
  /** Tag in surfconext-deployment-environments; defaults to the release number. */
  environmentsTag: optionalText(100),
  /** Release notes, usually from GitHub. Markdown. */
  changes: optionalText(125_000),
  /** Markdown, copied from the template when the release is created. */
  deploymentSteps: optionalText(100_000),
  rollbackInfo: optionalText(20_000),
  /** `sub` of a user who has logged in before. */
  responsible: z.string().min(1).nullable(),
});

/**
 * `POST /api/releases`. Left out:
 * - `releaseType` → `app`;
 * - `deployTag`, `environmentsTag` → the release number;
 * - `deploymentSteps` → the template of the release type;
 * - `responsible` → the user creating the release;
 * - the other text fields → empty.
 */
export const createReleaseSchema = releaseFieldsSchema.partial().required({
  application: true,
  releaseNr: true,
  version: true,
});
export type CreateReleaseRequest = z.infer<typeof createReleaseSchema>;

/**
 * `PUT /api/releases/:id`: all fields, plus the `updatedAt` the edit started from.
 * The API answers 409 when the release has changed since then.
 */
export const updateReleaseSchema = releaseFieldsSchema.extend({
  updatedAt: z.iso.datetime(),
});
export type UpdateReleaseRequest = z.infer<typeof updateReleaseSchema>;

/** `POST /api/releases/:id/environments`. */
export const addEnvironmentSchema = z.strictObject({
  /** Key of a configured environment that is not in the release's list yet. */
  environment: z.string().min(1),
  plannedDate: isoDateSchema.nullable().optional(),
  installed: z.boolean().optional(),
});
export type AddEnvironmentRequest = z.infer<typeof addEnvironmentSchema>;

/** `PATCH /api/releases/:id/environments/:envId` (auto-save). */
export const updateEnvironmentSchema = z
  .strictObject({
    installed: z.boolean().optional(),
    plannedDate: isoDateSchema.nullable().optional(),
  })
  .refine(
    (body) => body.installed !== undefined || body.plannedDate !== undefined,
    "Send installed and/or plannedDate",
  );
export type UpdateEnvironmentRequest = z.infer<typeof updateEnvironmentSchema>;

/** `PUT /api/releases/:id/environments/order`: every row ID of the release, in the new order. */
export const environmentOrderSchema = z.array(z.int().positive()).min(1);
export type EnvironmentOrderRequest = z.infer<typeof environmentOrderSchema>;

export const RELEASE_SORTS = ["date", "status"] as const;

/** Query of `GET /api/releases`. */
export const releaseListQuerySchema = z.strictObject({
  /** A user `sub`, or `mine` for the logged-in user. */
  responsible: z.string().min(1).optional(),
  /** Key of an application. */
  application: z.string().min(1).optional(),
  /**
   * `date` (default): by production date, earliest first, releases without one last.
   * `status`: by the rank of the status, highest first, releases without status last.
   */
  sort: z.enum(RELEASE_SORTS).default("date"),
});
export type ReleaseListQuery = z.infer<typeof releaseListQuerySchema>;

/** Values computed on read; never stored (specification, "Data Model"). */
const computedSchema = z.strictObject({
  /** Key of the highest-ranked checked environment (Q4). */
  status: z.string().nullable(),
  /** 0–1, or `null` without environments: shown as "n/a" (Q6). */
  progress: z.number().min(0).max(1).nullable(),
  behind: z.boolean(),
  complete: z.boolean(),
  /** Latest planned date of the production rows, if all have one (Q1). */
  productionDate: isoDateSchema.nullable(),
  /** Production dates shared with another release (Q8); empty when none. */
  overlapDates: z.array(isoDateSchema),
});

/** One item of `GET /api/releases`. */
export const releaseSummarySchema = z.strictObject({
  id: z.int().positive(),
  application: z.string(),
  releaseType: releaseTypeSchema,
  releaseNr: z.int(),
  version: z.string(),
  description: z.string().nullable(),
  responsible: z.string().nullable(),
  updatedAt: z.iso.datetime(),
  ...computedSchema.shape,
});
export type ReleaseSummary = z.infer<typeof releaseSummarySchema>;

/** `GET /api/releases/:id`, and the response of create and update. */
export const releaseDetailSchema = z.strictObject({
  ...releaseFieldsSchema.shape,
  version: z.string(),
  id: z.int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  environments: z.array(releaseEnvironmentSchema),
  ...computedSchema.shape,
});
export type ReleaseDetail = z.infer<typeof releaseDetailSchema>;

/** One item of `GET /api/public/releases`: only public fields (Q16). */
export const publicReleaseSchema = z.strictObject({
  id: z.int().positive(),
  applicationLabel: z.string(),
  productionDate: isoDateSchema,
  changes: z.string().nullable(),
});
export type PublicRelease = z.infer<typeof publicReleaseSchema>;

/** One item of `GET /api/users`. */
export const userOptionSchema = z.strictObject({
  sub: z.string(),
  displayName: z.string(),
});
export type UserOption = z.infer<typeof userOptionSchema>;

/**
 * `GET /api/auth/me`: the logged-in user. Never contains OIDC tokens. `csrfToken` goes into the
 * `x-csrf-token` header of state-changing requests.
 */
export const currentUserSchema = z.strictObject({
  sub: z.string(),
  displayName: z.string(),
  preferredUsername: z.string().nullable(),
  nickname: z.string().nullable(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  csrfToken: z.string().min(1),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

/** `GET /api/config`: the non-secret configuration (no repositories, no tokens). */
export const clientConfigSchema = z.strictObject({
  applications: z.array(z.strictObject({ key: z.string(), label: z.string() })),
  environments: z.array(environmentConfigSchema),
  defaultEnvironments: z.array(z.string()),
  fallbackColor: hexColorSchema,
});
export type ClientConfig = z.infer<typeof clientConfigSchema>;

/** `GET /api/templates/deployment-steps?type=app|infra`. */
export const deploymentStepsQuerySchema = z.strictObject({
  type: releaseTypeSchema,
});

export const deploymentStepsSchema = z.strictObject({
  type: releaseTypeSchema,
  markdown: z.string(),
});
export type DeploymentSteps = z.infer<typeof deploymentStepsSchema>;

/** Error body of 400, 404, 409, 500, 502 and 503 responses (401 from the guard has no message). */
export const apiErrorSchema = z.strictObject({
  error: z.enum([
    "bad_request",
    "not_found",
    "conflict",
    "internal",
    "github_unavailable",
    "github_rate_limited",
  ]),
  message: z.string(),
  /** For conflicts on unique fields: which field. */
  field: z.string().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
