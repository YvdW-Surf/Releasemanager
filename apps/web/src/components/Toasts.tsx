import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import styles from "./Toasts.module.css";

// Toasts for failed auto-saves, with a retry (spec, "Frontend"). Plain React state in a
// context: no extra library.

export interface ToastInput {
  readonly message: string;
  /** Shown as a "Retry" button; the toast closes when it is pressed. */
  readonly retry?: () => void;
}

interface Toast extends ToastInput {
  readonly id: number;
}

type ShowToast = (toast: ToastInput) => void;

const ToastContext = createContext<ShowToast | undefined>(undefined);

/** Error toasts stay until closed: they carry an action the user may still want. */
export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toasts, setToasts] = useState<readonly Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback<ShowToast>((toast) => {
    const id = nextId.current;
    nextId.current += 1;
    // At most 3, so a series of failures does not fill the screen.
    setToasts((current) => [...current.slice(-2), { ...toast, id }]);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div className={styles.region} role="region" aria-label="Notifications">
        {toasts.map((toast) => (
          <div key={toast.id} className={styles.toast} role="alert">
            <span>{toast.message}</span>
            {toast.retry !== undefined && (
              <button
                type="button"
                onClick={() => {
                  dismiss(toast.id);
                  toast.retry?.();
                }}
              >
                Retry
              </button>
            )}
            <button
              type="button"
              aria-label="Close notification"
              onClick={() => {
                dismiss(toast.id);
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (show === undefined) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return show;
}
