import type {
  EnvironmentConfig,
  IsoDate,
  ReleaseEnvironment,
} from "./schemas.ts";

// Release status rules, as decided in docs/architecture/DATA-FLOW.md
// ("Release status rules") and docs/architecture/OPEN-QUESTIONS.md (Q1–Q10, Q28).
// All functions are pure: "today" is passed in, never read from the clock.

/** Time zone that defines "today" for release dates (Q7). */
export const RELEASE_TIME_ZONE = "Europe/Amsterdam";

/** A release reduced to what the overlap check needs. */
export interface ReleaseWithEnvironments {
  readonly id: number;
  readonly environments: readonly ReleaseEnvironment[];
}

/** The calendar date of `instant` in the Europe/Amsterdam time zone. */
export function toReleaseDate(instant: Date): IsoDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RELEASE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);

  const part = (type: Intl.DateTimeFormatPartTypes): string => {
    const found = parts.find((candidate) => candidate.type === type);
    if (found === undefined) {
      throw new Error(
        `Date part "${type}" missing for ${instant.toISOString()}`,
      );
    }
    return found.value;
  };

  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * Key of the checked environment with the highest rank, or `null` if no ranked environment
 * is checked. Environments without a rank (or unknown to the configuration) are ignored (Q4).
 * With equal ranks, the first row in the release's order wins.
 */
export function getStatus(
  rows: readonly ReleaseEnvironment[],
  environments: readonly EnvironmentConfig[],
): string | null {
  const byKey = indexByKey(environments);
  let best: { key: string; rank: number } | null = null;

  for (const row of rows) {
    const rank = byKey.get(row.environment)?.rank;
    if (!row.installed || rank === undefined) {
      continue;
    }
    if (best === null || rank > best.rank) {
      best = { key: row.environment, rank };
    }
  }

  return best?.key ?? null;
}

/**
 * Checked rows divided by all rows, from 0 to 1.
 * `null` when the release has no environments: the UI shows "n/a" (Q6).
 */
export function getProgress(
  rows: readonly ReleaseEnvironment[],
): number | null {
  if (rows.length === 0) {
    return null;
  }
  const installed = rows.filter((row) => row.installed).length;
  return installed / rows.length;
}

/** True if any unchecked environment has a planned date before `today` (Q7). */
export function isBehind(
  rows: readonly ReleaseEnvironment[],
  today: IsoDate,
): boolean {
  return rows.some(
    (row) =>
      !row.installed && row.plannedDate !== null && row.plannedDate < today,
  );
}

/**
 * True if the release has at least one production row and all of them are checked.
 * Only production rows in the release's own list count (Q3, Q28).
 */
export function isComplete(
  rows: readonly ReleaseEnvironment[],
  environments: readonly EnvironmentConfig[],
): boolean {
  const production = productionRows(rows, environments);
  return production.length > 0 && production.every((row) => row.installed);
}

/**
 * The latest planned date of the release's production rows, or `null` if the release has no
 * production rows or any of them has no planned date (Q1, Q28).
 */
export function getProductionDate(
  rows: readonly ReleaseEnvironment[],
  environments: readonly EnvironmentConfig[],
): IsoDate | null {
  const production = productionRows(rows, environments);
  if (production.length === 0) {
    return null;
  }

  let latest: IsoDate | null = null;
  for (const row of production) {
    if (row.plannedDate === null) {
      return null;
    }
    if (latest === null || row.plannedDate > latest) {
      latest = row.plannedDate;
    }
  }
  return latest;
}

/**
 * Releases that share a production-environment planned date with another release (Q8).
 * Returns, per overlapping release id, the overlapping dates in ascending order.
 * Releases without overlaps are not in the map. Two production rows of the same release
 * on the same date are not an overlap.
 */
export function findOverlaps(
  releases: readonly ReleaseWithEnvironments[],
  environments: readonly EnvironmentConfig[],
): ReadonlyMap<number, readonly IsoDate[]> {
  const releasesByDate = new Map<IsoDate, Set<number>>();

  for (const release of releases) {
    for (const row of productionRows(release.environments, environments)) {
      if (row.plannedDate === null) {
        continue;
      }
      const ids = releasesByDate.get(row.plannedDate) ?? new Set<number>();
      ids.add(release.id);
      releasesByDate.set(row.plannedDate, ids);
    }
  }

  const datesByRelease = new Map<number, IsoDate[]>();
  for (const [date, ids] of releasesByDate) {
    if (ids.size < 2) {
      continue;
    }
    for (const id of ids) {
      const dates = datesByRelease.get(id) ?? [];
      dates.push(date);
      datesByRelease.set(id, dates);
    }
  }

  for (const dates of datesByRelease.values()) {
    dates.sort();
  }
  return datesByRelease;
}

function indexByKey(
  environments: readonly EnvironmentConfig[],
): ReadonlyMap<string, EnvironmentConfig> {
  return new Map(
    environments.map((environment) => [environment.key, environment]),
  );
}

function productionRows(
  rows: readonly ReleaseEnvironment[],
  environments: readonly EnvironmentConfig[],
): ReleaseEnvironment[] {
  const byKey = indexByKey(environments);
  return rows.filter((row) => byKey.get(row.environment)?.production === true);
}
