import type {
  ClientConfig,
  ReleaseType,
  UserOption,
} from "@releasecalendar/shared";
import { useId, type ReactNode } from "react";
import type {
  DraftField,
  FieldErrors,
  ReleaseDraft,
} from "../routes/release-form.ts";
import { classNames } from "../lib/class-names.ts";
import ui from "./ui.module.css";

// The "Release details" fields, used by the create form and the detail view.

export type DraftChange = (field: DraftField, value: string) => void;

interface ReleaseFieldsProps {
  readonly draft: ReleaseDraft;
  readonly errors: FieldErrors;
  readonly onChange: DraftChange;
  readonly config: ClientConfig;
  readonly users: readonly UserOption[];
  /** Rendered under the version field: the GitHub release picker on the create form. */
  readonly versionAddon?: ReactNode;
}

export function ReleaseFields({
  draft,
  errors,
  onChange,
  config,
  users,
  versionAddon,
}: ReleaseFieldsProps) {
  // A responsible user who is no longer in the list still shows by ID instead of disappearing.
  const responsibleMissing =
    draft.responsible !== "" &&
    !users.some((user) => user.sub === draft.responsible);

  return (
    <div className={ui.fieldGrid}>
      <Field label="Application" error={errors.application}>
        {(props) => (
          <select
            {...props}
            required
            value={draft.application}
            onChange={(event) => {
              onChange("application", event.target.value);
            }}
          >
            <option value="">Choose an application</option>
            {config.applications.map((application) => (
              <option key={application.key} value={application.key}>
                {application.label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field
        label="Release type"
        hint="Chooses the deployment steps template"
        error={errors.releaseType}
      >
        {(props) => (
          <select
            {...props}
            value={draft.releaseType}
            onChange={(event) => {
              onChange("releaseType", toReleaseType(event.target.value));
            }}
          >
            <option value="app">Application release</option>
            <option value="infra">Infrastructure release</option>
          </select>
        )}
      </Field>
      <Field label="Release number" error={errors.releaseNr}>
        {(props) => (
          <input
            {...props}
            required
            inputMode="numeric"
            value={draft.releaseNr}
            onChange={(event) => {
              onChange("releaseNr", event.target.value);
            }}
          />
        )}
      </Field>
      <Field label="Version" error={errors.version} addon={versionAddon}>
        {(props) => (
          <input
            {...props}
            required
            value={draft.version}
            onChange={(event) => {
              onChange("version", event.target.value);
            }}
          />
        )}
      </Field>
      <Field label="Previous version on prod" error={errors.previousVersion}>
        {(props) => (
          <input
            {...props}
            value={draft.previousVersion}
            onChange={(event) => {
              onChange("previousVersion", event.target.value);
            }}
          />
        )}
      </Field>
      <Field label="Responsible" error={errors.responsible}>
        {(props) => (
          <select
            {...props}
            value={draft.responsible}
            onChange={(event) => {
              onChange("responsible", event.target.value);
            }}
          >
            <option value="">Nobody</option>
            {responsibleMissing && (
              <option value={draft.responsible}>{draft.responsible}</option>
            )}
            {users.map((user) => (
              <option key={user.sub} value={user.sub}>
                {user.displayName}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field
        label="Tag OpenConext-deploy"
        hint="Empty: the release number"
        error={errors.deployTag}
      >
        {(props) => (
          <input
            {...props}
            placeholder={draft.releaseNr}
            value={draft.deployTag}
            onChange={(event) => {
              onChange("deployTag", event.target.value);
            }}
          />
        )}
      </Field>
      <Field
        label="Tag surfconext-deployment-environments"
        hint="Empty: the release number"
        error={errors.environmentsTag}
      >
        {(props) => (
          <input
            {...props}
            placeholder={draft.releaseNr}
            value={draft.environmentsTag}
            onChange={(event) => {
              onChange("environmentsTag", event.target.value);
            }}
          />
        )}
      </Field>
    </div>
  );
}

function toReleaseType(value: string): ReleaseType {
  return value === "infra" ? "infra" : "app";
}

/** Attributes that connect an input to its label, hint and error message. */
export interface FieldControlProps {
  readonly id: string;
  readonly "aria-invalid": boolean;
  readonly "aria-describedby": string | undefined;
}

interface FieldProps {
  readonly label: string;
  readonly hint?: string;
  readonly error: string | undefined;
  readonly addon?: ReactNode;
  readonly wide?: boolean;
  readonly children: (props: FieldControlProps) => ReactNode;
}

export function Field({
  label,
  hint,
  error,
  addon,
  wide = false,
  children,
}: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint === undefined ? null : hintId, error === undefined ? null : errorId]
      .filter((value) => value !== null)
      .join(" ") || undefined;

  return (
    <div className={classNames(ui.field, wide && ui.wide)}>
      <label className={ui.label} htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error !== undefined,
        "aria-describedby": describedBy,
      })}
      {hint !== undefined && (
        <span id={hintId} className={ui.hint}>
          {hint}
        </span>
      )}
      {error !== undefined && (
        <span id={errorId} className={ui.fieldError}>
          {error}
        </span>
      )}
      {addon}
    </div>
  );
}
