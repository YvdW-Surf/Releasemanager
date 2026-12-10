import type {
  ClientConfig,
  ReleaseListQuery,
  ReleaseSummary,
  UserOption,
} from "@releasecalendar/shared";
import { Link, useSearchParams } from "react-router";
import { useClientConfig, useUsers } from "../api/reference.ts";
import { useReleases } from "../api/releases.ts";
import {
  ProgressBar,
  ReleaseWarnings,
  StatusBadge,
} from "../components/ReleaseIndicators.tsx";
import { EmptyState, ErrorMessage, Loading } from "../components/States.tsx";
import ui from "../components/ui.module.css";
import { applicationLabel, formatDate } from "../lib/format.ts";
import styles from "./Overview.module.css";
import { parseOverviewParams, toOverviewParams } from "./overview-params.ts";

/** All releases with status, progress and warnings (spec, "Authenticated Overview"). */
export function Overview() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = parseOverviewParams(searchParams);
  const config = useClientConfig();
  const users = useUsers();
  const releases = useReleases(query);

  const setQuery = (change: Partial<ReleaseListQuery>): void => {
    const next: ReleaseListQuery = { ...query, ...change };
    setSearchParams(toOverviewParams(next));
  };

  if (config.isPending) {
    return <Loading />;
  }
  if (config.isError) {
    return (
      <ErrorMessage
        error={config.error}
        onRetry={() => {
          void config.refetch();
        }}
      />
    );
  }

  return (
    <>
      <h1>Releases</h1>
      <Filters
        query={query}
        config={config.data}
        users={users.data ?? []}
        onChange={setQuery}
      />
      {users.isError && (
        <ErrorMessage
          error={users.error}
          onRetry={() => {
            void users.refetch();
          }}
        />
      )}
      {releases.isPending ? (
        <Loading label="Loading releases…" />
      ) : releases.isError ? (
        <ErrorMessage
          error={releases.error}
          onRetry={() => {
            void releases.refetch();
          }}
        />
      ) : releases.data.length === 0 ? (
        <EmptyState>
          {query.responsible !== undefined || query.application !== undefined
            ? "No releases match these filters."
            : "No releases yet. Use “New release” to plan one."}
        </EmptyState>
      ) : (
        <ReleaseTable
          releases={releases.data}
          config={config.data}
          users={users.data ?? []}
        />
      )}
    </>
  );
}

interface FiltersProps {
  readonly query: ReleaseListQuery;
  readonly config: ClientConfig;
  readonly users: readonly UserOption[];
  readonly onChange: (change: Partial<ReleaseListQuery>) => void;
}

function Filters({ query, config, users, onChange }: FiltersProps) {
  return (
    <div className={styles.filters} role="group" aria-label="Filters">
      <label className={ui.field}>
        <span className={ui.label}>Responsible</span>
        <select
          value={query.responsible ?? ""}
          onChange={(event) => {
            onChange({ responsible: optional(event.target.value) });
          }}
        >
          <option value="">Everyone</option>
          <option value="mine">Mine</option>
          {users.map((user) => (
            <option key={user.sub} value={user.sub}>
              {user.displayName}
            </option>
          ))}
        </select>
      </label>
      <label className={ui.field}>
        <span className={ui.label}>Application</span>
        <select
          value={query.application ?? ""}
          onChange={(event) => {
            onChange({ application: optional(event.target.value) });
          }}
        >
          <option value="">All applications</option>
          {config.applications.map((application) => (
            <option key={application.key} value={application.key}>
              {application.label}
            </option>
          ))}
        </select>
      </label>
      <label className={ui.field}>
        <span className={ui.label}>Sort by</span>
        <select
          value={query.sort}
          onChange={(event) => {
            onChange({
              sort: event.target.value === "status" ? "status" : "date",
            });
          }}
        >
          <option value="date">Production date</option>
          <option value="status">Status</option>
        </select>
      </label>
    </div>
  );
}

function optional(value: string): string | undefined {
  return value === "" ? undefined : value;
}

interface ReleaseTableProps {
  readonly releases: readonly ReleaseSummary[];
  readonly config: ClientConfig;
  readonly users: readonly UserOption[];
}

function ReleaseTable({ releases, config, users }: ReleaseTableProps) {
  const userName = (sub: string | null): string =>
    sub === null
      ? "—"
      : (users.find((user) => user.sub === sub)?.displayName ?? sub);

  return (
    <div className={styles.tableWrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Nr</th>
            <th scope="col">Release</th>
            <th scope="col">Production</th>
            <th scope="col">Status</th>
            <th scope="col">Progress</th>
            <th scope="col">Responsible</th>
          </tr>
        </thead>
        <tbody>
          {releases.map((release) => {
            const name = `${applicationLabel(release.application, config)} ${release.version}`;
            return (
              <tr
                key={release.id}
                className={release.behind ? styles.behind : undefined}
              >
                <td className={styles.number}>{release.releaseNr}</td>
                <td>
                  <Link to={`/releases/${String(release.id)}`}>{name}</Link>
                  <ReleaseWarnings
                    behind={release.behind}
                    overlapDates={release.overlapDates}
                  />
                  {release.description !== null && (
                    <div className={styles.description}>
                      {release.description}
                    </div>
                  )}
                </td>
                <td className={styles.date}>
                  {release.productionDate === null ? (
                    <span className={ui.muted}>Not planned</span>
                  ) : (
                    <time dateTime={release.productionDate}>
                      {formatDate(release.productionDate)}
                    </time>
                  )}
                </td>
                <td>
                  <StatusBadge status={release.status} config={config} />
                </td>
                <td>
                  <ProgressBar
                    progress={release.progress}
                    label={`Progress of ${name}`}
                  />
                </td>
                <td>{userName(release.responsible)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
