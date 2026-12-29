import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "./Icon";
import { destinations as pages, tools, type Destination } from "./workspaceNav";
import { useGaps } from "@/stores/gaps";
import { useRoutines } from "@/stores/routines";
import { useSettings } from "@/stores/settings";
import { useConversations } from "@/stores/conversations";
import { conversationPath } from "@/lib/ui/destinations";

const destinations: Destination[] = [
  ...pages,
  ...tools,
  { label: "Build a pack", keywords: "new pack", icon: "hammer", to: "/workshop" },
  { label: "Describe a pack to the Architect", icon: "spark", to: "/architect" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const toggle = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!document.querySelector('[role="dialog"]:not([data-testid="command-palette"])')) setOpen((v) => !v);
      }
    };
    const show = () => setOpen(true);
    window.addEventListener("keydown", toggle);
    window.addEventListener("forge:command-open", show);
    return () => {
      window.removeEventListener("keydown", toggle);
      window.removeEventListener("forge:command-open", show);
    };
  }, []);
  return open ? <SearchDialog close={() => setOpen(false)} /> : null;
}

function SearchDialog({ close }: { close: () => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const theme = useSettings((s) => s.theme);
  const gaps = useGaps((s) => s.gaps);
  const routines = useRoutines((s) => s.routines);
  const conversations = useConversations((s) => s.conversations);
  const names = new Map<string, string>();
  const commands = destinations.map(({ label, to, keywords, icon }) => ({
    label,
    icon,
    hint: "",
    keywords,
    run: () => navigate(to),
  }));
  for (const gap of gaps) {
    names.set(gap.id, gap.name);
    for (const a of gap.agents) {
      names.set(a.id, a.name);
      commands.push({
        label: a.name,
        icon: "agents",
        hint: a.role,
        keywords: gap.name,
        run: () => navigate("/agents/" + a.id),
      });
    }
    const docs = [
      ...(gap.knowledge ?? []).map((d) => ({ d, to: `/gaps/${gap.id}?section=knowledge` })),
      ...gap.agents.flatMap((a) => a.knowledge.map((d) => ({ d, to: `/agents/${a.id}?tab=knowledge` }))),
    ];
    for (const { d, to } of docs)
      commands.push({ label: d.title, icon: "book", hint: gap.name, keywords: "document", run: () => navigate(to) });
    for (const r of routines.filter((r) => gap.agents.some((a) => a.id === r.agentId)))
      commands.push({
        label: r.name,
        icon: "clock",
        hint: gap.name,
        keywords: "schedule routine",
        run: () => navigate(`/gaps/${gap.id}?section=schedules`),
      });
    commands.push({
      label: gap.name,
      icon: "grid",
      hint: "Pack",
      keywords: undefined,
      run: () => navigate("/gaps/" + gap.id),
    });
  }
  commands.push({
    label: theme === "dusk" ? "Switch to light theme" : "Switch to dark theme",
    icon: "settings",
    hint: "",
    keywords: "appearance",
    run: () => useSettings.getState().setTheme(theme === "dusk" ? "paper" : "dusk"),
  });
  for (const c of conversations) {
    const name = names.get(c.gapId || c.agentId);
    if (c.messages.length && name)
      commands.push({
        label: c.title,
        icon: "message",
        hint: name,
        keywords: "chat",
        run: () => navigate(conversationPath(c)),
      });
  }
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = commands
    .filter((c) => words.every((w) => [c.label, c.hint, c.keywords].join(" ").toLowerCase().includes(w)))
    .slice(0, 60);
  const current = Math.max(0, Math.min(index, matches.length - 1));
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    field.current?.focus();
    return () => previous?.focus();
  }, []);
  useEffect(() => {
    document.getElementById("result-" + current)?.scrollIntoView?.({ block: "nearest" });
  }, [current, query]);
  return (
    <div
      data-testid="command-palette"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace search"
      className="anim-fade fixed inset-0 z-[60] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={close}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") close();
        if (e.key === "Tab") {
          e.preventDefault();
          field.current?.focus();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (matches.length) setIndex((current + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
        }
        if (e.key === "Enter" && matches[current]) {
          e.preventDefault();
          close();
          matches[current].run();
        }
      }}
    >
      <div
        className="card anim-pop w-full max-w-xl overflow-hidden shadow-soft"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Icon name="search" className="shrink-0 text-ink-3" />
          <input
            ref={field}
            role="combobox"
            aria-autocomplete="list"
            aria-label="Find chats, assistants and tools"
            aria-expanded="true"
            aria-controls="search-list"
            aria-activedescendant={matches.length ? "result-" + current : undefined}
            value={query}
            placeholder="Jump to anything…"
            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3"
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
          />
          <button
            type="button"
            aria-label="Close search"
            className="btn-ghost h-8 px-2 text-xs"
            tabIndex={-1}
            onClick={close}
          >
            Esc
          </button>
        </div>
        <div
          id="search-list"
          role="listbox"
          aria-label="Search results"
          className="max-h-[min(54dvh,410px)] overflow-y-auto p-2"
        >
          {!matches.length && (
            <p role="status" className="px-4 py-8 text-center text-sm text-ink-3">
              No matches. Try a chat title, assistant or tool.
            </p>
          )}
          {matches.map((c, i) => (
            <button
              role="option"
              aria-selected={i === current}
              key={i}
              id={"result-" + i}
              tabIndex={-1}
              onMouseMove={() => setIndex(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                close();
                c.run();
              }}
              className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-ink-2 aria-selected:bg-brand/10 aria-selected:text-brand"
            >
              <Icon name={c.icon} size={16} className="shrink-0" />
              <span className="flex-1 truncate">{c.label}</span>
              {c.hint && <span className="max-w-[42%] truncate text-xs text-ink-3">{c.hint}</span>}
              {i === current && <span aria-hidden>↵</span>}
            </button>
          ))}
        </div>
        <div className="border-t border-border px-5 py-3 text-xs text-ink-3">
          ↑ ↓ &nbsp; Navigate &nbsp; · &nbsp; Enter &nbsp; Open &nbsp; · &nbsp; Esc &nbsp; Close
        </div>
      </div>
    </div>
  );
}
