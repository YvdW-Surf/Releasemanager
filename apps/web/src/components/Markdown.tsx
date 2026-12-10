import { useId, useRef, useState, type ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./Markdown.module.css";
import ui from "./ui.module.css";

// Markdown from users and from GitHub release notes is untrusted (security.md). It is rendered
// without raw HTML: `skipHtml` drops HTML in the source, and react-markdown's default URL
// filter removes `javascript:` and other unsafe link targets. No dangerouslySetInnerHTML.

const remarkPlugins = [remarkGfm];

/** A code block with a button that copies its text (spec, "Deployment Steps"). */
function CodeBlock({ children }: ComponentProps<"pre">) {
  const ref = useRef<HTMLPreElement>(null);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(ref.current?.textContent ?? "");
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className={styles.codeBlock}>
      <pre ref={ref}>{children}</pre>
      <button
        type="button"
        className={styles.copy}
        onClick={() => {
          void copy();
        }}
        aria-label="Copy code"
        title="Copy code"
      >
        <CopyIcon />
      </button>
      <span className={styles.copyStatus} role="status">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy failed"
            : ""}
      </span>
    </div>
  );
}

function CopyIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

/** Links leave the app in a new tab, without giving the new page access to this one. */
function Link({ href, children }: ComponentProps<"a">) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const components = { pre: CodeBlock, a: Link };

export function Markdown({ source }: { readonly source: string }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        components={components}
        skipHtml
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}

interface MarkdownEditorProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly rows?: number;
  /** Shown in preview mode when the text is empty. */
  readonly emptyText?: string;
}

/** A markdown field with an edit/preview toggle (spec, "Deployment Steps"). */
export function MarkdownEditor({
  label,
  value,
  onChange,
  rows = 12,
  emptyText = "Nothing here yet.",
}: MarkdownEditorProps) {
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const id = useId();

  return (
    <div className={ui.field}>
      <div className={styles.editorHeader}>
        {mode === "edit" ? (
          <label className={ui.label} htmlFor={id}>
            {label}
          </label>
        ) : (
          <span className={ui.label}>{label}</span>
        )}
        <button
          type="button"
          aria-label={`${mode === "edit" ? "Preview" : "Edit"} ${label}`}
          onClick={() => {
            setMode(mode === "edit" ? "preview" : "edit");
          }}
        >
          {mode === "edit" ? "Preview" : "Edit"}
        </button>
      </div>
      {mode === "edit" ? (
        <textarea
          id={id}
          className={styles.source}
          rows={rows}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      ) : value.trim() === "" ? (
        <p className={ui.muted}>{emptyText}</p>
      ) : (
        <Markdown source={value} />
      )}
    </div>
  );
}
