import { useState, type ComponentType } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button, EmptyState, Modal, Pills } from "@/components/ui";
import { PageBody, PageHeader } from "@/components/Page";
import { usePublished } from "@/stores/published";
import { Icon } from "@/components/Icon";
import { useRoutines } from "@/stores/routines";
import { useGaps } from "@/stores/gaps";
import type { Gap } from "@/types/domain";
import { ActivitySection } from "./sections/Activity";
import { SchedulesSection } from "./sections/Schedules";
import { KnowledgeSection } from "./sections/Knowledge";
import { AgentsSection } from "./sections/Agents";
import { IdentitySection } from "./sections/Identity";
import { McpSection } from "./sections/Mcp";
import { EnvironmentSection } from "./sections/Environment";
import { AdvancedSection } from "./sections/Advanced";
import { useExportGap } from "./useExportGap";
import { chatPath } from "@/lib/ui/destinations";
import { encodeShareCode } from "@/lib/packs/gapfile";

const PAGES = {
  agents: { label: "Agents", icon: "agents", Body: AgentsSection },
  knowledge: { label: "Knowledge", icon: "book", Body: KnowledgeSection },
  schedules: { label: "Schedules", icon: "clock", Body: SchedulesSection },
  activity: { label: "Activity", icon: "activity", Body: ActivitySection },
} satisfies Record<string, { label: string; icon: string; Body: ComponentType<{ gap: Gap }> }>;
/** Set up once, then left alone, so they share one tab. */
const SETTINGS = {
  identity: { label: "Details", icon: "edit", Body: IdentitySection },
  mcp: { label: "MCP servers", icon: "plug", Body: McpSection },
  environment: { label: "Environment", icon: "terminal", Body: EnvironmentSection },
  advanced: { label: "Advanced", icon: "settings", Body: AdvancedSection },
} satisfies Record<string, { label: string; icon: string; Body: ComponentType<{ gap: Gap }> }>;
const SECTIONS = { ...PAGES, ...SETTINGS };
type Section = keyof typeof SECTIONS;

/**
 * The pack page — the one place a pack is viewed and edited. Everything a
 * `.gap` file carries lives here: its agents and what they know,
 * their schedules and activity, and its settings down to the raw JSON.
 */
export function GapEditorView() {
  const exportGap = useExportGap();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const gap = useGaps((s) => s.findGap(id));
  // `?section=knowledge` opens a section directly (links from an agent's Knowledge tab).
  const [params, setParams] = useSearchParams();
  const requested = params.get("section") ?? "";
  const section = (requested in SECTIONS ? requested : "agents") as Section;
  const inSettings = section in SETTINGS;
  const setSection = (next: Section) => setParams({ section: next }, { replace: true });
  const publish = usePublished((s) => s.publish);
  const unpublish = usePublished((s) => s.unpublish);
  const published = usePublished((s) => (gap ? s.isPublished(gap.slug) : false));
  const routines = useRoutines((s) => s.routines);
  const [share, setShare] = useState(false);
  const [copyState, setCopyState] = useState("");

  if (!gap) {
    return (
      <PageBody>
        <EmptyState
          icon="grid"
          title="Pack not found"
          action={<Button onClick={() => navigate("/gaps")}>Back to packs</Button>}
        />
      </PageBody>
    );
  }

  const { Body } = SECTIONS[section];
  const counts: Partial<Record<string, number>> = {
    agents: gap.agents.length,
    knowledge: gap.knowledge?.length,
    schedules: routines.filter((r) => gap.agents.some((a) => a.id === r.agentId)).length,
  };
  const tabs = [
    ...Object.entries(PAGES).map(([id, page]) => ({ id: id as Section, ...page, on: section === id })),
    { id: "identity" as Section, label: "Settings", icon: "settings", on: inSettings },
  ];

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        back={{ to: "/gaps", label: "Packs" }}
        title={gap.name}
        subtitle={gap.description || undefined}
        actions={
          <>
            <Button
              icon="upload"
              onClick={() => {
                setCopyState("");
                setShare(true);
              }}
            >
              Sharing
            </Button>
            {gap.agents.length > 0 && (
              <Link className="btn-primary" to={chatPath(gap)}>
                <Icon name="message" size={15} /> Open chat
              </Link>
            )}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <nav aria-label="Pack" className="shrink-0 border-b border-border">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3.5 pb-2 lg:px-[26px]">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setSection(t.id)}
                aria-current={t.on ? "page" : undefined}
                className="group flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-[13px] text-ink-2 transition-colors hover:bg-surface-2/60 hover:text-ink aria-[current]:bg-surface-2 aria-[current]:font-medium aria-[current]:text-ink"
              >
                <Icon name={t.icon} size={15} className="text-ink-3 group-aria-[current]:text-brand" />
                {t.label}
                {!!counts[t.id] && <span className="text-[11px] tabular-nums text-ink-3">{counts[t.id]}</span>}
              </button>
            ))}
          </div>
        </nav>

        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-7xl space-y-5 px-5 py-6 lg:px-8">
            {inSettings && (
              <Pills
                label="Pack settings"
                options={Object.entries(SETTINGS).map(([id, { label }]) => ({ id: id as Section, label }))}
                value={section}
                onChange={setSection}
              />
            )}
            <Body gap={gap} />
          </div>
        </div>
      </div>
      {share && (
        <Modal open onClose={() => setShare(false)} title="Share this pack">
          <p className="mb-4 text-sm text-ink-2">Export a file or copy a share code to give someone this pack.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon="download"
              onClick={() => {
                setShare(false);
                void exportGap(gap);
              }}
            >
              Export pack
            </Button>
            <Button
              icon="copy"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(encodeShareCode(gap));
                  setCopyState("Share code copied.");
                } catch {
                  setCopyState("Couldn’t copy the code. You can export the pack instead.");
                }
              }}
            >
              Copy share code
            </Button>
          </div>
          {copyState && (
            <p role="status" className="mt-2 text-sm text-ink-2">
              {copyState}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="text-sm text-ink-2">
              {published ? "Listed in Explore on this device." : "Add this pack to Explore on this device."}
            </p>
            <Button onClick={() => (published ? unpublish(gap.slug) : publish(gap))}>
              {published ? "Remove listing" : "List in Explore"}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
