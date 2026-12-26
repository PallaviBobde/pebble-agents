import type { Agent, Gap } from "@/types/domain";
import { Buddy } from "@/components/BotFace";
import { Icon } from "@/components/Icon";
import { isRestricted } from "@/lib/security/agentPermissions";
import { useSettings } from "@/stores/settings";
import { useGitHubPermissions } from "@/stores/githubPermissions";

/** A chat with nothing in it yet: who you are talking to, and ways to start. */
export function EmptyChat({ gap, agent, onPrompt }: { gap?: Gap; agent?: Agent; onPrompt: (prompt: string) => void }) {
  const githubGrant = useGitHubPermissions((state) => (agent ? state.grants[agent.id] : undefined));
  const userName = useSettings((s) => s.userName);
  const title = gap ? gap.name : (agent?.name ?? "");
  const starterPrompts = isRestricted(agent)
    ? githubGrant
      ? ["Compare a GitHub branch", ...(githubGrant.allowDrafts ? ["Open a draft pull request"] : [])]
      : []
    : agent?.skills.some((skill) => skill.kind === "schedules" && skill.enabled)
      ? ["Help me plan my day", "Remember a preference for me", "Set up a weekday morning briefing"]
      : ["What can you help me with?", "Help me get started with an idea", "Help me make a plan"];
  return (
    <div className="mx-auto my-auto flex w-full max-w-sm flex-col items-center text-center">
      <div className="flex items-end justify-center pt-6">
        {(gap?.agents.slice(0, 4) ?? (agent ? [agent] : [])).map((a, i) => (
          <Buddy
            key={a.id}
            name={a.name}
            mood={i ? "idle" : "greet"}
            says={i ? undefined : `Hi${userName ? `, ${userName}` : ""}! What shall we do?`}
            className={gap ? "-mx-3 h-44 w-36" : "h-48 w-48"}
          />
        ))}
      </div>
      <h3 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h3>
      {gap ? (
        <p className="mt-3 text-sm text-ink-2">
          {agent
            ? `Message the group, or pick a teammate above to chat one-on-one.`
            : "Add a teammate to start chatting."}
        </p>
      ) : (
        <p className="mt-0.5 text-[13px] text-ink-3">{agent?.role}</p>
      )}
      {agent && (
        <div className="mt-5 grid w-full gap-2">
          {starterPrompts.map((prompt) => (
            <button
              key={prompt}
              onClick={() => onPrompt(prompt)}
              className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-left text-sm text-ink-2 transition-colors hover:border-brand/60 hover:bg-surface-2 hover:text-ink"
            >
              {prompt}
              <Icon aria-hidden name="arrowRight" size={15} className="shrink-0 text-ink-3 group-hover:text-brand" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
