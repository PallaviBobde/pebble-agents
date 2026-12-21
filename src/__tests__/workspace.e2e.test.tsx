import { beforeEach, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { DialogProvider } from "@/components/Confirm";
import { Shell } from "@/components/Shell";
import { SettingsView } from "@/views/Settings";
import { HomeView } from "@/views/Home";
import { AgentsView } from "@/views/Agents";
import { AgentDetailView } from "@/views/AgentDetail";
import { useGaps } from "@/stores/gaps";
import { useConversations } from "@/stores/conversations";
import { resetStores } from "@/test/reset";

beforeEach(resetStores);
function Where() {
  const location = useLocation();
  return <output data-testid="current">{location.pathname + location.search}</output>;
}
function workspace() {
  const g = useGaps.getState().createGap({ name: "Team", description: "" });
  const scout = useGaps.getState().addAgent(g.id, { name: "Scout", role: "Research" });
  const smith = useGaps.getState().addAgent(g.id, { name: "Smith", role: "Code" });
  render(
    <DialogProvider>
      <MemoryRouter>
        <Shell>
          <Where />
          <Routes>
            <Route path="/" element={<HomeView />} />
            <Route path="/settings" element={<SettingsView />} />
            <Route path="/agents" element={<AgentsView />} />
            <Route path="/agents/:id" element={<AgentDetailView />} />
            <Route path="*" element={null} />
          </Routes>
        </Shell>
      </MemoryRouter>
    </DialogProvider>,
  );
  return { user: userEvent.setup(), scout, smith };
}
it("exposes Models and Phone access directly, with only the current section highlighted", async () => {
  const { user } = workspace();
  const nav = within(screen.getByRole("navigation", { name: "Main" }));
  await user.click(nav.getByRole("link", { name: "Models" }));
  expect(screen.getByTestId("current")).toHaveTextContent("/settings?tab=models");
  expect(nav.getByRole("link", { name: "Models" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current");
  await user.click(nav.getByRole("link", { name: "Phone access" }));
  expect(screen.getByTestId("current")).toHaveTextContent("/remote");
});
it("opens a private, editable home draft with the chosen assistant without sending it", async () => {
  const { user, smith } = workspace();
  await user.selectOptions(screen.getByRole("combobox", { name: "Assistant" }), smith.id);
  await user.type(screen.getByRole("textbox", { name: "New message" }), "Review repo notes");
  await user.click(screen.getByRole("button", { name: "Open chat" }));
  expect(screen.getByTestId("current")).toHaveTextContent("/agents/" + smith.id);
  expect(screen.getByTestId("current")).not.toHaveTextContent("Review");
  expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Review repo notes");
  expect(useConversations.getState().conversations.flatMap((c) => c.messages)).toHaveLength(0);
});
it("finds a feature by purpose and opens it from the keyboard", async () => {
  const { user } = workspace();
  await user.keyboard("{Control>}k{/Control}");
  const box = screen.getByPlaceholderText("Jump to anything…");
  await user.type(box, "video{Enter}");
  expect(screen.getByTestId("current")).toHaveTextContent("/settings?tab=models&section=video");
  expect(screen.queryByTestId("command-palette")).toBeNull();
});
it("finds a conversation by title and opens the right thread", async () => {
  const { user, scout } = workspace();
  const store = useConversations.getState();
  const id = store.newConversation(scout.id);
  store.appendMessage(id, { id: "1", content: "Supplier shortlist", createdAt: 1, role: "user" });
  await user.keyboard("{Control>}k{/Control}");
  await user.type(screen.getByPlaceholderText("Jump to anything…"), "supplier{Enter}");
  expect(screen.getByTestId("current")).toHaveTextContent("/agents/" + scout.id + "?chat=" + id);
});
it("dismisses keyboard search and restores the launcher", async () => {
  const { user } = workspace();
  const launcher = within(screen.getByRole("complementary")).getByRole("button", { name: "Search" });
  await user.click(launcher);
  await user.keyboard("{Escape}");
  expect(launcher).toHaveFocus();
});

it("opens a media tool from Home and gives the user an in-app way back", async () => {
  const { user } = workspace();
  await user.click(screen.getByRole("link", { name: /Create image/ }));
  expect(screen.getByRole("tab", { name: "Images" })).toHaveAttribute("aria-selected", "true");
  await user.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("textbox", { name: "New message" })).toBeVisible();
});
it("moves through settings tabs from the keyboard", async () => {
  const { user } = workspace();
  await user.click(screen.getByRole("link", { name: "Settings" }));
  screen.getByRole("tab", { name: "Connection" }).focus();
  await user.keyboard("{End}");
  expect(screen.getByRole("tab", { name: "Your data" })).toHaveFocus();
  expect(screen.getByRole("tab", { name: "Your data" })).toHaveAttribute("aria-selected", "true");
});
