import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigationType } from "react-router-dom";
import { useBack } from "@/hooks/useBack";
import clsx from "clsx";
import { Icon } from "./Icon";
import { SaveWarning } from "./SaveWarning";
import { CommandPalette } from "./CommandPalette";
import { useSettings } from "@/stores/settings";
import { useChannelRuntime } from "@/stores/channelRuntime";
import { isDesktop } from "@/lib/platform";
import { useUpdate } from "@/stores/update";

import { primary, workspace, more, settings, isActive, type Destination } from "./workspaceNav";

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

function SearchButton({ compact = false }: { compact?: boolean }) {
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

function Sidebar({ close }: { close: () => void }) {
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

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { pathname, search, key } = useLocation();
  const action = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const approvals = useChannelRuntime((s) => s.approvals.length);
  // The scroll container belongs to the shell. Restore its position on Back only.
  useLayoutEffect(() => {
    const el = main.current!;
    const saved = positions.current;
    el.scrollTop = action === "POP" ? (saved.get(key) ?? 0) : 0;
    return () => {
      saved.set(key, el.scrollTop);
      if (saved.size > 50) saved.delete(saved.keys().next().value!);
    };
  }, [key, action]);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const close = () => setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const opener = trigger.current;
    desktop.addEventListener?.("change", close);
    window.addEventListener("keydown", esc);
    window.addEventListener("forge:command-open", close);
    panel.current?.focus();
    return () => {
      desktop.removeEventListener?.("change", close);
      window.removeEventListener("keydown", esc);
      window.removeEventListener("forge:command-open", close);
      if (!desktop.matches && !document.querySelector('[role="dialog"]')) opener?.focus();
    };
  }, [open]);
  const here = [...primary, ...workspace, ...more, settings].find((item) => isActive(item, pathname, search));
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-bg text-ink md:flex-row">
      <div
        className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-surface px-2 md:hidden"
        inert={open}
      >
        <button
          ref={trigger}
          className="btn-ghost relative w-10 px-0"
          aria-label="Open navigation"
          aria-expanded={open}
          aria-controls="workspace-nav"
          onClick={() => setOpen(true)}
        >
          <Icon name="menu" size={20} />
          {approvals > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-warn" />}
        </button>
        <div className="flex items-center gap-2 font-semibold">
          <ForgeMark size={19} />
          {here?.label ?? "Forge"}
        </div>
        <SearchButton compact />
      </div>
      {open && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setOpen(false)} />}
      <aside
        id="workspace-nav"
        tabIndex={-1}
        ref={panel}
        role={open ? "dialog" : undefined}
        aria-label="Workspace navigation"
        aria-modal={open || undefined}
        onClick={(e) => {
          if ((e.target as Element).closest("a,button[aria-haspopup]")) setOpen(false);
        }}
        className={clsx(
          "h-full shrink-0 flex-col border-r border-border bg-surface outline-none md:static md:flex md:w-[202px] lg:w-[224px]",
          open ? "fixed inset-y-0 left-0 z-50 flex w-[min(18rem,90vw)]" : "hidden",
        )}
      >
        <Sidebar close={() => setOpen(false)} />
      </aside>
      <main ref={main} inert={open} className="forge-main min-h-0 min-w-0 flex-1 overflow-y-auto">
        {children}
      </main>
      <CommandPalette />
      <SaveWarning />
    </div>
  );
}

/** Standard page header used across views. */
export function PageHeader({
  title,
  subtitle,
  actions,
  tabs,
  back,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Sibling pages, from `TABS`; rendered as a tab row under the title. */
  tabs?: { label: string; to: string }[];
  /** Back to the previous screen; `to` and `label` are the parent, used only
   *  when the page was opened fresh and there is nothing to go back to. */
  back?: { to: string; label: string };
}) {
  return (
    <div className="sticky top-0 z-10 border-b border-border bg-bg" data-tauri-drag-region>
      <div className="mx-auto max-w-6xl px-5 lg:px-8">
        <div
          className={clsx(
            "flex min-h-[76px] flex-wrap items-center justify-between gap-x-4 gap-y-3",
            tabs ? "pb-2 pt-4" : "py-4",
          )}
        >
          <div className="min-w-0 flex-1 basis-56">
            {back && <BackLink {...back} />}
            <h1 className="break-words text-xl font-semibold leading-tight tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 max-w-xl break-words text-sm leading-snug text-ink-3">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {tabs && (
          <nav className="-mb-px mt-1 flex flex-wrap gap-x-5 gap-y-1" aria-label={`${title} sections`}>
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end
                className={({ isActive }) =>
                  clsx(
                    "border-b-2 pb-2.5 text-[13px] transition-colors",
                    isActive ? "border-brand font-medium text-ink" : "border-transparent text-ink-3 hover:text-ink-2",
                  )
                }
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

/** "← Back": the previous screen, or "← Packs" (the parent) when there isn't one. */
export function BackLink({ to, label }: { to: string; label: string }) {
  const { back, hasHistory } = useBack(to);
  return (
    <button onClick={back} className="group mb-0.5 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink">
      <Icon name="chevron" size={12} className="rotate-180 transition-transform group-hover:-translate-x-0.5" />
      {hasHistory ? "Back" : label}
    </button>
  );
}

/** The icon-only back arrow in full-height page headers (agent, pack chat). */
export function BackButton({ fallback, label }: { fallback: string; label: string }) {
  const { back, hasHistory } = useBack(fallback);
  return (
    <button
      onClick={back}
      className="btn-ghost h-7 w-7 px-0"
      aria-label={hasHistory ? "Back" : `Back to ${label}`}
      title={hasHistory ? "Back" : label}
    >
      <Icon name="chevron" size={16} className="rotate-180" />
    </button>
  );
}

/** Standard page body width and padding. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("anim-rise mx-auto w-full max-w-6xl px-5 py-7 lg:px-8", className)}>{children}</div>;
}
