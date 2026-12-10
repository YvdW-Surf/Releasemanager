import type {
  ClientConfig,
  CurrentUser,
  UserOption,
} from "@releasecalendar/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router";
import {
  githubNotesQuery,
  useClientConfig,
  useGithubReleases,
  useUsers,
} from "../api/reference.ts";
import { useCreateRelease } from "../api/releases.ts";
import { MarkdownEditor } from "../components/Markdown.tsx";
import { Field, ReleaseFields } from "../components/ReleaseFields.tsx";
import { ErrorMessage, Loading, errorText } from "../components/States.tsx";
import ui from "../components/ui.module.css";
import { RequireLogin } from "./Home.tsx";
import {
  conflictField,
  emptyDraft,
  hasErrors,
  toCreateRequest,
  type DraftField,
  type FieldErrors,
  type ReleaseDraft,
} from "./release-form.ts";

/** `/releases/new` (spec, "Creating Releases"). */
export function NewRelease() {
  return (
    <RequireLogin>{(user) => <NewReleaseLoader user={user} />}</RequireLogin>
  );
}

function NewReleaseLoader({ user }: { readonly user: CurrentUser }) {
  const config = useClientConfig();
  const users = useUsers();

  if (config.isPending || users.isPending) {
    return <Loading />;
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
  return <NewReleaseForm user={user} config={config.data} users={users.data} />;
}

interface NewReleaseFormProps {
  readonly user: CurrentUser;
  readonly config: ClientConfig;
  readonly users: readonly UserOption[];
}

type NotesState =
  | { readonly kind: "idle" }
  | { readonly kind: "loading"; readonly tag: string }
  | { readonly kind: "error"; readonly message: string }
  /** The user had edited "changes"; the notes are offered instead of replacing them. */
  | { readonly kind: "offer"; readonly tag: string; readonly notes: string };

function NewReleaseForm({ user, config, users }: NewReleaseFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createRelease = useCreateRelease();
  // The responsible person defaults to the creator (spec).
  const [draft, setDraft] = useState<ReleaseDraft>(() => emptyDraft(user.sub));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notes, setNotes] = useState<NotesState>({ kind: "idle" });
  // The notes last filled in automatically: "changes" is only replaced while it still equals them.
  const [autoNotes, setAutoNotes] = useState("");

  const change = (field: DraftField, value: string): void => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors(({ [field]: _fixed, ...rest }) => rest);
  };

  const pickGithubRelease = async (tag: string): Promise<void> => {
    change("version", tag);
    if (tag === "") {
      return;
    }
    setNotes({ kind: "loading", tag });
    try {
      const result = await queryClient.query(
        githubNotesQuery(draft.application, tag),
      );
      const text = result.notes ?? "";
      if (draft.changes.trim() === "" || draft.changes === autoNotes) {
        change("changes", text);
        setAutoNotes(text);
        setNotes({ kind: "idle" });
      } else {
        setNotes({ kind: "offer", tag, notes: text });
      }
    } catch (error) {
      setNotes({
        kind: "error",
        message: `Release notes of ${tag} could not be loaded: ${errorText(error)}`,
      });
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const request = toCreateRequest(draft);
    if (!request.ok) {
      setErrors(request.errors);
      return;
    }
    createRelease.mutate(request.value, {
      onSuccess: (release) => {
        void navigate(`/releases/${String(release.id)}`);
      },
      onError: (error) => {
        const field = conflictField(error);
        if (field !== undefined) {
          setErrors({ [field]: errorText(error) });
        }
      },
    });
  };

  const generalError =
    createRelease.isError && conflictField(createRelease.error) === undefined
      ? createRelease.error
      : undefined;

  return (
    <form onSubmit={submit} noValidate>
      <h1>New release</h1>
      <section className={ui.card} aria-labelledby="details-heading">
        <h2 id="details-heading">Release details</h2>
        <ReleaseFields
          draft={draft}
          errors={errors}
          onChange={change}
          config={config}
          users={users}
          versionAddon={
            <GithubPicker
              application={draft.application}
              version={draft.version}
              onPick={(tag) => {
                void pickGithubRelease(tag);
              }}
            />
          }
        />
      </section>
      <section className={ui.card} aria-labelledby="context-heading">
        <h2 id="context-heading">Context</h2>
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
            {notes.kind === "loading" && (
              <Loading label={`Loading release notes of ${notes.tag}…`} />
            )}
            {notes.kind === "error" && (
              <div role="alert" className={ui.warning}>
                {notes.message} You can type the changes yourself.
              </div>
            )}
            {notes.kind === "offer" && (
              <div className={ui.warning}>
                You edited the changes, so the release notes of {notes.tag} were
                not filled in.
                <button
                  type="button"
                  onClick={() => {
                    change("changes", notes.notes);
                    setAutoNotes(notes.notes);
                    setNotes({ kind: "idle" });
                  }}
                >
                  Replace with the GitHub notes
                </button>
              </div>
            )}
            <MarkdownEditor
              label="Changes"
              value={draft.changes}
              onChange={(value) => {
                change("changes", value);
              }}
              emptyText="No changes yet. Pick a GitHub release or edit the changes."
            />
            {errors.changes !== undefined && (
              <span className={ui.fieldError}>{errors.changes}</span>
            )}
          </div>
        </div>
      </section>
      {generalError !== undefined && <ErrorMessage error={generalError} />}
      {hasErrors(errors) && (
        <div role="alert" className={ui.error}>
          Some fields need attention.
        </div>
      )}
      <div className={ui.actions}>
        <button
          type="submit"
          className={ui.primary}
          disabled={createRelease.isPending}
        >
          {createRelease.isPending ? "Saving…" : "Create release"}
        </button>
        <Link to="/">Cancel</Link>
      </div>
    </form>
  );
}

interface GithubPickerProps {
  readonly application: string;
  readonly version: string;
  readonly onPick: (tag: string) => void;
}

/** Releases on GitHub that are not in the calendar yet (spec, "GitHub Integration"). */
function GithubPicker({ application, version, onPick }: GithubPickerProps) {
  const releases = useGithubReleases(application);

  if (application === "") {
    return (
      <span className={ui.hint}>
        Choose an application to see its GitHub releases.
      </span>
    );
  }
  if (releases.isPending) {
    return <Loading label="Loading GitHub releases…" />;
  }
  if (releases.isError) {
    return (
      <div role="alert" className={ui.warning}>
        GitHub releases could not be loaded: {errorText(releases.error)} You can
        type the version yourself.
        <button
          type="button"
          onClick={() => {
            void releases.refetch();
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (releases.data.length === 0) {
    return (
      <span className={ui.hint}>
        No GitHub releases that are not planned yet. Type the version yourself.
      </span>
    );
  }
  const selected = releases.data.some((release) => release.tag === version)
    ? version
    : "";
  return (
    <label className={ui.field}>
      <span className={ui.hint}>Pick a GitHub release</span>
      <select
        value={selected}
        onChange={(event) => {
          onPick(event.target.value);
        }}
      >
        <option value="">—</option>
        {releases.data.map((release) => (
          <option key={release.tag} value={release.tag}>
            {release.tag}
            {release.prerelease ? " (pre-release)" : ""}
            {release.name !== null && release.name !== release.tag
              ? ` – ${release.name}`
              : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
