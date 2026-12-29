import { beforeEach, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { ChatList } from "@/components/ChatList";
import { chatAge, chatSnippet } from "@/lib/ui/chatRows";
import { useConversations } from "@/stores/conversations";
import { useGaps } from "@/stores/gaps";
import { useOpenChat } from "@/stores/openChat";
import type { Conversation } from "@/types/domain";

const Where = () => {
  const { pathname, search, state } = useLocation();
  return <output data-testid="at">{pathname + search + (state?.pick ? " picked" : "")}</output>;
};

let id = "";
beforeEach(() => {
  localStorage.clear();
  useConversations.setState({ conversations: [] });
  useOpenChat.setState({ id: "" });
  const gaps = useGaps.getState();
  const gap = gaps.createGap({ name: "Lab", description: "", emoji: "", color: "#fff", tags: [] });
  const agent = gaps.addAgent(gap.id, { name: "Scout", role: "Research" });
  const chats = useConversations.getState();
  id = chats.newConversation(agent.id);
  chats.appendMessage(id, { id: "1", role: "user", content: "Best desks", createdAt: 1 });
  chats.newConversation(agent.id); // Empty, so it has no row.
});

it("lists chats, finds them by name, and reopens the one the address already names", async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ChatList />
      <Where />
    </MemoryRouter>,
  );
  const row = () => screen.getByRole("link", { name: /Scout · You: Best desks/ });
  expect(screen.getByRole("group", { name: "Today" })).toContainElement(row());
  await user.click(row());
  expect(screen.getByTestId("at")).toHaveTextContent(`chat=${id} picked`);
  act(() => useOpenChat.setState({ id }));
  expect(row()).toHaveAttribute("aria-current", "true");

  await user.type(screen.getByRole("searchbox", { name: "Search chats" }), "zzz");
  expect(screen.getByText("No chats match.")).toBeInTheDocument();
  await user.clear(screen.getByRole("searchbox", { name: "Search chats" }));
  await user.type(screen.getByRole("searchbox", { name: "Search chats" }), "scout");
  expect(row()).toBeInTheDocument();
});

it("groups by calendar day and shows plain words", () => {
  const now = new Date(2026, 4, 20, 0, 30).getTime();
  expect(chatAge(now - 60_000, now)).toBe("Today");
  expect(chatAge(now - 31 * 60_000, now)).toBe("Yesterday");
  expect(chatAge(now - 40 * 864e5, now)).toBe("Older");
  const chat = (m: object) => ({ messages: [m] }) as unknown as Conversation;
  expect(chatSnippet(chat({ role: "assistant", content: "## **Done** see [this](x)\n- a" }))).toBe("Done see this a");
  expect(chatSnippet(chat({ role: "assistant", content: "", pending: true }))).toBe("Working…");
});
