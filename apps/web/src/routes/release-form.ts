import {
  createReleaseSchema,
  updateReleaseSchema,
  type CreateReleaseRequest,
  type ReleaseDetail,
  type ReleaseType,
  type UpdateReleaseRequest,
} from "@releasecalendar/shared";
import { ApiRequestError } from "../api/client.ts";

// Form state of the release fields: strings, as the inputs hold them. Converted to API requests
// and validated with the shared schemas before sending, so the user sees mistakes per field.

export interface ReleaseDraft {
  readonly application: string;
  readonly releaseType: ReleaseType;
  readonly releaseNr: string;
  readonly version: string;
  readonly previousVersion: string;
  readonly description: string;
  readonly deployTag: string;
  readonly environmentsTag: string;
  readonly changes: string;
  readonly deploymentSteps: string;
  readonly rollbackInfo: string;
  readonly responsible: string;
}

export type DraftField = keyof ReleaseDraft;
export type FieldErrors = Partial<Record<DraftField, string>>;

export type FormResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: FieldErrors };

export function emptyDraft(responsible: string): ReleaseDraft {
  return {
    application: "",
    releaseType: "app",
    releaseNr: "",
    version: "",
    previousVersion: "",
    description: "",
    deployTag: "",
    environmentsTag: "",
    changes: "",
    deploymentSteps: "",
    rollbackInfo: "",
    responsible,
  };
}

export function draftFromRelease(release: ReleaseDetail): ReleaseDraft {
  return {
    application: release.application,
    releaseType: release.releaseType,
    releaseNr: String(release.releaseNr),
    version: release.version,
    previousVersion: release.previousVersion ?? "",
    description: release.description ?? "",
    deployTag: release.deployTag ?? "",
    environmentsTag: release.environmentsTag ?? "",
    changes: release.changes ?? "",
    deploymentSteps: release.deploymentSteps ?? "",
    rollbackInfo: release.rollbackInfo ?? "",
    responsible: release.responsible ?? "",
  };
}

/** True when the draft differs from the saved release. */
export function isDirty(draft: ReleaseDraft, release: ReleaseDetail): boolean {
  const saved = draftFromRelease(release);
  return DRAFT_FIELDS.filter(isDraftField).some(
    (field) => saved[field] !== draft[field],
  );
}

/** `POST /api/releases`. Empty tags and responsible are left out, so the API defaults apply. */
export function toCreateRequest(
  draft: ReleaseDraft,
): FormResult<CreateReleaseRequest> {
  const releaseNr = parseReleaseNr(draft.releaseNr);
  const body = {
    application: draft.application,
    releaseType: draft.releaseType,
    releaseNr: releaseNr ?? Number.NaN,
    version: draft.version.trim(),
    previousVersion: textOrNull(draft.previousVersion),
    description: textOrNull(draft.description),
    changes: textOrNull(draft.changes),
    ...(draft.deployTag.trim() === ""
      ? {}
      : { deployTag: draft.deployTag.trim() }),
    ...(draft.environmentsTag.trim() === ""
      ? {}
      : { environmentsTag: draft.environmentsTag.trim() }),
    ...(draft.responsible === "" ? {} : { responsible: draft.responsible }),
  };
  return validate(createReleaseSchema.safeParse(body), releaseNr);
}

/** `PUT /api/releases/:id`: every field, plus the `updatedAt` the edit started from. */
export function toUpdateRequest(
  draft: ReleaseDraft,
  updatedAt: string,
): FormResult<UpdateReleaseRequest> {
  const releaseNr = parseReleaseNr(draft.releaseNr);
  const body = {
    application: draft.application,
    releaseType: draft.releaseType,
    releaseNr: releaseNr ?? Number.NaN,
    version: draft.version.trim(),
    previousVersion: textOrNull(draft.previousVersion),
    description: textOrNull(draft.description),
    deployTag: textOrNull(draft.deployTag),
    environmentsTag: textOrNull(draft.environmentsTag),
    changes: textOrNull(draft.changes),
    deploymentSteps: textOrNull(draft.deploymentSteps),
    rollbackInfo: textOrNull(draft.rollbackInfo),
    responsible: textOrNull(draft.responsible),
    updatedAt,
  };
  return validate(updateReleaseSchema.safeParse(body), releaseNr);
}

/** True when any field has an error. Fixed fields are removed from the object, not set to undefined. */
export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** For a 409 on a unique field (release number, version): which field. */
export function conflictField(error: unknown): DraftField | undefined {
  if (!(error instanceof ApiRequestError) || error.status !== 409) {
    return undefined;
  }
  const field = error.body?.field;
  return field === "releaseNr" || field === "version" ? field : undefined;
}

interface ParseResult<T> {
  readonly success: boolean;
  readonly data?: T;
  readonly error?: {
    readonly issues: readonly {
      readonly path: readonly PropertyKey[];
      readonly message: string;
    }[];
  };
}

function validate<T>(
  result: ParseResult<T>,
  releaseNr: number | undefined,
): FormResult<T> {
  if (result.success && result.data !== undefined) {
    return { ok: true, value: result.data };
  }
  const errors: FieldErrors = {};
  for (const issue of result.error?.issues ?? []) {
    const field = issue.path[0];
    if (typeof field === "string" && isDraftField(field)) {
      errors[field] ??= FIELD_MESSAGES[field] ?? issue.message;
    }
  }
  if (releaseNr === undefined) {
    errors.releaseNr = FIELD_MESSAGES.releaseNr;
  }
  return { ok: false, errors };
}

/** Clearer than Zod's default messages for the fields a user gets wrong most. */
const FIELD_MESSAGES: FieldErrors = {
  application: "Choose an application.",
  releaseNr: "Enter a whole number greater than 0.",
  version: "Enter a version (at most 100 characters).",
};

const DRAFT_FIELDS: readonly string[] = Object.keys(emptyDraft(""));

function isDraftField(value: string): value is DraftField {
  return DRAFT_FIELDS.includes(value);
}

function parseReleaseNr(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^\d{1,9}$/.test(trimmed)) {
    return undefined;
  }
  const number = Number(trimmed);
  return number > 0 ? number : undefined;
}

function textOrNull(value: string): string | null {
  return value.trim() === "" ? null : value;
}
