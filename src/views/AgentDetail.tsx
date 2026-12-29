import { lazy, Suspense, type ComponentType } from "react";
import { ChatPanel } from "@/components/ChatPanel";
import { BotFace } from "@/components/BotFace";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { presenceOf } from "@/lib/ui/presence";
import { usePresence } from "@/stores/presence";
import { useGaps } from "@/stores/gaps";
import type { Agent } from "@/types/domain";
import { Button, EmptyState, Spinner, Tabs } from "@/components/ui";
import { BackButton, PageBody } from "@/components/Page";
import { Icon } from "@/components/Icon";
import { isRestricted } from "@/lib/security/agentPermissions";
import { Chat } from "./agent/Chat";

const ConfigTab = lazy(() => import("./agent/ConfigTab").then((m) => ({ default: m.ConfigTab })));
const SkillsTab = lazy(() => import("./agent/SkillsTab").then((m) => ({ default: m.SkillsTab })));
const KnowledgeTab = lazy(() => import("./agent/KnowledgeTab").then((m) => ({ default: m.KnowledgeTab })));
const LogsTab = lazy(() => import("./agent/LogsTab").then((m) => ({ default: m.LogsTab })));
const PermissionsTab = lazy(() => import("./agent/PermissionsTab").then((m) => ({ default: m.PermissionsTab })));
type Tab = "config" | "skills" | "permissions" | "knowledge" | "logs";
const TABS: { id: Tab; label: string; icon: string; Body: ComponentType<{ agent: Agent }> }[] = [
  { id: "config", label: "About", icon: "settings", Body: ConfigTab },
  { id: "skills", label: "Abilities", icon: "bolt", Body: SkillsTab },
  { id: "permissions", label: "Permissions", icon: "shield", Body: PermissionsTab },
  { id: "knowledge", label: "Knowledge", icon: "book", Body: KnowledgeTab },
  { id: "logs", label: "Activity", icon: "activity", Body: LogsTab },
];

