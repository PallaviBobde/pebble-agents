import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageBody, PageHeader } from "@/components/Page";
import { Card, EmptyState } from "@/components/ui";
import { invoke, isDesktop } from "@/lib/platform";
import { errorMessage } from "@/lib/shared/runError";
import "@xterm/xterm/css/xterm.css";

/** Commands other views may ask the terminal to run via `?run=` (allowlist —
 *  the query string is user-visible, so never execute arbitrary text). */
const AUTORUN: Record<string, string> = {
  claude: "claude\r",
};

/** Read a theme token (stored as "r g b" channels) as an rgba() color xterm understands. */
function token(name: string, alpha = 1): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  return v ? `rgba(${v.split(/\s+/).join(", ")}, ${alpha})` : "";
}

/**
 * A real terminal. On desktop it spawns a login shell PTY via Tauri and pipes
 * bytes both ways. On web there's no PTY, so we show a friendly placeholder.
 */
export function TerminalView() {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const desktop = isDesktop();
  const [searchParams] = useSearchParams();
  const autorun = AUTORUN[searchParams.get("run") ?? ""];

  useEffect(() => {
    if (!desktop || !ref.current) return;
    let dispose = () => {};
    let left = false;

    (async () => {
      const { Terminal } = await import("@xterm/xterm");
      const { FitAddon } = await import("@xterm/addon-fit");
      const { listen } = await import("@tauri-apps/api/event");

      const term = new Terminal({
        // Canvas rendering can't resolve CSS vars, so hand xterm concrete values.
        fontFamily: getComputedStyle(document.documentElement).getPropertyValue("--f-mono").trim() || "monospace",
        fontSize: 13,
        theme: {
          background: token("bg"),
          foreground: token("ink"),
          cursor: token("ink-2"),
          cursorAccent: token("bg"),
          selectionBackground: token("brand", 0.3),
        },
        cursorBlink: true,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(ref.current!);
      fit.fit();

      await invoke("pty_spawn", { cols: term.cols, rows: term.rows });

      // Deep-link: type the requested command once the shell settles
      // (e.g. /terminal?run=claude for first-time Claude Code sign-in).
      if (autorun) {
        setTimeout(() => void invoke("pty_write", { data: autorun }), 600);
      }

      const unlisten = await listen<string>("pty://data", (e) => term.write(e.payload));
      const onData = term.onData((d) => invoke("pty_write", { data: d }));
      const onResize = () => {
        fit.fit();
        void invoke("pty_resize", { cols: term.cols, rows: term.rows });
      };
      window.addEventListener("resize", onResize);

      dispose = () => {
        unlisten();
        onData.dispose();
        window.removeEventListener("resize", onResize);
        void invoke("pty_kill").catch(() => {});
        term.dispose();
      };
      // Left while it was still starting: the cleanup below had nothing to close yet.
      if (left) dispose();
    })().catch((e) => setError(errorMessage(e)));

    return () => {
      left = true;
      dispose();
    };
  }, [desktop, autorun]);

  return (
    <div className="flex h-screen flex-col">
      <PageHeader title="Terminal" subtitle="Run commands on this computer." />
      {error && (
        <p role="alert" className="px-6 py-3 text-sm text-danger">
          The terminal couldn’t start: {error}
        </p>
      )}
      {desktop ? (
        <div ref={ref} className="min-h-0 flex-1 overflow-hidden bg-bg px-4 py-3" />
      ) : (
        <PageBody>
          <Card className="p-0">
            <EmptyState
              icon="terminal"
              title="Terminal needs the desktop app"
              body="Open the Pebble Agents desktop app to use your terminal."
            />
          </Card>
        </PageBody>
      )}
    </div>
  );
}
