import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { invoke, isDesktop } from "@/lib/platform";
import { activateLocal, maintainLibrary } from "@/lib/models/library";
import { completeModel, endpoint } from "@/lib/models/completion";
import { useSettings } from "@/stores/settings";
import { ModelsSection } from "@/views/settings/ModelsSection";
import { VideoModels } from "@/views/settings/VideoModels";
import { saveVideo } from "@/lib/platform/saveFile";
vi.mock("@/lib/platform", () => ({ isDesktop: vi.fn(() => true), invoke: vi.fn(), openExternal: vi.fn() }));
vi.mock("@/lib/platform/saveFile", () => ({ saveVideo: vi.fn(async () => true) }));
const mock = vi.mocked(invoke);
const model = "llama3.2:1b";
const cloud = { kind: "cloud" as const, base: "https://example.org/v1", key: "token", model: "chat" };
const listing = { ram: 8, free: 20000, ready: true, models: [{ id: model, installed: false, mb: 1300 }] };
function RouteDisplay() {
  return <output aria-label="Route">{useLocation().search}</output>;
}
function showLibrary(section = "") {
  render(
    <MemoryRouter initialEntries={["/settings?tab=models" + (section ? "&section=" + section : "")]}>
      <ModelsSection />
      <RouteDisplay />
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.mocked(isDesktop).mockReturnValue(true);
  mock.mockReset();
  useSettings.setState({ runtime: "codex", provider: undefined, lastUsed: {}, cleanup: true });
});
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});
it("downloads only on click, probes and activates the listed model", async () => {
  let installed = false;
  mock.mockImplementation(async (cmd, args) => {
    if (cmd === "machine_stats") return { cpu: 10, ram: 6 };
    if (args?.op === "list") return { ...listing, models: [{ ...listing.models[0], installed }] };
    if (args?.op === "pull") {
      installed = true;
      return {};
    }
    return { message: { tool_calls: [{ function: { name: "forge_check", arguments: { value: "hello" } } }] } };
  });
  showLibrary();
  const button = await screen.findByRole("button", { name: "Download & use" });
  expect(mock.mock.calls.some((c) => c[1]?.op === "pull")).toBe(false);
  await userEvent.click(button);
  expect(await screen.findByText("Active")).toBeVisible();
  expect(screen.getByText("Tool check passed")).toBeVisible();
  expect(mock.mock.calls.filter((c) => c[0] === "local_model").map((c) => c[1]?.op)).toEqual([
    "list",
    "pull",
    "chat",
    "list",
  ]);
  expect(useSettings.getState().provider).toEqual({ kind: "local", model });
});
it("keeps current runtime if the probe fails", async () => {
  mock.mockResolvedValueOnce({ message: { content: "hello" } });
  await expect(activateLocal(model, false)).rejects.toThrow("tool check");
  expect(useSettings.getState().runtime).toBe("codex");
});
it("only removes stale unselected managed installs", async () => {
  useSettings.setState({
    provider: { kind: "local", model },
    lastUsed: { [model]: 1, recent: Date.now(), old: 1, missing: 1 },
  });
  mock
    .mockResolvedValueOnce({ models: [model, "recent", "old"].map((id) => ({ id, installed: true })) })
    .mockResolvedValueOnce(null);
  await maintainLibrary();
  expect(mock).toHaveBeenCalledTimes(2);
  expect(mock).toHaveBeenLastCalledWith("local_model", { op: "delete", model: "old" });
  expect(useSettings.getState().lastUsed?.old).toBeUndefined();
});
it("uses HTTPS and preserves tool ids and results for cloud models", async () => {
  expect(() => endpoint("http://example.org")).toThrow();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        choices: [{ message: { tool_calls: [{ id: "t", function: { name: "read", arguments: '{"path":"a"}' } }] } }],
      }),
    )
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "done" } }] }));
  vi.stubGlobal("fetch", fetch);
  const tools = [{ name: "read", description: "Read", input_schema: {} }];
  const first = await completeModel(cloud, "test", [], tools);
  expect(first.toolUses[0].input).toEqual({ path: "a" });
  await completeModel(
    cloud,
    "test",
    [
      { role: "assistant", content: first.content },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: "result" }] },
    ],
    tools,
  );
  expect(JSON.parse(fetch.mock.calls[1][1].body).messages.at(-1)).toEqual({
    role: "tool",
    content: "result",
    tool_call_id: "t",
  });
});
it("submits video only once and fetches authenticated content from the provider", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: "v", status: "queued" }))
    .mockResolvedValueOnce(Response.json({ id: "v", status: "completed" }))
    .mockResolvedValueOnce(new Response("video"));
  vi.stubGlobal("fetch", fetch);
  render(<VideoModels />);
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox"), "Ocean");
  await user.type(document.querySelector("input[type=password]")!, "key");
  for (const name of ["Generate paid video", "Check video status", "Save MP4"])
    await user.click(await screen.findByRole("button", { name }));
  await waitFor(() => expect(saveVideo).toHaveBeenCalledOnce());
  expect(fetch.mock.calls[2][0]).toBe("https://openrouter.ai/api/v1/videos/v/content?index=0");
  expect(fetch.mock.calls.filter((c) => c[1].method === "POST")).toHaveLength(1);
});

