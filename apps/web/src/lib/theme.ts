// Light/dark/auto mode (ADR-0015). The choice is a UI preference, not sensitive data, so it
// may live in localStorage. "auto" follows the OS through `prefers-color-scheme` in CSS.

export const THEMES = ["auto", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = "releasecalendar.theme";

function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value);
}

export function readTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isTheme(stored) ? stored : "auto";
  } catch {
    // Storage can be blocked by the browser; the OS setting still applies.
    return "auto";
  }
}

/** Stores the choice and applies it: `data-theme` on <html> overrides the OS setting. */
export function applyTheme(theme: Theme): void {
  if (theme === "auto") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Not stored; it still applies until the page is reloaded.
  }
}

export function nextTheme(theme: Theme): Theme {
  const index = THEMES.indexOf(theme);
  return THEMES[(index + 1) % THEMES.length] ?? "auto";
}
