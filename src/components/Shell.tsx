import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import clsx from "clsx";
import { CommandPalette } from "./CommandPalette";
import { Icon } from "./Icon";
import { SaveWarning } from "./SaveWarning";
import { ForgeMark, SearchButton, Sidebar } from "./Sidebar";
import { isActive, more, primary, settings, workspace } from "./workspaceNav";
import { useChannelRuntime } from "@/stores/channelRuntime";

/** The app frame: navigation beside the page, or behind a menu button on narrow windows. */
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
