import type { CurrentUser } from "@releasecalendar/shared";
import type { ReactNode } from "react";
import { LOGIN_URL, useCurrentUser } from "../api/session.ts";
import { ErrorMessage, Loading } from "../components/States.tsx";
import ui from "../components/ui.module.css";
import { Overview } from "./Overview.tsx";
import { PublicView } from "./PublicView.tsx";

/** `/`: the public view when logged out, the overview when logged in (spec, "Views"). */
export function Home() {
  return (
    <SessionGate loggedOut={<PublicView />}>{() => <Overview />}</SessionGate>
  );
}

/** Pages that need a session. The API enforces this too; hiding the page is not security. */
export function RequireLogin({
  children,
}: {
  readonly children: (user: CurrentUser) => ReactNode;
}) {
  return (
    <SessionGate
      loggedOut={
        <div className={ui.card}>
          <h1>Log in to continue</h1>
          <p>This page is only available to logged-in users.</p>
          <a href={LOGIN_URL} className={ui.primary}>
            Log in
          </a>
        </div>
      }
    >
      {children}
    </SessionGate>
  );
}

function SessionGate({
  loggedOut,
  children,
}: {
  readonly loggedOut: ReactNode;
  readonly children: (user: CurrentUser) => ReactNode;
}) {
  const user = useCurrentUser();
  if (user.isPending) {
    return <Loading />;
  }
  if (user.isError) {
    return (
      <ErrorMessage
        error={user.error}
        onRetry={() => {
          void user.refetch();
        }}
      />
    );
  }
  return user.data === null ? loggedOut : children(user.data);
}
