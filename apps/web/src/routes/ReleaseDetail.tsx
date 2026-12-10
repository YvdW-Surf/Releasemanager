import type {
  ClientConfig,
  ReleaseDetail as Release,
  UserOption,
} from "@releasecalendar/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router";
import { ApiRequestError } from "../api/client.ts";
import { queryKeys } from "../api/query-client.ts";
import { useClientConfig, useUsers } from "../api/reference.ts";
import {
  useDeleteRelease,
  useRelease,
  useUpdateRelease,
} from "../api/releases.ts";
import { EnvironmentChecklist } from "../components/EnvironmentChecklist.tsx";
import { MarkdownEditor } from "../components/Markdown.tsx";
import {
  ProgressBar,
  ReleaseWarnings,
  StatusBadge,
} from "../components/ReleaseIndicators.tsx";
import { Field, ReleaseFields } from "../components/ReleaseFields.tsx";
import {
  ConfirmButton,
  ErrorMessage,
  Loading,
  errorText,
} from "../components/States.tsx";
import ui from "../components/ui.module.css";
import { applicationLabel, formatDate } from "../lib/format.ts";
import { RequireLogin } from "./Home.tsx";
import styles from "./ReleaseDetail.module.css";
import {
  conflictField,
  draftFromRelease,
  hasErrors,
  isDirty,
  toUpdateRequest,
  type DraftField,
  type FieldErrors,
  type ReleaseDraft,
} from "./release-form.ts";

/** `/releases/:id` (spec, "Release Detail View"). */
export function ReleaseDetailPage() {
  const params = useParams();
  const id = parseId(params.id);
  return (
    <RequireLogin>
      {() =>
        id === undefined ? <ReleaseNotFound /> : <ReleaseLoader id={id} />
      }
    </RequireLogin>
  );
}

function parseId(value: string | undefined): number | undefined {
  if (value === undefined || !/^[1-9]\d{0,9}$/.test(value)) {
    return undefined;
  }
  return Number(value);
}

function ReleaseNotFound() {
  return (
    <div className={ui.card}>
      <h1>Release not found</h1>
      <p>It may have been deleted.</p>
      <Link to="/">Back to the overview</Link>
    </div>
  );
}

function ReleaseLoader({ id }: { readonly id: number }) {
  const release = useRelease(id);
  const config = useClientConfig();
  const users = useUsers();
  // Raised by "reload" after a conflict: remounts the editor with the latest data.
  const [edition, setEdition] = useState(0);

  if (release.isPending || config.isPending || users.isPending) {
    return <Loading />;
  }
  if (release.isError) {
    if (
      release.error instanceof ApiRequestError &&
      release.error.status === 404
    ) {
      return <ReleaseNotFound />;
    }
    return (
      <ErrorMessage
        error={release.error}
        onRetry={() => {
          void release.refetch();
        }}
      />
    );
  }
  if (config.isError || users.isError) {
    return (
      <ErrorMessage
        error={config.error ?? users.error}
        onRetry={() => {
          void config.refetch();
          void users.refetch();
        }}
      />
    );
  }
  return (
    <ReleaseEditor
      key={edition}
      release={release.data}
      config={config.data}
      users={users.data}
      onReload={() => {
        setEdition((current) => current + 1);
      }}
    />
  );
}

interface ReleaseEditorProps {
  /** The latest data from the API (also after auto-saves of the checklist). */
  readonly release: Release;
  readonly config: ClientConfig;
  readonly users: readonly UserOption[];
  readonly onReload: () => void;
}

