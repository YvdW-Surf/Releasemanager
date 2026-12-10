import type { ClientConfig, IsoDate } from "@releasecalendar/shared";
import {
  environmentDisplay,
  formatDate,
  formatProgress,
} from "../lib/format.ts";
import styles from "./ReleaseIndicators.module.css";

/**
 * The status environment as a badge in its configured colour. The colour is set through
 * React's `style` prop (CSSOM), which `style-src 'self'` allows (ADR-0015, to verify with the
 * CSP header in Phase 8). Colours are validated hex values (Q17).
 */
export function StatusBadge({
  status,
  config,
}: {
  readonly status: string | null;
  readonly config: ClientConfig;
}) {
  if (status === null) {
    return <span className={styles.noStatus}>Not started</span>;
  }
  const display = environmentDisplay(status, config);
  return (
    <span
      className={styles.badge}
      style={{ backgroundColor: display.color, color: display.textColor }}
    >
      {display.label}
    </span>
  );
}

/** A coloured dot for an environment label, for lists where a full badge is too heavy. */
export function EnvironmentLabel({
  environment,
  config,
}: {
  readonly environment: string;
  readonly config: ClientConfig;
}) {
  const display = environmentDisplay(environment, config);
  return (
    <span className={styles.environment}>
      <span
        className={styles.dot}
        style={{ backgroundColor: display.color }}
        aria-hidden="true"
      />
      {display.label}
    </span>
  );
}

export function ProgressBar({
  progress,
  label,
}: {
  readonly progress: number | null;
  /** Accessible name, for example "Progress of release 12". */
  readonly label: string;
}) {
  const text = formatProgress(progress);
  return (
    <span className={styles.progress}>
      {progress !== null && (
        <progress value={progress} max={1} aria-label={label}>
          {text}
        </progress>
      )}
      <span aria-hidden={progress !== null}>{text}</span>
    </span>
  );
}

/** "Behind schedule" and "Overlaps" labels (spec, "Authenticated Overview"). */
export function ReleaseWarnings({
  behind,
  overlapDates,
}: {
  readonly behind: boolean;
  readonly overlapDates: readonly IsoDate[];
}) {
  if (!behind && overlapDates.length === 0) {
    return null;
  }
  return (
    <span className={styles.warnings}>
      {behind && <span className={styles.warning}>Behind schedule</span>}
      {overlapDates.length > 0 && (
        <span className={styles.warning}>
          Overlaps with another release on{" "}
          {overlapDates.map(formatDate).join(", ")}
        </span>
      )}
    </span>
  );
}
