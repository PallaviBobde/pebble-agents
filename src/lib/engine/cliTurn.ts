import { taint } from "@/lib/security/approval";
import { readsOwnFiles } from "@/lib/security/importance";
import { addTools, buildCliBridgeTools, cliResultIsUntrusted } from "@/lib/tools";
import { buildMcpConfig } from "@/lib/cli/mcp";
import { streamClaudeCode } from "@/lib/cli/claudeCode";
import type { ToolDef } from "@/lib/models/claude";
import { useGaps } from "@/stores/gaps";
import { catchUp } from "@/lib/history/context";
import type { AgentTurnResult, PreparedTurn } from "./types";

/**
 * CLI tools withheld from unattended runs: everything that can read, write or
 * execute on the machine, plus the ways around those. Grep and Glob read file
 * contents as surely as Read does, Task can spawn a subagent that holds the
 * tools its parent gave up, and WebFetch is an exfiltration path — denying
 * Read alone just makes the model reach for the next one along.
 */
const CLI_MACHINE_TOOLS = [
  "Bash",
  "Read",
  "Write",
  "Edit",
  "NotebookEdit",
  "Grep",
  "Glob",
  "Task",
  "Agent",
  "WebFetch",
];

export async function runCli(
  runtime: "codex" | "claude-code",
  { agent, history, opts, ctx, system, userText, extra }: PreparedTurn,
): Promise<AgentTurnResult> {
  const codex = runtime === "codex";
  const gap = useGaps.getState().findGap(agent.gapId);
  const unattended = !!opts.headless && !opts.channel?.remote;
  const local = buildCliBridgeTools(agent, runtime, opts.headless);
  const defs = local.defs.filter((d): d is ToolDef => "input_schema" in d);
  const executors = local.executors;
  addTools(defs, executors, extra);
  const webSearch = codex && agent.skills.some((s) => s.enabled && s.kind === "web_search");
  const resume = codex ? "" : (opts.resumeSessionId ?? "");
  const inputs = new Map<string, unknown>();
  const result = await streamClaudeCode(
    {
      model: codex ? "" : agent.model,
      system:
        codex && executors.search_files
          ? system +
            "\nFor local files use the Pebble Agents tools (the 'forge' MCP server). Start with search_files under ~/Desktop, ~/Documents or ~/Downloads as appropriate. Use the returned absolute paths. The CLI working directory is temporary."
          : system,
      prompt: catchUp(history, agent.id, !!resume) + userText,
      resume,
      ...(codex
        ? { provider: "codex" as const, webSearch }
        : {
            mcpConfig: gap ? buildMcpConfig(gap) : undefined,
            env: gap?.env && Object.keys(gap.env).length ? gap.env : undefined,
            disallowedTools: [
              ...new Set([...(unattended ? CLI_MACHINE_TOOLS : []), ...(opts.packChat ? ["Agent", "Task"] : [])]),
            ],
          }),
      bridge:
        codex && !defs.length
          ? undefined
          : { defs, executors, ctx, onTool: opts.onTool, approvals: !codex && !unattended },
    },
    {
      signal: opts.signal,
      onText: opts.onText,
      onTool: (ev) => {
        if (ev.input) inputs.set(ev.id, ev.input);
        if (ev.status !== "running" && cliResultIsUntrusted(ev.name, ev.output))
          taint(ctx.turn, readsOwnFiles(ev.name, inputs.get(ev.id)));
        opts.onTool?.(ev);
      },
    },
  );
  return {
    text: result.text,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    costUsd: 0,
    sessionId: codex ? undefined : result.sessionId,
    untrusted: ctx.turn.untrusted,
  };
}
