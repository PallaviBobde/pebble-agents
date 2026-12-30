import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button, Card } from "./ui";
import { Icon } from "./Icon";
import { saveBackup } from "@/lib/packs/backup";
import { logger } from "@/lib/platform/log";
import { errorMessage } from "@/lib/shared/runError";

/**
 * Catches render/lifecycle throws so one bad view can't blank the whole window.
 * Desktop has no "reload the tab" reflex, so a crash must stay recoverable
 * from inside the app.
 *
 * Used at the root (last resort), per route, and per chat beside the chat list.
 * The inner ones are keyed on location, so navigating away clears a crash.
 */
interface Props {
  children: ReactNode;
  /** Shown above the message; defaults to a generic app-level title. */
  title?: string;
  /** Root boundary has no surviving chrome, so it offers a full reload. */
  fatal?: boolean;
}

interface State {
  error: Error | null;
  backup?: string;
}

/** A screen whose file did not load. React remembers the failure, so only a reload asks again. */
const LOAD_FAILED = /dynamically imported module|importing a module script|preload css/i;

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep the stack somewhere a user can find it when reporting a bug.
    logger("ui").error("render error", { error, componentStack: info.componentStack });
  }

  private reset = () => {
    if (LOAD_FAILED.test(this.state.error?.message ?? "")) window.location.reload();
    else this.setState({ error: null });
  };

  private backUp = async () => {
    try {
      const { saved } = await saveBackup();
      if (saved) this.setState({ backup: "Backup saved." });
    } catch (e) {
      this.setState({ backup: `Backup failed: ${errorMessage(e)}` });
    }
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const { title = "Something broke", fatal } = this.props;
    return (
      <div className="grid h-full place-items-center p-6">
        <Card className="w-full max-w-lg">
          <div className="flex items-start gap-3">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-danger/25 bg-danger/10 text-danger">
              <Icon name="info" size={15} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold">{title}</h2>
              <p className="mt-1 text-[13px] text-ink-3">
                This screen hit an unexpected error. Your GAPs, chats and keys are stored locally and were not affected.
              </p>
              <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-bg p-3 font-mono text-xs text-danger">
                {error.message || String(error)}
              </pre>
              <div className="mt-4 flex gap-2">
                <Button variant="primary" onClick={this.reset}>
                  Try again
                </Button>
                {fatal && (
                  <>
                    <Button variant="outline" onClick={() => window.location.reload()}>
                      Reload Pebble Agents
                    </Button>
                    <Button variant="ghost" onClick={() => void this.backUp()}>
                      Back up my work
                    </Button>
                  </>
                )}
              </div>
              {this.state.backup && (
                <p role="status" className="mt-3 text-[13px] text-ink-2">
                  {this.state.backup}
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>
    );
  }
}
