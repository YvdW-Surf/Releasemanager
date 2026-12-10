import type { ClientConfig, IsoDate } from "@releasecalendar/shared";

// Display helpers. Pure functions, so they are easy to test.

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** `2026-12-16` → `Wed, 16 Dec 2026`. The date is a calendar date, so it is read as UTC. */
export function formatDate(date: IsoDate | null): string {
  if (date === null) {
    return "No date";
  }
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

/** 0.375 → `38%`; `null` (no environments) → `n/a` (Q6). */
export function formatProgress(progress: number | null): string {
  return progress === null ? "n/a" : `${String(Math.round(progress * 100))}%`;
}

export interface EnvironmentDisplay {
  readonly label: string;
  readonly color: string;
  /** Black or white, whichever is easier to read on `color`. */
  readonly textColor: string;
}

/** Label and colour of an environment key; unknown keys show the key with the fallback colour. */
export function environmentDisplay(
  key: string,
  config: ClientConfig,
): EnvironmentDisplay {
  const environment = config.environments.find((item) => item.key === key);
  const color = environment?.color ?? config.fallbackColor;
  return {
    label: environment?.label ?? key,
    color,
    textColor: readableTextColor(color),
  };
}

/** `#rgb` or `#rrggbb` (validated by the config schema) → `#000000` or `#ffffff`. */
export function readableTextColor(hex: string): string {
  const digits =
    hex.length === 4
      ? hex
          .slice(1)
          .split("")
          .map((digit) => digit + digit)
          .join("")
      : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map(
    (start) => parseInt(digits.slice(start, start + 2), 16) / 255,
  );
  if (r === undefined || g === undefined || b === undefined) {
    return "#000000";
  }
  // Relative luminance (WCAG 2), compared with the point where black and white contrast equally.
  const linear = (value: number): number =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  const luminance =
    0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return luminance > 0.179 ? "#000000" : "#ffffff";
}

/** Label of an application key. */
export function applicationLabel(key: string, config: ClientConfig): string {
  return config.applications.find((item) => item.key === key)?.label ?? key;
}
