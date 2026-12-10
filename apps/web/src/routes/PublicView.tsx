import { useSearchParams } from "react-router";
import { usePublicReleases } from "../api/releases.ts";
import { Markdown } from "../components/Markdown.tsx";
import { EmptyState, ErrorMessage, Loading } from "../components/States.tsx";
import ui from "../components/ui.module.css";
import { formatDate } from "../lib/format.ts";
import styles from "./PublicView.module.css";

/** Compact list of releases with a production date, for everyone (spec, "Public View"). */
export function PublicView() {
  const [searchParams] = useSearchParams();
  const releases = usePublicReleases();

  return (
    <>
      <h1>Releases</h1>
      {searchParams.get("login") === "failed" && (
        <div role="alert" className={ui.error}>
          Logging in failed. Try again; if it keeps failing, contact the team.
        </div>
      )}
      {releases.isPending ? (
        <Loading />
      ) : releases.isError ? (
        <ErrorMessage
          error={releases.error}
          onRetry={() => {
            void releases.refetch();
          }}
        />
      ) : releases.data.length === 0 ? (
        <EmptyState>No releases with a production date yet.</EmptyState>
      ) : (
        <ul className={styles.list}>
          {releases.data.map((release) => (
            <li key={release.id} className={ui.card}>
              <div className={styles.heading}>
                <strong>{release.applicationLabel}</strong>
                <time dateTime={release.productionDate}>
                  {formatDate(release.productionDate)}
                </time>
              </div>
              {release.changes !== null && release.changes.trim() !== "" && (
                <details>
                  <summary>Changes</summary>
                  <Markdown source={release.changes} />
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
