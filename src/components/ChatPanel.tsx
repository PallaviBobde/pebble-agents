import type { ReactNode } from "react";
import clsx from "clsx";

/** Who a chat is with, beside it. Takes room only in a wide window, unless `open` says otherwise. */
export function ChatPanel({
  title,
  open,
  footer,
  children,
}: {
  title: string;
  open?: boolean;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <aside
      aria-label={title}
      className={clsx(
        "absolute inset-y-0 right-0 z-10 w-64 flex-col border-l border-border bg-bg xl:static",
        open === undefined ? "hidden xl:flex" : open ? "flex max-xl:shadow-soft" : "hidden",
      )}
    >
      <h2 className="flex h-14 shrink-0 items-center px-5 text-[13px] font-semibold" data-tauri-drag-region>
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      <div className="p-3">{footer}</div>
    </aside>
  );
}
