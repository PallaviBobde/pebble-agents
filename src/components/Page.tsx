import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import clsx from "clsx";
import { Icon } from "./Icon";
import { useBack } from "@/hooks/useBack";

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
