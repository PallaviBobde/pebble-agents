import { useEffect, useState } from "react";
import { redactText } from "@/lib/platform/log";
import { errorMessage } from "@/lib/shared/runError";

/** Not failures: a cancelled request, and a layout warning browsers report as an error. */
const HARMLESS = /AbortError|aborted|ResizeObserver loop/i;

/**
 * Says so when something failed and no screen handled it. Without this a button
 * whose work failed simply did nothing. The details are in the log already.
 */
export function ErrorNotice() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    const show = (reason: unknown) => {
      const text = errorMessage(reason);
      if (!HARMLESS.test(`${(reason as Error | undefined)?.name} ${text}`)) setMessage(redactText(text));
    };
    const onError = (e: ErrorEvent) => show(e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => show(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  if (!message) return null;
  return (
    <div
      role="alert"
      className="fixed left-1/2 top-4 z-50 w-[min(90vw,480px)] -translate-x-1/2 rounded-2xl border border-warn/40 bg-surface p-4 shadow-xl"
    >
      <p className="text-sm font-medium text-warn">That didn’t work.</p>
      <p className="mt-1 text-sm text-ink-2">
        Pebble Agents is still running, so you can try again. If it keeps happening, export the logs from Settings →
        Data.
      </p>
      <p className="mt-2 line-clamp-3 break-words font-mono text-xs text-ink-3">{message}</p>
      <button className="btn-outline mt-3" onClick={() => setMessage("")}>
        Dismiss
      </button>
    </div>
  );
}
