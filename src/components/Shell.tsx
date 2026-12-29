import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { CommandPalette } from "./CommandPalette";
import { SaveWarning } from "./SaveWarning";
import { Rail, SectionPages } from "./Sidebar";
import { isWithin, sections } from "./workspaceNav";

/** The app frame: the rail, then one panel holding a section's pages and the page itself. */
export function Shell({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const { pathname, search, key } = useLocation();
  const action = useNavigationType();
  const positions = useRef(new Map<string, number>());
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
  const section = sections.find((s) => isWithin(s, pathname, search));
  return (
    <div className="flex h-dvh w-full flex-col-reverse overflow-hidden bg-frame text-ink md:flex-row">
      <Rail />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg md:my-2 md:mr-2 md:flex-row md:rounded-2xl md:border md:border-border">
        {section?.pages && <SectionPages section={section} />}
        <main ref={main} className="forge-main min-h-0 min-w-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
      <CommandPalette />
      <SaveWarning />
    </div>
  );
}
