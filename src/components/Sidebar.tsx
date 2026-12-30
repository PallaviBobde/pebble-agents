import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import clsx from "clsx";
import { Icon } from "./Icon";
import { isActive, isWithin, sections, type Section } from "./workspaceNav";
import { isDesktop } from "@/lib/platform";
import { useChannelRuntime } from "@/stores/channelRuntime";
import { useUpdate } from "@/stores/update";

/** The Pebble Agents mark: an anvil on a plate, with one ember spark. Same silhouette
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

const Dot = () => <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-warn" />;

/** An icon over its name. The icon's plate carries the state, so names stay quiet. */
function RailFace({ icon, label, children }: { icon: string; label: string; children?: ReactNode }) {
  return (
    <>
      <span className="relative grid h-8 w-11 place-items-center rounded-xl transition-colors group-hover:bg-ink/[.07] group-aria-[current]:bg-brand/[.18] group-aria-[current]:text-brand">
        <Icon name={icon} size={20} />
        {children}
      </span>
      <span className="text-[11px] font-medium leading-none">{label}</span>
    </>
  );
}
const railItem =
  "group flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-ink-3 transition-colors hover:text-ink aria-[current]:text-ink md:w-full md:flex-none";

/** The whole app in one slim column (a bar along the bottom of a narrow window). */
export function Rail() {
  const { pathname, search } = useLocation();
  const approvals = useChannelRuntime((s) => s.approvals.length);
  return (
    <aside
      className="flex shrink-0 border-t border-border px-1 pb-[env(safe-area-inset-bottom)] md:w-[76px] md:flex-col md:border-0 md:px-2 md:pb-3"
      data-tauri-drag-region
    >
      <div
        className={clsx("hidden shrink-0 place-items-center md:grid", isDesktop() ? "h-11" : "h-16")}
        data-tauri-drag-region
      >
        {/* On the Mac the window buttons sit here. */}
        {!isDesktop() && <ForgeMark size={28} />}
      </div>
      <nav aria-label="Main" className="flex min-w-0 flex-1 md:flex-col md:gap-1.5" data-tauri-drag-region>
        {sections.map((s) => (
          <Link
            key={s.to}
            to={s.to}
            aria-current={isWithin(s, pathname, search) ? "page" : undefined}
            className={clsx(railItem, s.label === "Settings" && "md:order-last")}
          >
            <RailFace icon={s.icon} label={s.label}>
              {s.label === "Settings" && approvals > 0 && <Dot />}
            </RailFace>
          </Link>
        ))}
        <div className="hidden flex-1 md:block" data-tauri-drag-region />
        <UpdateButton />
        <button
          type="button"
          aria-label="Search"
          aria-haspopup="dialog"
          aria-keyshortcuts="Meta+K Control+K"
          title="Search (⌘K)"
          onClick={() => window.dispatchEvent(new Event("forge:command-open"))}
          className={railItem}
        >
          <RailFace icon="search" label="Search" />
        </button>
      </nav>
    </aside>
  );
}

/** The pages of one section, beside the content (a scrolling strip when narrow). */
export function SectionPages({ section }: { section: Section }) {
  const { pathname, search } = useLocation();
  const approvals = useChannelRuntime((s) => s.approvals.length);
  return (
    <nav
      aria-label={section.label}
      className="shrink-0 border-b border-border md:w-52 md:overflow-y-auto md:border-b-0 md:border-r"
    >
      <p
        className="hidden h-14 items-center px-5 text-[17px] font-semibold tracking-tight md:flex"
        data-tauri-drag-region
      >
        {section.label}
      </p>
      <div className="flex gap-1 overflow-x-auto p-2 md:flex-col md:gap-0.5 md:px-2.5 md:py-0">
        {section.pages!.map((page) => (
          <Link
            key={page.to}
            to={page.to}
            aria-current={isActive(page, pathname, search) ? "page" : undefined}
            className="group flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-2.5 text-[13px] text-ink-2 transition-colors hover:bg-surface-2/60 hover:text-ink aria-[current]:bg-surface-2 aria-[current]:font-medium aria-[current]:text-ink"
          >
            <Icon name={page.icon} size={16} className="shrink-0 text-ink-3 group-aria-[current]:text-brand" />
            {page.label}
            {page.to === "/remote" && approvals > 0 && (
              <span
                className="ml-auto rounded-full bg-warn/15 px-2 text-xs tabular-nums text-warn"
                aria-label={approvals + " awaiting approval"}
              >
                {approvals}
              </span>
            )}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Shown only when a newer release is out: one click updates and restarts. */
function UpdateButton() {
  const { status, version, progress, error, install } = useUpdate();
  if (status !== "available" && status !== "downloading") return null;
  const busy = status === "downloading";
  const label = busy ? `Updating… ${progress ?? 0}%` : `Update to v${version} and restart`;
  return (
    <button
      type="button"
      onClick={() => void install()}
      disabled={busy}
      aria-label={label}
      title={error || label}
      className={clsx(railItem, error ? "text-danger" : "text-brand")}
    >
      <RailFace icon="download" label={busy ? `${progress ?? 0}%` : error ? "Retry" : "Update"} />
    </button>
  );
}
