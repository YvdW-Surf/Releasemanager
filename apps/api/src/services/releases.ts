import {
  type AddEnvironmentRequest,
  type CreateReleaseRequest,
  type EnvironmentConfig,
  findOverlaps,
  getProductionDate,
  getProgress,
  getStatus,
  isBehind,
  isComplete,
  type IsoDate,
  type PublicRelease,
  type ReleaseDetail,
  type ReleaseEnvironment,
  type ReleaseListQuery,
  type ReleaseSummary,
  toReleaseDate,
  type UpdateEnvironmentRequest,
  type UpdateReleaseRequest,
} from "@releasecalendar/shared";
import { and, asc, eq, ne, or } from "drizzle-orm";
import type { AppConfig } from "../config/schema.ts";
import type { Db } from "../db/client.ts";
import { releaseEnvironments, releases, users } from "../db/schema.ts";
import { fail, ok, type Result } from "./result.ts";
import type { DeploymentTemplates } from "./templates.ts";

type ReleaseRow = typeof releases.$inferSelect;
type EnvironmentRow = typeof releaseEnvironments.$inferSelect;

/** Filters of the overview, with `mine` already replaced by a user `sub`. */
export type ReleaseFilter = Omit<ReleaseListQuery, "responsible"> & {
  readonly responsible?: string;
};

export interface ReleaseServiceOptions {
  readonly db: Db;
  readonly config: Pick<
    AppConfig,
    "applications" | "environments" | "defaultEnvironments"
  >;
  readonly templates: DeploymentTemplates;
  readonly now?: () => Date;
}

const notFound = <T>(): Result<T> =>
  fail({ error: "not_found", message: "Release not found" });

/**
 * Releases and their environment checklists (specification, "Release Management").
 * Status, progress, behind, complete, production date and overlaps are computed on every
 * read with the rules from @releasecalendar/shared; nothing computed is stored.
 * Auto-save operations on environment rows do not change `updatedAt` (Q10).
 */
export class ReleaseService {
  readonly #db: Db;
  readonly #config: ReleaseServiceOptions["config"];
  readonly #templates: DeploymentTemplates;
  readonly #now: () => Date;

  constructor({ db, config, templates, now }: ReleaseServiceOptions) {
    this.#db = db;
    this.#config = config;
    this.#templates = templates;
    this.#now = now ?? (() => new Date());
  }

