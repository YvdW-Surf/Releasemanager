import { useState, type ReactNode } from "react";
import ui from "./ui.module.css";

// Loading, error and empty states (CLAUDE.md: handle them explicitly), and a confirm button
// for destructive actions.

export function Loading({ label = "Loading…" }: { readonly label?: string }) {
  return (
    <p role="status" className={ui.muted}>
      <span className={ui.spinner} aria-hidden="true" /> {label}
    </p>
  );
}

interface ErrorMessageProps {
  readonly error: unknown;
  /** Shown as a "Try again" button when given. */
  readonly onRetry?: () => void;
}

export function ErrorMessage({ error, onRetry }: ErrorMessageProps) {
  return (
    <div role="alert" className={ui.error}>
      <span>{errorText(error)}</span>
      {onRetry !== undefined && (
        <button type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ children }: { readonly children: ReactNode }) {
  return <p className={ui.muted}>{children}</p>;
}

/** The user-facing text of an error: API errors carry a message meant for users. */
export function errorText(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Try again.";
}

interface ConfirmButtonProps {
  /** Text of the first button, for example "Delete release". */
  readonly label: string;
  /** Accessible name of the first button when `label` alone is ambiguous. */
  readonly ariaLabel?: string;
  readonly question: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly disabled?: boolean;
}

/** A destructive action that asks for confirmation inline. */
export function ConfirmButton({
  label,
  ariaLabel,
  question,
  confirmLabel,
  onConfirm,
  disabled = false,
}: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button
        type="button"
        className={ui.danger}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          setAsking(true);
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <span className={ui.actions} role="group" aria-label={question}>
      <span>{question}</span>
      <button
        type="button"
        className={ui.danger}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
        }}
      >
        Cancel
      </button>
    </span>
  );
}
