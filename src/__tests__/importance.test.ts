import { beforeEach, describe, expect, it, vi } from "vitest";
import { describeCommand, isNewDocument, isRoutineCommand, readsOwnFiles } from "@/lib/security/importance";
import { newTurn, taint, type ApprovalRequest, type ChannelRef } from "@/lib/security/approval";
import { remoteApprove, answerApproval } from "@/lib/channelRuntime";
import { useChannelRuntime } from "@/stores/channelRuntime";
import { forPhone, wantsCode } from "@/lib/shared/phoneText";

const invoke = vi.hoisted(() => vi.fn(async () => 1));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
const exists = vi.hoisted(() => vi.fn(async () => false));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists }));

describe("which commands run without asking", () => {
  it.each([
    "ls -la ~/Documents",
    'find ~/Desktop -iname "*invoice*" 2>/dev/null | head -20',
    "cd ~/Documents && cat notes.txt",
    "date; whoami",
    'open -a "Google Chrome"',
  ])("runs %s", (c) => expect(isRoutineCommand(c)).toBe(true));

  it.each(
    [
      "rm -rf ~/Documents",
      "ls; rm x",
      "ls\nrm x",
      "ls & rm x",
      "echo hi > ~/notes.txt",
      "echo $(rm x)",
      "echo `rm x`",
      "cat $HOME/.ssh/id_rsa",
      "cat ~/.zshrc",
      'cat ~/".ssh"/config',
      "cat ~/.s''sh/config",
      "cat ~/Library/Messages/chat.db",
      "cat ~/Li*/Messages/chat.db",
      "cat ~/Documents/passwords.txt",
      "grep -ri bank ~",
      "find . -name x -delete",
      "find . -exec rm x +",
      "sort -o notes.txt other.txt",
      "sort --compress-program=evil a",
      "PATH=. ls",
      "./ls",
      "curl https://example.com",
      "open -a Terminal run.command",
      "open evil.command",
      "git status",
      "",
    ].filter(Boolean),
  )("asks about %s", (c) => expect(isRoutineCommand(c)).toBe(false));

  it("checks the folder it runs in", () => expect(isRoutineCommand("cat config", "/Users/a/.ssh")).toBe(false));

  it("says what a command does, whatever reason was given", () => {
    const said = describeCommand("sudo rm -rf /x", "", "tidy up");
    expect(said).toMatchObject({ wants: "make a change with full control of your Mac", risky: true });
    expect(said.importance).toBeUndefined();
  });
});

it("only a new, everyday document counts as routine to write", async () => {
  expect(await isNewDocument("/Users/a/Desktop/plan.txt")).toBe(true);
  for (const p of ["/Users/a/.zshrc", "/Users/a/Library/x", "/Users/a/Desktop/x.command", "/Users/a/../b/x", "/etc/x"])
    expect(await isNewDocument(p), p).toBe(false);
  exists.mockResolvedValueOnce(true);
  expect(await isNewDocument("/Users/a/Desktop/plan.txt")).toBe(false);
});

it("treats downloads and program output as somebody else's words", () => {
  expect(readsOwnFiles("read_file", { path: "/Users/a/Documents/x" })).toBe(true);
  expect(readsOwnFiles("read_file", { path: "/Users/a/Downloads/x" })).toBe(false);
  expect(readsOwnFiles("run_shell", { command: "python x.py" })).toBe(false);
  expect(readsOwnFiles("http_request", { url: "https://x.com" })).toBe(false);
});

describe("how often the phone is asked", () => {
  const channel: ChannelRef = { kind: "telegram", token: "t", chatId: "1", key: "a__b", remote: true };
  const open = () => useChannelRuntime.getState().approvals;
  const request = (phone: ApprovalRequest["phone"], turn = newTurn()) => ({
    title: "Run?",
    body: "exact",
    turn,
    channel,
    phone,
  });
  const answer = async (p: Promise<string>, decision: "ok" | "trust" | "no" = "ok") => {
    await vi.waitFor(() => expect(open()).toHaveLength(1));
    answerApproval(open()[0].id, decision);
    return p;
  };
  const look = { wants: "read a file", importance: "routine" as const };
  const screen = { wants: "use the screen", importance: "screen" as const };

  beforeEach(() => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    invoke.mockClear();
    useChannelRuntime.setState({ approvals: [], trustUntil: {} });
  });

  it("never for routine actions, even after reading the owner's own files", async () => {
    const turn = newTurn();
    expect(await remoteApprove(request(look, turn))).toBe("ok");
    taint(turn, true);
    expect(await remoteApprove(request(look, turn))).toBe("ok");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("once per task after outside content, and a refusal grants nothing", async () => {
    const turn = newTurn();
    taint(turn);
    expect(await answer(remoteApprove(request(look, turn)), "no")).toBe("denied");
    expect(await answer(remoteApprove(request(look, turn)))).toBe("ok");
    expect(await remoteApprove(request(look, turn))).toBe("ok");
    // Another task starts from nothing.
    const other = newTurn();
    taint(other);
    expect(await answer(remoteApprove(request(look, other)))).toBe("ok");
  });

  it("own files read after a web page do not wash the page away", () => {
    const turn = newTurn();
    taint(turn);
    taint(turn, true);
    expect(turn).toEqual({ untrusted: true, ownFilesOnly: false });
  });

  it("asks before going online once files were read, since an address can carry them out", async () => {
    const turn = newTurn();
    taint(turn, true);
    expect(await answer(remoteApprove(request({ ...look, online: true }, turn)), "no")).toBe("denied");
  });

  it("once per task for the mouse and keyboard, and again if outside content arrives", async () => {
    const turn = newTurn();
    expect(await answer(remoteApprove(request(screen, turn)))).toBe("ok");
    expect(await remoteApprove(request(screen, turn))).toBe("ok");
    taint(turn);
    expect(await answer(remoteApprove(request(screen, turn)), "no")).toBe("denied");
  });

  it("every time for important ones, and 15 minutes given despite the warning still excludes risky ones", async () => {
    const turn = newTurn();
    taint(turn);
    const move = { wants: "move a file" };
    expect(await answer(remoteApprove(request(move, turn)))).toBe("ok");
    expect(await answer(remoteApprove(request(move, turn)), "trust")).toBe("ok");
    expect(await remoteApprove(request(move, turn))).toBe("ok");
    expect(await answer(remoteApprove(request({ wants: "delete it", risky: true }, turn)), "no")).toBe("denied");
  });
});

describe("messages for a phone", () => {
  it("drops code, page source and Markdown marks but keeps the words", () => {
    const out = forPhone(
      "## Done\n\n**Your résumé** is in `Documents`.\n```html\n<html><b>x</b></html>\n```\n\n| Name | Size |\n|---|---|\n| a | 2 |\n- [Site](https://a.com)",
    );
    expect(out).toContain("Done\n\nYour résumé is in Documents.");
    expect(out).toContain("Name · Size");
    expect(out).toContain("• Site: https://a.com");
    expect(out).not.toMatch(/[`*#|<>]/);
  });
  it("leaves ordinary writing alone", () => {
    for (const t of ["2 < 3 and 5 > 4", "Costs $5. snake_case_name", "Hi!\n\nAll good."]) expect(forPhone(t)).toBe(t);
  });
  it("shows code only when asked for it", () => {
    expect(wantsCode("show me the code")).toBe(true);
    expect(wantsCode("make my html resume a pdf and send it")).toBe(false);
  });
});
