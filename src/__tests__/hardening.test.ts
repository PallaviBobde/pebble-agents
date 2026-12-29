import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newTurn, setApprover } from "@/lib/security/approval";
import { describeCliTool } from "@/lib/cli/bridge";
import { remoteApprove } from "@/lib/channelRuntime";
import { typedAnswer } from "@/lib/channelRuntime/approvals";
import { runConversationTurn } from "@/lib/engine/conversationTurn";
import { completeModel } from "@/lib/models/completion";
import { buildTools } from "@/lib/tools";
import { workerSource } from "@/lib/tools/web";
import { useConversations } from "@/stores/conversations";
import { useGaps } from "@/stores/gaps";
import { useSettings } from "@/stores/settings";
import type { Agent } from "@/types/domain";

/** One test per defect found while reviewing the branch; each failed before its fix. */
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

beforeEach(() => {
  invoke.mockReset();
  (window as any).__TAURI_INTERNALS__ = {};
});
afterEach(() => {
  setApprover(null);
  vi.unstubAllGlobals();
  delete (window as any).__TAURI_INTERNALS__;
});

const cloud = { kind: "cloud" as const, base: "https://example.org/v1", key: "k", model: "m" };
const tool = { name: "t", description: "", input_schema: { type: "object" as const, properties: {} } };

describe("library models", () => {
  it("renames a call id the provider already used earlier in the turn", async () => {
    const reply = {
      choices: [{ message: { tool_calls: [{ id: "call_0", function: { name: "t", arguments: "{}" } }] } }],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => reply })),
    );
    const first = await completeModel(cloud, "", [{ role: "user", content: "go" }], [tool]);
    expect(first.toolUses[0].id).toBe("call_0");
    const second = await completeModel(cloud, "", [{ role: "assistant", content: first.content }], [tool]);
    expect(second.toolUses[0].id).not.toBe("call_0");
  });

  it("Stop cancels a local request natively and reads as a cancel", async () => {
    const stop = new AbortController();
    let reject: (e: Error) => void = () => {};
    invoke.mockImplementation((cmd: string) => {
      if (cmd === "local_model") return new Promise((_, no) => (reject = no));
      reject(new Error("connection closed"));
      return Promise.resolve();
    });
    const provider = { kind: "local" as const, model: "llama3.2:1b" };
    const run = completeModel(provider, "", [{ role: "user", content: "hi" }], [], stop.signal);
    await vi.waitFor(() => expect(invoke).toHaveBeenCalled());
    stop.abort();
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(invoke).toHaveBeenCalledWith("shell_cancel", { id: invoke.mock.calls[0][1].id });
  });
});

describe("approval prompts show what is being approved", () => {
  it("a web request shows its body and headers, with keys masked", async () => {
    const asked = vi.fn(async () => "denied" as const);
    setApprover(asked);
    const agent = { id: "a", model: "claude-opus-5-5", skills: [{ kind: "http", enabled: true }], connectors: [] };
    const { executors } = buildTools(agent as unknown as Agent);
    await executors
      .http_request(
        {
          url: "https://x.test",
          method: "POST",
          body: "my diary",
          headers: { Authorization: "Bearer abcdefghij", "X-Id": "7" },
        },
        { agent: agent as unknown as Agent, turn: newTurn() },
      )
      .catch(() => {});
    const { body } = (asked.mock.calls as unknown as [{ body: string }][])[0][0];
    expect(body).toContain("my diary");
    expect(body).toContain('"X-Id":"7"');
    expect(body).not.toContain("abcdefghij");
  });

  it("a CLI edit shows the change, and long text says how much is hidden", () => {
    const edit = describeCliTool("Edit", { file_path: "/a", old_string: "one", new_string: "two" });
    expect(edit.body).toMatch(/\/a[\s\S]*one[\s\S]*two/);
    const write = describeCliTool("Write", { file_path: "/a", content: "x".repeat(1300) });
    expect(write.body).toContain("100 more characters not shown");
  });

  it("a bare yes on Discord explains how to answer instead of vanishing", async () => {
    invoke.mockResolvedValue("m1");
    const channel = { kind: "discord" as const, token: "t", chatId: "c", key: "a__d", senderId: "u", remote: true };
    const stop = new AbortController();
    const answer = remoteApprove({ title: "Run it?", body: "ls", channel, signal: stop.signal });
    expect(typedAnswer(channel, "yes")).toBe(true);
    await vi.waitFor(() => {
      const texts = invoke.mock.calls.filter(([c]) => c === "discord_send_bot").map(([, a]) => a.text);
      expect(texts.some((t: string) => /^Your assistant wants to run it\.\n\nReply “yes \d+”/.test(t))).toBe(true);
    });
    stop.abort();
    expect(await answer).toBe("denied");
  });
});

it("a turn that fails leaves no step spinning", async () => {
  const gap = useGaps.getState().createGap({ name: "P", description: "" });
  const agent = useGaps.getState().addAgent(gap.id, { name: "A", role: "r" });
  const id = useConversations.getState().newConversation(agent.id);
  useSettings.setState({ runtime: "api", apiKey: "" });
  const extraTools = [{ def: tool, run: async () => "" }];
  const turn = runConversationTurn(agent, id, "go", { trigger: "chat", extraTools });
  const reply = () => useConversations.getState().get(id)!.messages[1];
  useConversations.getState().updateMessage(id, reply().id, { toolCalls: [{ id: "1", name: "t", status: "running" }] });
  await expect(turn).rejects.toThrow("No API key");
  expect(reply().toolCalls?.[0].status).toBe("error");
});

it("sandboxed code runs without eval, which the app's CSP refuses", () => {
  const src = workerSource("return 1");
  expect(src).not.toMatch(/new Function|eval\(/);
  expect(() => new Function(src)).not.toThrow();
});