it("shows a RAM and CPU sample plus measured benchmark scores", async () => {
  mock.mockImplementation(async (cmd, args) => {
    if (cmd === "machine_stats") return { cpu: 32, ram: 6.5 };
    if (args?.op === "list") return { ...listing, models: [{ ...listing.models[0], installed: true }] };
    return { message: { content: "42" }, eval_count: 2, prompt_eval_count: 10 };
  });
  showLibrary();
  expect(await screen.findByText(/32%/)).toBeVisible();
  expect(screen.getByText(/6.5 GiB/)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Benchmark" }));
  expect(await screen.findByText(/1 of 3 correct/)).toBeVisible();
});
it("routes coding only to verified installed local models", async () => {
  const lib = await import("@/lib/models/library");
  const local = { kind: "local" as const, model };
  const coder = "qwen2.5-coder:3b";
  mock.mockResolvedValue({ ...listing, models: [{ id: coder, installed: true }] });
  useSettings.setState({ autoRoute: true, checkedModels: { [coder]: true } });
  expect(await lib.routeModel(local, "debug this Python function")).toEqual({ ...local, model: coder });
  expect(await lib.routeModel(cloud, "debug this Python function")).toEqual(cloud);
  useSettings.setState({ checkedModels: {} });
  expect(await lib.routeModel(local, "debug this Python function")).toEqual(local);
});
it("previews a generated cloud image before saving", async () => {
  mock.mockResolvedValue(listing);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        choices: [{ message: { images: [{ image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } }] } }],
      }),
    ),
  );
  showLibrary("images&where=cloud");
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Image prompt"), "A mountain");
  await user.type(screen.getByLabelText("OpenRouter image key"), "key");
  await user.click(screen.getByRole("button", { name: "Generate paid image" }));
  expect(await screen.findByAltText("Generated image")).toBeVisible();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 429 })),
  );
  await user.click(screen.getByRole("button", { name: "Generate paid image" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("429");
  expect(screen.getByAltText("Generated image")).toBeVisible();
});

it("uses the keyboard to switch between direct links and retains creative drafts", async () => {
  mock.mockResolvedValue(listing);
  const user = userEvent.setup();
  showLibrary("images&where=cloud");
  const images = screen.getByRole("tab", { name: "Images", selected: true });
  await user.type(screen.getByLabelText("Image prompt"), "Lake at dawn");
  images.focus();
  await user.keyboard("{ArrowRight}");
  expect(screen.getByRole("tab", { name: "Video", selected: true })).toHaveFocus();
  expect(screen.getByLabelText("Route")).toHaveTextContent("tab=models&section=video");
  expect(screen.getByLabelText("Image prompt")).not.toBeVisible();
  await user.type(screen.getByRole("textbox", { name: "Scene" }), "A wave");
  await user.click(images);
  expect(screen.getByLabelText("Image prompt")).toHaveValue("Lake at dawn");
  await user.click(screen.getByRole("tab", { name: "Video" }));
  expect(screen.getByRole("textbox", { name: "Scene" })).toHaveValue("A wave");
  expect(mock).not.toHaveBeenCalled();
});
it("opens cloud chat on web, keeps private fields and errors scoped to the provider", async () => {
  vi.mocked(isDesktop).mockReturnValue(false);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 401 })),
  );
  const user = userEvent.setup();
  showLibrary();
  expect(screen.getByRole("tab", { name: "Chat", selected: true })).toBeVisible();
  expect(screen.getByRole("button", { name: "Cloud", pressed: true })).toBeVisible();
  await user.type(screen.getByLabelText(/Provider key/), "example");
  await user.click(screen.getByRole("button", { name: "Test & use cloud model" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("401");
  await user.click(screen.getByRole("tab", { name: "Voice" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Groq API key")).toHaveValue("");
});

it("keeps keys out of Local and downloads out of Cloud, for every kind of model", async () => {
  mock.mockImplementation(async (cmd) => (cmd === "local_media" ? { ram: 8, free: 90000, models: [] } : listing));
  const user = userEvent.setup();
  showLibrary("local");
  const keys = () => screen.queryAllByLabelText(/key/i).filter((el) => el.closest("[hidden]") === null);
  for (const kind of ["Chat", "Images", "Video", "Voice"]) {
    await user.click(screen.getByRole("tab", { name: kind }));
    await user.click(screen.getByRole("button", { name: "Local" }));
    expect(keys(), kind).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Cloud" }));
    expect(keys().length, kind).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /^Download/ }), kind).not.toBeInTheDocument();
  }
});

it("downloads a local image model, offers Use, then makes a picture right there", async () => {
  let installed = false;
  mock.mockImplementation(async (cmd, args) => {
    if (cmd !== "local_media") return listing;
    if (args?.op === "list")
      return {
        ram: 8,
        free: 90000,
        models: [{ id: "sdxs-512", kind: "image", mb: 883, left: installed ? 0 : 933, installed }],
      };
    if (args?.op === "pull") installed = true;
    return args?.op === "generate" ? { mime: "image/png", data: "iVBORw0KGgo=" } : null;
  });
  const user = userEvent.setup();
  showLibrary("images&where=local");
  await user.click(await screen.findByRole("button", { name: "Download SDXS" }));
  await user.click(await screen.findByRole("button", { name: "Use SDXS" }));
  await user.type(screen.getByLabelText("What should it show?"), "A red fox");
  await user.click(screen.getByRole("button", { name: "Create image" }));
  expect(await screen.findByAltText("A red fox")).toBeVisible();
  expect(mock).toHaveBeenCalledWith(
    "local_media",
    expect.objectContaining({ op: "generate", model: "sdxs-512", prompt: "A red fox" }),
  );
});

it("explains a resumed video job without resubmitting it", () => {
  sessionStorage.setItem("videoJob", "v123");
  render(<VideoModels />);
  expect(screen.getByRole("status")).toHaveTextContent(/resume/i);
  expect(screen.getByRole("button", { name: "Check video status" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Generate paid video" })).not.toBeInTheDocument();
});