  list(filter: ReleaseFilter): ReleaseSummary[] {
    const all = this.#loadAll();
    const overlaps = findOverlaps(all, this.#config.environments);
    const today = this.#today();

    const summaries = all
      .filter(
        ({ release }) =>
          (filter.responsible === undefined ||
            release.responsible === filter.responsible) &&
          (filter.application === undefined ||
            release.application === filter.application),
      )
      .map(({ release, environments }) =>
        toSummary(
          release,
          this.#computed(environments, today, overlaps.get(release.id)),
        ),
      );

    return summaries.sort(
      filter.sort === "status" ? this.#byStatus : byProductionDate,
    );
  }

  /** Releases with a production date, earliest first; only public fields (Q16). */
  listPublic(): PublicRelease[] {
    const labels = new Map(
      this.#config.applications.map((application) => [
        application.key,
        application.label,
      ]),
    );
    return this.#loadAll()
      .flatMap(({ release, environments }) => {
        const productionDate = getProductionDate(
          environments,
          this.#config.environments,
        );
        return productionDate === null
          ? []
          : [
              {
                id: release.id,
                applicationLabel:
                  labels.get(release.application) ?? release.application,
                productionDate,
                changes: release.changes,
              },
            ];
      })
      .sort(
        (a, b) =>
          compareText(a.productionDate, b.productionDate) || a.id - b.id,
      );
  }

  /** Versions already in the calendar for an application (to hide those GitHub releases). */
  versionsOf(application: string): ReadonlySet<string> {
    return new Set(
      this.#db
        .select({ version: releases.version })
        .from(releases)
        .where(eq(releases.application, application))
        .all()
        .map((row) => row.version),
    );
  }

  get(id: number): Result<ReleaseDetail> {
    const all = this.#loadAll();
    const found = all.find(({ release }) => release.id === id);
    if (found === undefined) {
      return notFound();
    }
    const overlaps = findOverlaps(all, this.#config.environments);
    return ok(
      toDetail(
        found.release,
        found.environments,
        this.#computed(found.environments, this.#today(), overlaps.get(id)),
      ),
    );
  }

  create(input: CreateReleaseRequest, creator: string): Result<ReleaseDetail> {
    const releaseType = input.releaseType ?? "app";
    const responsible =
      input.responsible === undefined ? creator : input.responsible;
    const tagDefault = String(input.releaseNr);

    const created = this.#db.transaction((tx): Result<number> => {
      const invalid =
        this.#checkApplication(input.application) ??
        this.#checkResponsible(responsible) ??
        this.#checkUnique(input.application, input.releaseNr, input.version);
      if (invalid !== undefined) {
        return fail(invalid);
      }

      const timestamp = this.#now().toISOString();
      const inserted = tx
        .insert(releases)
        .values({
          application: input.application,
          releaseType,
          releaseNr: input.releaseNr,
          version: input.version,
          previousVersion: input.previousVersion ?? null,
          description: input.description ?? null,
          deployTag: input.deployTag ?? tagDefault,
          environmentsTag: input.environmentsTag ?? tagDefault,
          changes: input.changes ?? null,
          deploymentSteps:
            input.deploymentSteps === undefined
              ? this.#templates[releaseType]
              : input.deploymentSteps,
          rollbackInfo: input.rollbackInfo ?? null,
          responsible,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .returning({ id: releases.id })
        .get();

      const defaults = this.#config.defaultEnvironments;
      if (defaults.length > 0) {
        tx.insert(releaseEnvironments)
          .values(
            defaults.map((environment, index) => ({
              releaseId: inserted.id,
              environment,
              sortOrder: index,
            })),
          )
          .run();
      }
      return ok(inserted.id);
    });

    return created.ok ? this.get(created.value) : created;
  }

  /** Manual save. Fails with 409 when `updatedAt` is not the stored value any more. */
  update(id: number, input: UpdateReleaseRequest): Result<ReleaseDetail> {
    const updated = this.#db.transaction((tx): Result<null> => {
      const current = tx
        .select({ updatedAt: releases.updatedAt })
        .from(releases)
        .where(eq(releases.id, id))
        .get();
      if (current === undefined) {
        return notFound();
      }
      if (current.updatedAt !== input.updatedAt) {
        return fail({
          error: "conflict",
          message:
            "The release was changed by someone else since you started editing. Reload it and try again.",
        });
      }
      const invalid =
        this.#checkApplication(input.application) ??
        this.#checkResponsible(input.responsible) ??
        this.#checkUnique(
          input.application,
          input.releaseNr,
          input.version,
          id,
        );
      if (invalid !== undefined) {
        return fail(invalid);
      }

      const { updatedAt: _startedFrom, ...fields } = input;
      tx.update(releases)
        .set({
          ...fields,
          updatedAt: nextTimestamp(this.#now(), current.updatedAt),
        })
        .where(eq(releases.id, id))
        .run();
      return ok(null);
    });

    return updated.ok ? this.get(id) : updated;
  }

  delete(id: number): Result<null> {
    const deleted = this.#db
      .delete(releases)
      .where(eq(releases.id, id))
      .returning({ id: releases.id })
      .all();
    return deleted.length === 0 ? notFound() : ok(null);
  }

  addEnvironment(
    releaseId: number,
    input: AddEnvironmentRequest,
  ): Result<ReleaseEnvironment> {
    return this.#db.transaction((tx) => {
      if (!this.#exists(releaseId)) {
        return notFound();
      }
      if (
        !this.#config.environments.some((env) => env.key === input.environment)
      ) {
        return fail({
          error: "bad_request",
          message: `Unknown environment "${input.environment}"`,
        });
      }
      const rows = this.#environmentRows(releaseId);
      if (rows.some((row) => row.environment === input.environment)) {
        return fail({
          error: "conflict",
          field: "environment",
          message: `Environment "${input.environment}" is already in the list`,
        });
      }

      const row = tx
        .insert(releaseEnvironments)
        .values({
          releaseId,
          environment: input.environment,
          plannedDate: input.plannedDate ?? null,
          installed: input.installed ?? false,
          sortOrder: Math.max(-1, ...rows.map((r) => r.sortOrder)) + 1,
        })
        .returning()
        .get();
      return ok(toEnvironment(row));
    });
  }

  /** Auto-save of the checkbox and/or planned date. */
  updateEnvironment(
    releaseId: number,
    environmentId: number,
    input: UpdateEnvironmentRequest,
  ): Result<ReleaseEnvironment> {
    const [row] = this.#db
      .update(releaseEnvironments)
      .set({
        ...(input.installed === undefined
          ? {}
          : { installed: input.installed }),
        ...(input.plannedDate === undefined
          ? {}
          : { plannedDate: input.plannedDate }),
      })
      .where(this.#environmentWhere(releaseId, environmentId))
      .returning()
      .all();
    return row === undefined
      ? this.#environmentNotFound()
      : ok(toEnvironment(row));
  }

  removeEnvironment(releaseId: number, environmentId: number): Result<null> {
    const deleted = this.#db
      .delete(releaseEnvironments)
      .where(this.#environmentWhere(releaseId, environmentId))
      .returning({ id: releaseEnvironments.id })
      .all();
    return deleted.length === 0 ? this.#environmentNotFound() : ok(null);
  }

  /** Auto-save of a new order: `ids` must be exactly the release's row IDs. */
  reorderEnvironments(
    releaseId: number,
    ids: readonly number[],
  ): Result<ReleaseEnvironment[]> {
    return this.#db.transaction((tx) => {
      if (!this.#exists(releaseId)) {
        return notFound();
      }
      const current = new Set(
        this.#environmentRows(releaseId).map((r) => r.id),
      );
      const requested = new Set(ids);
      if (
        requested.size !== ids.length ||
        requested.size !== current.size ||
        ids.some((id) => !current.has(id))
      ) {
        return fail({
          error: "bad_request",
          message:
            "The order must contain every environment row of the release exactly once",
        });
      }
      ids.forEach((id, index) => {
        tx.update(releaseEnvironments)
          .set({ sortOrder: index })
          .where(eq(releaseEnvironments.id, id))
          .run();
      });
      return ok(this.#environmentRows(releaseId).map(toEnvironment));
    });
  }

  #loadAll(): {
    release: ReleaseRow;
    environments: ReleaseEnvironment[];
    id: number;
  }[] {
    const rowsByRelease = new Map<number, ReleaseEnvironment[]>();
    for (const row of this.#db
      .select()
      .from(releaseEnvironments)
      .orderBy(
        asc(releaseEnvironments.releaseId),
        asc(releaseEnvironments.sortOrder),
        asc(releaseEnvironments.id),
      )
      .all()) {
      const list = rowsByRelease.get(row.releaseId) ?? [];
      list.push(toEnvironment(row));
      rowsByRelease.set(row.releaseId, list);
    }
    return this.#db
      .select()
      .from(releases)
      .all()
      .map((release) => ({
        id: release.id,
        release,
        environments: rowsByRelease.get(release.id) ?? [],
      }));
  }

  #computed(
    environments: readonly ReleaseEnvironment[],
    today: IsoDate,
    overlapDates: readonly IsoDate[] | undefined,
  ) {
    const configured = this.#config.environments;
    return {
      status: getStatus(environments, configured),
      progress: getProgress(environments),
      behind: isBehind(environments, today),
      complete: isComplete(environments, configured),
      productionDate: getProductionDate(environments, configured),
      overlapDates: [...(overlapDates ?? [])],
    };
  }

  #today(): IsoDate {
    return toReleaseDate(this.#now());
  }

  /** Highest status rank first; releases without status last. */
  readonly #byStatus = (a: ReleaseSummary, b: ReleaseSummary): number => {
    const rank = (status: string | null): number =>
      rankOf(status, this.#config.environments);
    return rank(b.status) - rank(a.status) || byProductionDate(a, b);
  };

  #checkApplication(application: string) {
    return this.#config.applications.some((app) => app.key === application)
      ? undefined
      : ({
          error: "bad_request",
          message: `Unknown application "${application}"`,
        } as const);
  }

  #checkResponsible(responsible: string | null) {
    if (responsible === null) {
      return undefined;
    }
    const user = this.#db
      .select({ sub: users.sub })
      .from(users)
      .where(eq(users.sub, responsible))
      .get();
    return user === undefined
      ? ({
          error: "bad_request",
          message:
            "The responsible person must be a user who has logged in before",
        } as const)
      : undefined;
  }

  /** Release number and version are unique per application (Q26). */
  #checkUnique(
    application: string,
    releaseNr: number,
    version: string,
    exceptId?: number,
  ) {
    const clash = this.#db
      .select({ releaseNr: releases.releaseNr, version: releases.version })
      .from(releases)
      .where(
        and(
          eq(releases.application, application),
          or(eq(releases.releaseNr, releaseNr), eq(releases.version, version)),
          exceptId === undefined ? undefined : ne(releases.id, exceptId),
        ),
      )
      .get();
    if (clash === undefined) {
      return undefined;
    }
    const field = clash.releaseNr === releaseNr ? "releaseNr" : "version";
    return {
      error: "conflict",
      field,
      message:
        field === "releaseNr"
          ? `Release number ${String(releaseNr)} already exists for this application`
          : `Version "${version}" already exists for this application`,
    } as const;
  }

  #exists(id: number): boolean {
    return (
      this.#db
        .select({ id: releases.id })
        .from(releases)
        .where(eq(releases.id, id))
        .get() !== undefined
    );
  }

  #environmentRows(releaseId: number): EnvironmentRow[] {
    return this.#db
      .select()
      .from(releaseEnvironments)
      .where(eq(releaseEnvironments.releaseId, releaseId))
      .orderBy(asc(releaseEnvironments.sortOrder), asc(releaseEnvironments.id))
      .all();
  }

  #environmentWhere(releaseId: number, environmentId: number) {
    return and(
      eq(releaseEnvironments.id, environmentId),
      eq(releaseEnvironments.releaseId, releaseId),
    );
  }

  #environmentNotFound<T>(): Result<T> {
    return fail({
      error: "not_found",
      message: "Environment row not found for this release",
    });
  }
}

