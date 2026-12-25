import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import clsx from "clsx";
import { Icon } from "./Icon";
import { isActive, more, primary, settings, workspace, type Destination } from "./workspaceNav";
import { isDesktop } from "@/lib/platform";
import { useChannelRuntime } from "@/stores/channelRuntime";
import { useSettings } from "@/stores/settings";
import { useUpdate } from "@/stores/update";

/** The Forge mark: an anvil on a plate, with one ember spark. Same silhouette
 *  as the app icon (scripts/make_icon.py). */
export function ForgeMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="1" y="1" width="22" height="22" rx="4" fill="rgb(var(--primary))" />
      <path
        d="M4.3 9.58 8.26 8.7h9.9v2.53h-3.08l-1.32 1.43v1.76l2.2 1.54v1.76H7.6v-1.76l2.2-1.54v-1.76l-1.32-1.21L4.3 10.13z"
        fill="rgb(var(--on-primary))"
      />
      <rect x="16.4" y="4.5" width="2.4" height="2.4" rx="0.3" fill="rgb(var(--accent))" />
    </svg>
  );
}

function NavRow({ item, badge }: { item: Destination; badge?: ReactNode }) {
  const { pathname, search } = useLocation();
  const active = isActive(item, pathname, search);
  return (
    <Link
      to={item.to}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "group flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors",
        active ? "bg-brand/[.13] font-semibold text-brand" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
      )}
    >
      <Icon name={item.icon} size={18} className={clsx("shrink-0", !active && "text-ink-3 group-hover:text-ink")} />
      <span className="min-w-0 flex-1">{item.label}</span>
      {badge}
    </Link>
  );
}

export function SearchButton({ compact = false }: { compact?: boolean }) {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <button
      type="button"
      aria-label="Search"
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K"
      onClick={() => window.dispatchEvent(new Event("forge:command-open"))}
      className={
        compact
          ? "btn-ghost w-10 px-0"
          : "flex h-10 w-full items-center gap-2.5 rounded-xl border border-border bg-bg/70 px-3 text-sm text-ink-2 transition-colors hover:border-border-strong hover:text-ink"
      }
    >
      <Icon name="search" size={17} />
      {!compact && (
        <>
          <span className="flex-1 text-left">Search</span>
          <kbd className="kbd">{mac ? "⌘ K" : "Ctrl K"}</kbd>
        </>
      )}
    </button>
  );
}

export function Sidebar({ close }: { close: () => void }) {
  const approvals = useChannelRuntime((s) => s.approvals.length);
  const name = useSettings((s) => s.userName);
  const { pathname, search } = useLocation();
  const [expanded, setExpanded] = useState(() => more.some((item) => isActive(item, pathname, search)));
  const advanced = more.some((item) => isActive(item, pathname, search));
  return (
    <>
      <div
        className={clsx("flex h-14 shrink-0 items-center gap-2.5 px-5", isDesktop() && "md:pl-[84px]")}
        data-tauri-drag-region
      >
        <ForgeMark size={24} />
        <span className="text-lg font-semibold tracking-tight">Forge</span>
        <button className="btn-ghost ml-auto w-10 px-0 md:hidden" aria-label="Close navigation" onClick={close}>
          <Icon name="x" />
        </button>
      </div>
      <div className="px-3 pb-4 pt-1">
        <SearchButton />
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-2" aria-label="Main">
        {primary.map((item) => (
          <NavRow key={item.to} item={item} />
        ))}
        <h2 className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Workspace</h2>
        {workspace.map((item) => (
          <NavRow
            key={item.to}
            item={item}
            badge={
              item.to === "/remote" &&
              approvals > 0 && (
                <span
                  className="rounded-full bg-warn/15 px-2 py-0.5 text-xs text-warn"
                  aria-label={approvals + " awaiting approval"}
                >
                  {approvals}
                </span>
              )
            }
          />
        ))}
        <button
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-controls="more-navigation"
          className={clsx(
            "flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm hover:bg-surface-2",
            advanced && !expanded ? "text-brand" : "text-ink-2",
          )}
        >
          <Icon name="grid" size={18} className="text-ink-3" />
          <span className="flex-1 text-left">More</span>
          <Icon name="chevron" size={14} className={expanded ? "rotate-90" : ""} />
        </button>
        {expanded && (
          <div id="more-navigation" className="ml-3 space-y-1 border-l border-border pl-1">
            {more.map((item) => (
              <NavRow key={item.to} item={item} />
            ))}
          </div>
        )}
      </nav>
      <div className="space-y-2 border-t border-border p-3">
        <UpdateButton />
        <NavRow item={settings} />
        <Link
          to="/settings?tab=appearance"
          className="flex min-w-0 items-center gap-2.5 rounded-xl p-2 hover:bg-surface-2"
          title="Profile and appearance"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/15 font-medium text-brand">
            {name ? Array.from(name.trim())[0]?.toUpperCase() : <Icon name="user" size={16} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{name || "My workspace"}</span>
            <span className="block text-xs text-ink-3">Profile &amp; theme</span>
          </span>
          <Icon name="chevron" size={14} className="text-ink-3" />
        </Link>
      </div>
    </>
  );
}

/** Shown only when a newer release is out: one click updates and restarts. */
function UpdateButton() {
  const { status, version, progress, error, install } = useUpdate();
  if (status !== "available" && status !== "downloading") return null;
  const busy = status === "downloading";
  return (
    <div className="anim-rise mt-1">
      <button
        onClick={() => void install()}
        disabled={busy}
        className="btn-primary h-auto w-full justify-start gap-2 px-2.5 py-2 text-left text-[13px]"
      >
        <Icon name="download" size={14} />
        <span className="flex-1 truncate">
          {busy ? `Updating… ${progress !== undefined ? `${progress}%` : ""}` : `Update to v${version}`}
        </span>
        {!busy && <span className="font-mono text-[10px] opacity-80">restart</span>}
      </button>
      {busy && (
        <div
          className="mt-1 h-[3px] overflow-hidden rounded-sm bg-surface-3"
          role="progressbar"
          aria-valuenow={progress ?? 0}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-brand transition-[width] duration-200" style={{ width: `${progress ?? 0}%` }} />
        </div>
      )}
      {error && <p className="mt-1 px-1 text-[11px] text-danger">{error}</p>}
    </div>
  );
}
