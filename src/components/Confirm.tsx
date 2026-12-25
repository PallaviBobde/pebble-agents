import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Buddy } from "./BotFace";
import { Button, Modal } from "./ui";
import { setApprover, type ApprovalResult, type ConfirmOptions } from "@/lib/security/approval";
import { DialogContext, type DialogApi } from "@/hooks/useDialog";

/**
 * In-app confirm / notify dialogs.
 *
 * The desktop webview implements no WKUIDelegate JS-panel handlers, so
 * `window.confirm` resolves false and `window.alert` is a no-op — every
 * destructive guard would silently block. These use the app's own Modal
 * instead, so they behave identically on desktop and web.
 */

type Pending =
  | { kind: "confirm"; opts: ConfirmOptions; resolve: (result: ApprovalResult) => void }
  | { kind: "notify"; title: string; body?: string };

export function DialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  // Guards against a resolve firing twice (Escape then button, say).
  const settled = useRef(true);

  const close = useCallback((result: ApprovalResult) => {
    setPending((current) => {
      if (current?.kind === "confirm" && !settled.current) {
        settled.current = true;
        current.resolve(result);
      }
      return null;
    });
  }, []);

  /** Resolves "ok" / "denied", or "timeout" when opts.timeoutMs elapses first. */
  const ask = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<ApprovalResult>((resolve) => {
        settled.current = false;
        setPending({ kind: "confirm", opts, resolve });
      }),
    [],
  );

  const api = useMemo<DialogApi>(
    () => ({
      confirm: async (opts) => (await ask(opts)) === "ok",
      notify: (title, body) => setPending({ kind: "notify", title, body }),
    }),
    [ask],
  );

  /**
   * An unanswered approval used to hang forever, which left a channel or
   * schedule run wedged with nobody at the keyboard to click. Time it out and
   * report that distinctly, so the caller can say "nobody answered" rather
   * than claim the user refused.
   */
  useEffect(() => {
    if (pending?.kind !== "confirm") return;
    const { timeoutMs, signal } = pending.opts;
    const timer = timeoutMs ? setTimeout(() => close("timeout"), timeoutMs) : undefined;
    const cancel = () => close("denied");
    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel, { once: true });
    return () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    };
  }, [pending, close]);

  // Let the agent tool layer reach this dialog; it lives outside React.
  useEffect(() => {
    setApprover(ask);
    return () => setApprover(null);
  }, [ask]);

  return (
    <DialogContext.Provider value={api}>
      {children}
      <Modal
        open={pending !== null}
        onClose={() => close("denied")}
        title={pending?.kind === "confirm" ? pending.opts.title : (pending?.title ?? "")}
      >
        {pending?.kind === "confirm" ? (
          <>
            {pending.opts.from && (
              <div className="mb-3 flex items-center gap-3">
                <Buddy name={pending.opts.from} mood="ask" className="-my-2 h-28 w-24 shrink-0" />
                <p className="bubble bubble-ask">{pending.opts.from}: “Can I go ahead?”</p>
              </div>
            )}
            {pending.opts.body && (
              // An approval shows the exact command or file text: keep its lines, and scroll rather than push the buttons away.
              <p className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap break-words text-sm text-ink-2">
                {pending.opts.body}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button onClick={() => close("denied")}>{pending.opts.cancelLabel ?? "Cancel"}</Button>
              <Button
                variant={pending.opts.danger === false ? "primary" : "danger"}
                autoFocus
                onClick={() => close("ok")}
              >
                {pending.opts.confirmLabel ?? "Delete"}
              </Button>
            </div>
          </>
        ) : (
          <>
            {pending?.body && <p className="text-sm text-ink-2">{pending.body}</p>}
            <div className="mt-6 flex justify-end">
              <Button variant="primary" autoFocus onClick={() => close("denied")}>
                OK
              </Button>
            </div>
          </>
        )}
      </Modal>
    </DialogContext.Provider>
  );
}