type Computed = Pick<
  ReleaseSummary,
  | "status"
  | "progress"
  | "behind"
  | "complete"
  | "productionDate"
  | "overlapDates"
>;

function toSummary(release: ReleaseRow, computed: Computed): ReleaseSummary {
  return {
    id: release.id,
    application: release.application,
    releaseType: release.releaseType,
    releaseNr: release.releaseNr,
    version: release.version,
    description: release.description,
    responsible: release.responsible,
    updatedAt: release.updatedAt,
    ...computed,
  };
}

function toDetail(
  release: ReleaseRow,
  environments: ReleaseEnvironment[],
  computed: Computed,
): ReleaseDetail {
  return {
    id: release.id,
    application: release.application,
    releaseType: release.releaseType,
    releaseNr: release.releaseNr,
    version: release.version,
    previousVersion: release.previousVersion,
    description: release.description,
    deployTag: release.deployTag,
    environmentsTag: release.environmentsTag,
    changes: release.changes,
    deploymentSteps: release.deploymentSteps,
    rollbackInfo: release.rollbackInfo,
    responsible: release.responsible,
    createdAt: release.createdAt,
    updatedAt: release.updatedAt,
    environments,
    ...computed,
  };
}

function toEnvironment(row: EnvironmentRow): ReleaseEnvironment {
  return {
    id: row.id,
    environment: row.environment,
    plannedDate: row.plannedDate,
    installed: row.installed,
    sortOrder: row.sortOrder,
  };
}

/** Earliest production date first, releases without one last; then by release number. */
function byProductionDate(a: ReleaseSummary, b: ReleaseSummary): number {
  if (a.productionDate !== b.productionDate) {
    if (a.productionDate === null) {
      return 1;
    }
    if (b.productionDate === null) {
      return -1;
    }
    return compareText(a.productionDate, b.productionDate);
  }
  return a.releaseNr - b.releaseNr || a.id - b.id;
}

function rankOf(
  status: string | null,
  environments: readonly EnvironmentConfig[],
): number {
  const rank = environments.find((env) => env.key === status)?.rank;
  return rank ?? Number.NEGATIVE_INFINITY;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The new `updatedAt`: now, but always later than the previous value, so two saves in the
 * same millisecond still get different values and the 409 check keeps working.
 */
function nextTimestamp(now: Date, previous: string): string {
  const after = new Date(previous).getTime() + 1;
  return new Date(Math.max(now.getTime(), after)).toISOString();
}
