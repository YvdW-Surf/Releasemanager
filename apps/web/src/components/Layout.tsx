import { useState } from "react";
import {
  Link,
  Outlet,
  isRouteErrorResponse,
  useNavigate,
  useRouteError,
} from "react-router";
import { LOGIN_URL, useCurrentUser, useLogout } from "../api/session.ts";
import { applyTheme, nextTheme, readTheme, type Theme } from "../lib/theme.ts";
import styles from "./Layout.module.css";
import { errorText } from "./States.tsx";
import { useToast } from "./Toasts.tsx";
import ui from "./ui.module.css";

/** Header (app name, account, theme switcher) around every page. */
export function Layout() {
  return (
    <>
      <Header />
      <main className={styles.main}>
        <Outlet />
      </main>
    </>
  );
}

function Header() {
  const user = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const toast = useToast();

  return (
    <header className={styles.header}>
      <Link to="/" className={styles.brand}>
        ReleaseCalendar
      </Link>
      <nav className={styles.account} aria-label="Account">
        {user.data !== undefined && user.data !== null && (
          <>
            <Link to="/releases/new" className={ui.primary}>
              New release
            </Link>
            <span className={styles.user}>{user.data.displayName}</span>
            <button
              type="button"
              disabled={logout.isPending}
              onClick={() => {
                logout.mutate(undefined, {
                  onSuccess: () => {
                    void navigate("/");
                  },
                  onError: (error) => {
                    toast({
                      message: `Logging out failed: ${errorText(error)}`,
                    });
                  },
                });
              }}
            >
              Log out
            </button>
          </>
        )}
        {user.data === null && (
          // A full page load, not client-side routing: the API redirects to the login page.
          <a href={LOGIN_URL} className={ui.primary}>
            Log in
          </a>
        )}
        <ThemeSwitcher />
      </nav>
    </header>
  );
}

const THEME_NAMES: Record<Theme, string> = {
  auto: "automatic (follows your system)",
  light: "light",
  dark: "dark",
};

/** Cycles auto → light → dark. Starts from the stored choice (main.tsx applies it at startup). */
function ThemeSwitcher() {
  const [theme, setTheme] = useState<Theme>(readTheme);

  return (
    <button
      type="button"
      className={styles.theme}
      aria-label={`Colour theme: ${THEME_NAMES[theme]}. Change theme`}
      title={`Theme: ${THEME_NAMES[theme]}`}
      onClick={() => {
        const next = nextTheme(theme);
        applyTheme(next);
        setTheme(next);
      }}
    >
      <ThemeIcon theme={theme} />
    </button>
  );
}

function ThemeIcon({ theme }: { readonly theme: Theme }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    "aria-hidden": true,
  } as const;
  switch (theme) {
    case "light":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
    case "dark":
      return (
        <svg {...common}>
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      );
    case "auto":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
        </svg>
      );
  }
}

/**
 * Error boundary of the routes (ERROR-HANDLING: placement decided here): a rendering error
 * replaces the page content, the header stays usable.
 */
export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFound />;
  }
  console.error(error);
  return (
    <>
      <Header />
      <main className={styles.main}>
        <div role="alert" className={ui.error}>
          Something went wrong while showing this page. Reload the page to try
          again.
        </div>
      </main>
    </>
  );
}

export function NotFound() {
  return (
    <>
      <h1>Page not found</h1>
      <p>
        <Link to="/">Back to the overview</Link>
      </p>
    </>
  );
}
