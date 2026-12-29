import { beforeEach, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { DialogProvider } from "@/components/Confirm";
import { GapsView } from "@/views/Gaps";
import { GapEditorView } from "@/views/workshop/GapEditor";
import { useGaps } from "@/stores/gaps";
import { useMemory } from "@/stores/memory";
import { useRoutines } from "@/stores/routines";
import { useRuns } from "@/stores/runs";
import { resetStores } from "@/test/reset";

beforeEach(() => {
  resetStores();
  useRuns.setState({ runs: [] });
  useRoutines.setState({ routines: [] });
  useMemory.setState({ notes: [] });
});

function pack(name: string, agentName: string) {
  const gap = useGaps.getState().createGap({ name, description: "", emoji: "", color: "#fff", tags: [] });
  const agent = useGaps.getState().addAgent(gap.id, { name: agentName, role: "Helper" });
  useRoutines
    .getState()
    .add({ name: `${agentName} digest`, agentId: agent.id, agentName, cron: "0 9 * * *", prompt: "", enabled: true });
  const run = useRuns.getState().startRun({ gapId: gap.id, agentId: agent.id, agentName, trigger: "chat" });
  useRuns
    .getState()
    .finishRun(run, { status: "success", tokensIn: 1, tokensOut: 1, costUsd: 0, summary: `${agentName} work` });
  return { gap, agent };
}

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <DialogProvider>
        <Routes>
          <Route path="/gaps" element={<GapsView />} />
          <Route path="/gaps/:id" element={<GapEditorView />} />
        </Routes>
      </DialogProvider>
    </MemoryRouter>,
  );

it("shows a pack only its own schedules and activity, and clears only its own", async () => {
  const user = userEvent.setup();
  const { gap } = pack("Lab", "Scout");
  pack("Studio", "Smith");
  const mine = useRoutines.getState().routines.find((r) => r.agentName === "Scout")!;
  useRoutines.getState().update(mine.id, { nextRunAt: new Date(2027, 0, 4, 9).getTime() });
  open(`/gaps/${gap.id}`);
  const tabs = within(screen.getByRole("navigation", { name: "Pack" }));

  await user.click(tabs.getByRole("button", { name: /Schedules/ }));
  expect(screen.getByText("Scout digest")).toBeVisible();
  expect(screen.queryByText("Smith digest")).toBeNull();
  // The next run is in the future, so it needs a date, not "just now".
  expect(screen.getByText(/next/)).toHaveTextContent(/next .*\b4\b/);

  await user.click(tabs.getByRole("button", { name: /Activity/ }));
  expect(screen.getByText(/Scout work/)).toBeVisible();
  expect(screen.queryByText(/Smith work/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Clear" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Clear" }));
  expect(screen.getByText("No runs yet")).toBeVisible();
  expect(useRuns.getState().runs.map((r) => r.agentName)).toEqual(["Smith"]);
});

it("reads a pack's documents and points to what each agent knows alone", async () => {
  const user = userEvent.setup();
  const { gap, agent } = pack("Lab", "Scout");
  useGaps.getState().addPackKnowledge(gap.id, { title: "Style guide", content: "Prefer plain words.", bytes: 19 });
  useMemory.getState().propose({ agentId: agent.id }, "Likes tea");
  open(`/gaps/${gap.id}?section=knowledge`);
  expect(screen.getByRole("link", { name: /Scout.*1 to review/ })).toHaveAttribute(
    "href",
    `/agents/${agent.id}?tab=knowledge`,
  );
  await user.click(screen.getByRole("button", { name: "Style guide" }));
  expect(screen.getByRole("dialog", { name: "Style guide" })).toHaveTextContent("Prefer plain words.");
});

it("flags packs that need the user, and keeps schedules whose assistant is gone in reach", () => {
  const { gap, agent } = pack("Lab", "Scout");
  const { agent: gone } = pack("Studio", "Smith");
  const failing = useRoutines.getState().routines.find((r) => r.agentId === agent.id)!;
  useRoutines.getState().update(failing.id, { lastFailure: "auth" });
  useGaps.getState().deleteAgent(gone.id);
  open("/gaps");
  expect(screen.getByRole("link", { name: "1 schedule needs a look" })).toHaveAttribute(
    "href",
    `/gaps/${gap.id}?section=schedules`,
  );
  const lost = within(screen.getByRole("region", { name: "Schedules without an assistant" }));
  expect(lost.getByText("Smith digest")).toBeVisible();
  expect(lost.queryByText("Scout digest")).toBeNull();
});

it("forgets a removed owner's memories, and only those", () => {
  const { gap, agent } = pack("Lab", "Scout");
  const { gap: other, agent: smith } = pack("Studio", "Smith");
  const { remember } = useMemory.getState();
  remember({ agentId: agent.id }, "scout's");
  remember({ gapId: gap.id }, "lab's");
  remember({ agentId: smith.id }, "smith's");
  remember({ gapId: other.id }, "studio's");
  useGaps.getState().deleteAgent(smith.id);
  expect(useMemory.getState().notes.map((n) => n.text)).not.toContain("smith's");
  useGaps.getState().deleteGap(gap.id);
  expect(useMemory.getState().notes.map((n) => n.text)).toEqual(["studio's"]);
});