function ReleaseEditor({
  release,
  config,
  users,
  onReload,
}: ReleaseEditorProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const updateRelease = useUpdateRelease(release.id);
  const deleteRelease = useDeleteRelease(release.id);

  // The saved version the edit started from: its updatedAt goes with the save (Q10).
  const [base, setBase] = useState<Release>(release);
  const [draft, setDraft] = useState<ReleaseDraft>(() =>
    draftFromRelease(release),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [conflict, setConflict] = useState(false);
  const dirty = isDirty(draft, base);

  // Navigating away after a delete must not ask about unsaved changes.
  const leaving = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !leaving.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  useLeaveWarning(dirty);

  const change = (field: DraftField, value: string): void => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors(({ [field]: _fixed, ...rest }) => rest);
  };

  const save = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const request = toUpdateRequest(draft, base.updatedAt);
    if (!request.ok) {
      setErrors(request.errors);
      return;
    }
    updateRelease.mutate(request.value, {
      onSuccess: (saved) => {
        setBase(saved);
        setDraft(draftFromRelease(saved));
        setErrors({});
      },
      onError: (error) => {
        const field = conflictField(error);
        if (field !== undefined) {
          setErrors({ [field]: errorText(error) });
        } else if (error instanceof ApiRequestError && error.status === 409) {
          setConflict(true);
        }
      },
    });
  };

  const reload = (): void => {
    void queryClient
      .invalidateQueries({ queryKey: queryKeys.release(release.id) })
      .then(onReload);
  };

  const remove = (): void => {
    deleteRelease.mutate(undefined, {
      onSuccess: () => {
        leaving.current = true;
        void navigate("/");
      },
    });
  };

  const saveError =
    updateRelease.isError &&
    !(
      updateRelease.error instanceof ApiRequestError &&
      updateRelease.error.status === 409
    )
      ? updateRelease.error
      : undefined;
  const title = `${applicationLabel(release.application, config)} ${release.version}`;

  return (
    <form onSubmit={save} noValidate>
      <div className={styles.titleRow}>
        <h1>
          <span className={styles.number}>#{release.releaseNr}</span> {title}
        </h1>
        <ConfirmButton
          label="Delete release"
          question="Delete this release? This cannot be undone."
          confirmLabel="Delete"
          disabled={deleteRelease.isPending}
          onConfirm={remove}
        />
      </div>
      <div className={styles.summary}>
        <StatusBadge status={release.status} config={config} />
        <ProgressBar
          progress={release.progress}
          label={`Progress of ${title}`}
        />
        <span>
          Production:{" "}
          {release.productionDate === null
            ? "not planned"
            : formatDate(release.productionDate)}
        </span>
        {release.complete && <span className={styles.complete}>Complete</span>}
        <ReleaseWarnings
          behind={release.behind}
          overlapDates={release.overlapDates}
        />
      </div>
      {deleteRelease.isError && (
        <ErrorMessage
          error={deleteRelease.error}
          onRetry={() => {
            remove();
          }}
        />
      )}
      {conflict && (
        <div role="alert" className={ui.warning}>
          Someone else changed this release after you started editing. Reload to
          see the latest version; your unsaved changes will be lost.
          <button type="button" onClick={reload}>
            Reload
          </button>
        </div>
      )}

      <section className={ui.card} aria-labelledby="details-heading">
        <h2 id="details-heading">1. Release details</h2>
        <ReleaseFields
          draft={draft}
          errors={errors}
          onChange={change}
          config={config}
          users={users}
        />
      </section>

      <section className={ui.card} aria-labelledby="dates-heading">
        <h2 id="dates-heading">2. Planned dates</h2>
        <p className={ui.hint}>Changes here are saved automatically.</p>
        <EnvironmentChecklist release={release} config={config} />
      </section>

      <section className={ui.card} aria-labelledby="context-heading">
        <h2 id="context-heading">3. Context</h2>
        <div className={ui.fieldGrid}>
          <Field label="Description" error={errors.description} wide>
            {(props) => (
              <textarea
                {...props}
                rows={3}
                value={draft.description}
                onChange={(event) => {
                  change("description", event.target.value);
                }}
              />
            )}
          </Field>
          <div className={ui.wide}>
            <MarkdownEditor
              label="Changes"
              value={draft.changes}
              onChange={(value) => {
                change("changes", value);
              }}
              emptyText="No changes recorded."
            />
            {errors.changes !== undefined && (
              <span className={ui.fieldError}>{errors.changes}</span>
            )}
          </div>
        </div>
      </section>

      <section className={ui.card} aria-labelledby="deployment-heading">
        <h2 id="deployment-heading">4. Deployment</h2>
        <MarkdownEditor
          label="Deployment steps"
          value={draft.deploymentSteps}
          onChange={(value) => {
            change("deploymentSteps", value);
          }}
          rows={20}
          emptyText="No deployment steps."
        />
        {errors.deploymentSteps !== undefined && (
          <span className={ui.fieldError}>{errors.deploymentSteps}</span>
        )}
      </section>

      <section className={ui.card} aria-labelledby="rollback-heading">
        <h2 id="rollback-heading">5. Rollback information</h2>
        <Field label="Rollback information" error={errors.rollbackInfo}>
          {(props) => (
            <textarea
              {...props}
              rows={6}
              value={draft.rollbackInfo}
              onChange={(event) => {
                change("rollbackInfo", event.target.value);
              }}
            />
          )}
        </Field>
      </section>

      <div className={styles.saveBar}>
        {saveError !== undefined && <ErrorMessage error={saveError} />}
        {hasErrors(errors) && (
          <div role="alert" className={ui.error}>
            Some fields need attention.
          </div>
        )}
        <div className={ui.actions}>
          <button
            type="submit"
            className={ui.primary}
            disabled={!dirty || updateRelease.isPending}
          >
            {updateRelease.isPending ? "Saving…" : "Save changes"}
          </button>
          <button
            type="button"
            disabled={!dirty || updateRelease.isPending}
            onClick={() => {
              setDraft(draftFromRelease(base));
              setErrors({});
            }}
          >
            Discard changes
          </button>
          <span className={ui.muted} role="status">
            {dirty ? "Unsaved changes" : "All changes saved"}
          </span>
        </div>
      </div>

      {blocker.state === "blocked" && (
        <div
          role="alertdialog"
          aria-label="Unsaved changes"
          className={styles.dialog}
        >
          <div className={ui.card}>
            <p>You have unsaved changes. Leave this page and lose them?</p>
            <div className={ui.actions}>
              <button
                type="button"
                className={ui.danger}
                onClick={() => {
                  blocker.proceed();
                }}
              >
                Leave
              </button>
              <button
                type="button"
                onClick={() => {
                  blocker.reset();
                }}
              >
                Stay
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

/** The browser's own warning when the tab is closed or reloaded with unsaved changes. */
function useLeaveWarning(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);
}
