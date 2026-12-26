import { beforeEach, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useGaps } from "@/stores/gaps";
import { useConversations } from "@/stores/conversations";
import { resetStores } from "@/test/reset";
import { AgentDetailView } from "@/views/AgentDetail";
import { stageChatDraft } from "@/lib/ui/chatDrafts";
import { Chat } from "@/views/agent/Chat";

beforeEach(resetStores);

function setup() {
  const pack = useGaps.getState().createGap({ name: "Office", description: "" });
  const agent = useGaps.getState().addAgent(pack.id, { name: "Lois", role: "Editor" });
  const store = useConversations.getState();
  const id = store.newConversation(agent.id);
  store.appendMessage(id, { id: "u", role: "user", content: "Project brief", createdAt: 1 });
  store.appendMessage(id, { id: "a", role: "assistant", content: "Rainforest data", createdAt: 2 });
  return { agent, id, user: userEvent.setup() };
}

it("keeps each draft in its own thread and finds a chat by its reply", async () => {
  const { agent, user } = setup();
  render(<Chat agent={agent} />);
  const input = screen.getByRole("textbox", { name: "Message" });
  await user.type(input, "Private notes");
  await user.click(screen.getByRole("button", { name: "New chat" }));
  expect(input).toHaveValue("");
  await user.type(input, "Another draft");
  await user.click(screen.getByRole("button", { name: "History" }));
  const history = within(screen.getByRole("dialog", { name: "Chat history" }));
  const search = history.getByRole("textbox", { name: "Search conversation history" });
  expect(search).toHaveFocus();
  await user.type(search, "missing");
  expect(history.getByText(/No chats found/)).toBeVisible();
  await user.clear(search);
  await user.type(search, "rainforest");
  await user.click(history.getByRole("button", { name: /Project brief/ }));
  expect(input).toHaveValue("Private notes");
  await user.click(screen.getByRole("button", { name: "New chat" }));
  expect(input).toHaveValue("Another draft");
  expect(useConversations.getState().conversations).toHaveLength(1);
});

it("dismisses history with Escape, restoring focus without changing the thread", async () => {
  const { agent, user } = setup();
  render(<Chat agent={agent} />);
  const button = screen.getByRole("button", { name: "History" });
  await user.click(button);
  await user.keyboard("{Escape}");
  expect(button).toHaveAttribute("aria-expanded", "false");
  expect(button).toHaveFocus();
});

function Location() {
  const { search } = useLocation();
  const navigate = useNavigate();
  return (
    <button onClick={() => navigate(-1)} data-testid="location">
      {search}
    </button>
  );
}

it("keeps the selected chat while moving through assistant settings and the model library", async () => {
  const { agent, id, user } = setup();
  render(
    <MemoryRouter initialEntries={[`/agents/${agent.id}?chat=${id}`]}>
      <Location />
      <Routes>
        <Route path="/agents/:id" element={<AgentDetailView />} />
        <Route path="/settings" element={<p>Models</p>} />
      </Routes>
    </MemoryRouter>,
  );
  const input = screen.getByRole("textbox", { name: "Message" });
  await user.type(input, "Edit this");
  await user.click(screen.getByRole("button", { name: "Customize" }));
  await user.click(screen.getByRole("tab", { name: "Abilities" }));
  expect(screen.getByTestId("location")).toHaveTextContent(`?chat=${id}&tab=skills`);
  await user.click(screen.getByRole("button", { name: "Back to chat" }));
  expect(screen.getByTestId("location").textContent).toBe(`?chat=${id}`);
  await user.click(screen.getByRole("button", { name: "Connect to chat" }));
  await user.click(screen.getByRole("link", { name: /Browse models/ }));
  expect(screen.getByTestId("location")).toHaveTextContent("?tab=models&section=cloud");
  await user.click(screen.getByTestId("location"));
  expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Edit this");
});

it("starts a Home request separately from an unfinished new chat", async () => {
  const { agent, user } = setup();
  stageChatDraft(agent.id, "Unsent draft");
  stageChatDraft(agent.id, "New task");
  render(<Chat agent={agent} initialConversationId="new" />);
  const input = screen.getByRole("textbox", { name: "Message" });
  expect(input).toHaveValue("New task");
  await user.click(screen.getByRole("button", { name: "History" }));
  await user.click(screen.getByRole("button", { name: /Unsent draft/ }));
  expect(input).toHaveValue("Unsent draft");
  expect(useConversations.getState().conversations).toHaveLength(1);
});