export function AgentDetailView() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const live = usePresence();
  const agent = useGaps((s) => s.findAgent(id)?.agent);
  const gap = useGaps((s) => s.findAgent(id)?.gap);
  const updateAgent = useGaps((s) => s.updateAgent);
  const requestedTab = TABS.find((item) => item.id === params.get("tab"))?.id;
  const customize = !!requestedTab;
  const setTab = (tab?: Tab) => {
    const next = new URLSearchParams(params);
    if (tab) next.set("tab", tab);
    else next.delete("tab");
    setParams(next, { replace: true, state });
  };
  if (!agent || !gap)
    return (
      <PageBody>
        <EmptyState
          icon="agents"
          title="Assistant not found"
          action={<Button onClick={() => navigate("/agents")}>Back to chats</Button>}
        />
      </PageBody>
    );
  const restricted = isRestricted(agent);
  const tabs = TABS.filter((item) =>
    restricted ? item.id !== "skills" && item.id !== "knowledge" : item.id !== "permissions",
  );
  const selected = tabs.find((item) => item.id === requestedTab) ?? tabs[0];
  const Body = selected.Body;
  const groupPath = `/agents/pack/${gap.id}`;
  const fromGroup =
    typeof state?.fromGroup === "string" &&
    (state.fromGroup === groupPath || state.fromGroup.startsWith(`${groupPath}?chat=`))
      ? state.fromGroup
      : null;
  const who = (
    <>
      <BackButton fallback={fromGroup ?? "/agents"} label={fromGroup ? gap.name : "Chats"} className="md:hidden" />
      <BotFace name={agent.name} size={34} mood={presenceOf(agent, live).mood} />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold leading-tight">{agent.name}</h1>
        <p className="truncate text-xs text-ink-3">
          {fromGroup && (
            <>
              <Link to={fromGroup} className="text-brand hover:underline">
                Back to {gap.name}
              </Link>
              {" · "}
            </>
          )}
          {agent.role}
        </p>
      </div>
    </>
  );
  return (
    <div className="flex h-full flex-col">
      {customize && (
        <div className="shrink-0 border-b border-border px-4">
          <div className="flex h-14 items-center gap-3" data-tauri-drag-region>
            {who}
            <Button variant="primary" icon="message" onClick={() => setTab(undefined)}>
              Back to chat
            </Button>
          </div>
          <Tabs tabs={tabs} value={selected.id} onChange={setTab} className="-mb-px" />
        </div>
      )}
      <div className={customize ? "hidden" : "relative flex min-h-0 flex-1"}>
        <div className="min-w-0 flex-1">
          <Chat
            key={`${agent.id}:${params.get("chat") ?? ""}:${state?.pick ?? ""}`}
            agent={agent}
            initialConversationId={params.get("chat") ?? undefined}
            heading={who}
            actions={
              <button className="btn-icon" aria-label="Customize" title="Customize" onClick={() => setTab("config")}>
                <Icon name="settings" size={17} />
              </button>
            }
          />
        </div>
        <ChatPanel
          title="Details"
          footer={
            <Link to={`/remote?agent=${agent.id}`} className="btn-outline w-full">
              <Icon name="phone" size={15} /> Use from your phone
            </Link>
          }
        >
          <div className="flex flex-col items-center px-5 pb-5 text-center">
            <BotFace name={agent.name} size={72} />
            <p className="mt-3 text-pretty text-[13px] text-ink-2">
              {agent.status === "paused" ? "Automation is paused." : "Ready when you are."}
            </p>
            <Link to={`/gaps/${gap.id}`} className="mt-1 max-w-full truncate text-xs text-ink-3 hover:text-ink">
              In {gap.name}
            </Link>
          </div>
          <Facts
            title="Can do"
            icon="check"
            items={agent.skills.filter((k) => k.enabled).map((k) => k.name)}
            empty="Nothing added yet."
            action="Change what it can do"
            onOpen={() => setTab("skills")}
          />
          <Facts
            title="Knows"
            icon="book"
            items={[...(gap.knowledge ?? []), ...agent.knowledge].map((d) => d.title)}
            empty="No documents yet."
            action="Add documents"
            onOpen={() => setTab("knowledge")}
          />
        </ChatPanel>
      </div>
      {customize && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl space-y-5 px-5 py-6">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/remote?agent=${agent.id}`} className="btn-outline">
                <Icon name="phone" size={15} />
                Phone access
              </Link>
              <Link to={`/gaps/${gap.id}`} className="btn-ghost">
                Manage pack
              </Link>
              <button
                role="switch"
                aria-label="Run automatically"
                aria-checked={agent.status !== "paused"}
                onClick={() => updateAgent(agent.id, { status: agent.status === "paused" ? "active" : "paused" })}
                className="btn-ghost ml-auto"
              >
                {agent.status === "paused" ? "Automation paused" : "Automation active"}
              </button>
            </div>
            <Suspense fallback={<Spinner label="Loading customization" />}>
              <Body key={`${agent.id}:${selected.id}`} agent={agent} />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );
}

function Facts(props: {
  title: string;
  icon: string;
  items: string[];
  empty: string;
  action: string;
  onOpen: () => void;
}) {
  return (
    <section className="border-t border-border px-5 py-4">
      <h3 className="text-xs font-medium text-ink-3">{props.title}</h3>
      {props.items.length ? (
        <ul className="mt-2 space-y-1.5 text-[13px] text-ink-2">
          {props.items.slice(0, 6).map((item, i) => (
            <li key={i} className="flex items-center gap-2">
              <Icon name={props.icon} size={13} className="shrink-0 text-ink-3" />
              <span className="min-w-0 truncate" title={item}>
                {item}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-ink-3">{props.empty}</p>
      )}
      <button className="mt-2.5 text-xs text-brand hover:underline" onClick={props.onOpen}>
        {props.action}
        {props.items.length > 6 && ` (${props.items.length - 6} more)`}
      </button>
    </section>
  );
}
