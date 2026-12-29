import type { ReactNode } from "react";
import clsx from "clsx";
import { Icon } from "./Icon";
import { useBack } from "@/hooks/useBack";

/** One width for the whole app. Pages fill it with columns, not with longer lines. */
const WIDTH = "mx-auto w-full max-w-7xl px-5 lg:px-8";

/** Standard page header used across views. */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Back to the previous screen; `to` and `label` are the parent, used only
   *  when the page was opened fresh and there is nothing to go back to. */
  back?: { to: string; label: string };
}) {
  return (
    <div className="sticky top-0 z-10 bg-bg" data-tauri-drag-region>
      <div className={WIDTH} data-tauri-drag-region>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-3 pt-5" data-tauri-drag-region>
          <div className="min-w-0 flex-1 basis-56">
            {back && <BackLink {...back} />}
            <h1 className="text-balance break-words text-xl font-semibold leading-tight tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 break-words text-[13px] leading-snug text-ink-3">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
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

/** The icon-only back arrow in chat headers, for windows too narrow to show the chat list. */
export function BackButton({ fallback, label, className }: { fallback: string; label: string; className?: string }) {
  const { back, hasHistory } = useBack(fallback);
  return (
    <button
      onClick={back}
      className={clsx("btn-icon", className)}
      aria-label={hasHistory ? "Back" : `Back to ${label}`}
      title={hasHistory ? "Back" : label}
    >
      <Icon name="chevron" size={16} className="rotate-180" />
    </button>
  );
}

/** Standard page body width and padding. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("anim-rise pb-10 pt-5", WIDTH, className)}>{children}</div>;
}
