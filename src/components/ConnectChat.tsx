import { useEffect, useRef, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { installClaudeCode } from "@/lib/cli/claudeCode";
import { errorMessage } from "@/lib/shared/runError";
import type { useChatConnections } from "@/hooks/useChatConnections";
import type { RuntimeKind } from "@/types/domain";
import { Buddy } from "./BotFace";
import { Button, Field, Modal } from "./ui";

const LABELS: Record<RuntimeKind, string> = {
  library: "Model library",
  codex: "ChatGPT",
  "claude-code": "Claude subscription",
  api: "Anthropic API key",
};
const PROVIDERS: RuntimeKind[] = ["codex", "claude-code", "api"];

export function ConnectChat({
  connections,
  runtime,
  assistant,
  forceSetup,
  apiOnly = false,
  onClose,
  onConnect,
}: {
  connections: ReturnType<typeof useChatConnections>;
  runtime: RuntimeKind;
  assistant?: string;
  forceSetup?: boolean;
  apiOnly?: boolean;
  onClose: () => void;
  onConnect: (runtime: RuntimeKind, key?: string) => void;
}) {
  const [choice, setChoice] = useState<RuntimeKind | null>(
    forceSetup && (connections.desktop || runtime === "api") ? runtime : null,
  );
  const [showAll, setShowAll] = useState(forceSetup ?? false);
  const [key, setKey] = useState("");
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState("");
  const intro = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    intro.current?.focus();
  }, []);
  const { desktop, refresh } = connections;
  const canBrowseModels = useInRouterContext() && !apiOnly;
  useEffect(() => {
    if (!desktop) return;
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [desktop, refresh]);
  const options: RuntimeKind[] = apiOnly
    ? ["api"]
    : [
        ...(connections.desktop ? PROVIDERS : ["api" as const]),
        ...(connections.availability("library") === "ready" ? ["library" as const] : []),
      ];
  const recommended = [runtime, ...options].find(
    (item) => options.includes(item) && connections.availability(item) === "ready",
  );
  const checking =
    connections.desktop &&
    !apiOnly &&
    !choice &&
    !showAll &&
    !recommended &&
    PROVIDERS.some((option) => connections.availability(option) === "checking");
  const existingSetup = PROVIDERS.find((option) => connections.availability(option) === "signin");
  const active =
    (connections.desktop || options.includes("library")) && !apiOnly
      ? (choice ??
        (showAll || checking ? null : (recommended ?? existingSetup ?? (runtime === "api" ? "codex" : runtime))))
      : "api";
  const status = active ? connections.availability(active) : null;
  const needsKey = active === "api" && (status !== "ready" || (forceSetup && runtime === "api"));
  const reconnectCli = forceSetup && active === runtime && active !== "api" && active !== "library";

  async function install() {
    setError("");
    setInstalling(true);
    try {
      const info = await installClaudeCode(() => {});
      if (!info.available) setError("Claude Code wasn't found after installation. Try installing it from Terminal.");
      connections.refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setInstalling(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Connect to start chatting">
      <Buddy
        name={assistant ?? "Muse"}
        mood={status === "ready" ? "connected" : "connect"}
        className="connect-scene mb-4 h-44"
      />
      <p ref={intro} tabIndex={-1} className="mb-4 text-sm text-ink-2 focus-visible:outline-none">
        {assistant ? `Connect ${assistant} to get a reply.` : "Connect once to start chatting."} Your message stays here
        while you set up.
      </p>
      {checking && (
        <p role="status" className="mb-3 text-sm text-ink-2">
          Checking for a connection you can use…
        </p>
      )}
      {showAll && options.length > 1 && (
        <div className="mb-4 space-y-2" aria-label="Connection options">
          {options.map((item) => {
            const availability = connections.availability(item);
            return (
              <button
                key={item}
                type="button"
                disabled={installing}
                aria-pressed={active === item}
                onClick={() => {
                  setChoice(item);
                  setError("");
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-bg px-4 py-3 text-left text-sm aria-pressed:border-brand hover:bg-surface-2"
              >
                <span>{LABELS[item]}</span>
                <span className="text-xs text-ink-3">
                  {availability === "ready"
                    ? item === "api"
                      ? "Key saved"
                      : "Ready to use"
                    : availability === "checking"
                      ? "Checking…"
                      : availability === "install"
                        ? "Needs installation"
                        : item === "api"
                          ? "Usage billed"
                          : "Setup needed"}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {active && (
        <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
          <p className="text-sm font-semibold">{LABELS[active]}</p>
          <p className="text-sm text-ink-2">
            {active === "library"
              ? "Choose your model in Settings → Models."
              : active === "codex"
                ? "Uses your ChatGPT Codex allowance."
                : active === "claude-code"
                  ? "Uses your Claude Code connection and its usage limits."
                  : "Anthropic bills for replies sent with this key."}
          </p>
          {status === "configure" ? (
            canBrowseModels ? null : (
              <Button onClick={onClose}>Close</Button>
            )
          ) : needsKey ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (key.trim()) onConnect("api", key.trim());
              }}
            >
              <Field label="Anthropic API key" hint="Stored on this device.">
                <input
                  className="input"
                  type="password"
                  autoComplete="off"
                  value={key}
                  placeholder="sk-ant-…"
                  onChange={(event) => setKey(event.target.value)}
                />
              </Field>
              <Button type="submit" variant="primary" disabled={!key.trim()}>
                Save and return to chat
              </Button>
            </form>
          ) : status === "ready" && !reconnectCli ? (
            <Button variant="primary" onClick={() => onConnect(active)}>
              Use {LABELS[active]}
            </Button>
          ) : status === "checking" ? (
            <p role="status" className="text-sm text-ink-3">
              Checking this connection…
            </p>
          ) : (
            <>
              <p className="text-sm text-ink-2">
                {status === "unknown" ? (
                  "Pebble Agents couldn’t check this connection. Check that the tool is installed and you’re signed in."
                ) : status === "install" && active === "claude-code" ? (
                  "Install Claude Code, then sign in to Claude in Terminal."
                ) : active === "codex" ? (
                  <>
                    {status === "install" && "Install Codex CLI, then "}run <code>codex login</code> in Terminal and
                    choose ChatGPT.
                  </>
                ) : (
                  <>
                    Run <code>claude auth login</code> in Terminal and sign in.
                  </>
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {status === "install" && active === "claude-code" && (
                  <Button variant="primary" onClick={() => void install()} disabled={installing}>
                    {installing ? "Installing…" : "Install Claude Code"}
                  </Button>
                )}
                <Button onClick={connections.refresh} disabled={installing}>
                  Check again
                </Button>
                {status === "ready" && active && (
                  <Button variant="primary" onClick={() => onConnect(active)}>
                    Return to chat
                  </Button>
                )}
              </div>
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {!showAll && options.length > 1 && (
          <Button variant="ghost" onClick={() => setShowAll(true)}>
            Other connection options
          </Button>
        )}
        {canBrowseModels && !installing && (
          <Link
            to={desktop ? "/settings?tab=models&section=local" : "/settings?tab=models&section=cloud"}
            className="btn-ghost text-brand"
          >
            Browse models
          </Link>
        )}
      </div>
    </Modal>
  );
}
