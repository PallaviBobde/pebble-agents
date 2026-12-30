import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { ChatsLayout } from "@/components/ChatList";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ErrorNotice } from "@/components/ErrorNotice";

function Boom({ explode }: { explode: boolean }): React.ReactElement {
  if (explode) throw new Error("kaboom in a view");
  return <div>view content</div>;
}

/** Lets the test flip a child from throwing to healthy, then hit "Try again". */
function Harness() {
  const [explode, setExplode] = useState(true);
  return (
    <>
      <button onClick={() => setExplode(false)}>heal</button>
      <ErrorBoundary>
        <Boom explode={explode} />
      </ErrorBoundary>
    </>
  );
}

describe("ErrorBoundary", () => {
  it("catches a render throw and shows the message instead of a blank screen", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom explode />
      </ErrorBoundary>,
    );

    expect(screen.getByText(/Something broke/i)).toBeInTheDocument();
    expect(screen.getByText(/kaboom in a view/i)).toBeInTheDocument();
  });

  it("offers a full reload only on the fatal (root) boundary", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(
      <ErrorBoundary>
        <Boom explode />
      </ErrorBoundary>,
    );
    expect(screen.queryByRole("button", { name: /Reload Pebble Agents/i })).not.toBeInTheDocument();
    unmount();

    render(
      <ErrorBoundary fatal>
        <Boom explode />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("button", { name: /Reload Pebble Agents/i })).toBeInTheDocument();
  });

  it("recovers via Try again once the child stops throwing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByText(/Something broke/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /heal/i }));
    await user.click(screen.getByRole("button", { name: /Try again/i }));

    expect(await screen.findByText("view content")).toBeInTheDocument();
    expect(screen.queryByText(/Something broke/i)).not.toBeInTheDocument();
  });

  it("renders children untouched when nothing throws", () => {
    render(
      <ErrorBoundary>
        <Boom explode={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("view content")).toBeInTheDocument();
    expect(screen.queryByText(/Something broke/i)).not.toBeInTheDocument();
  });
});

it("keeps the chat list when one chat crashes, and opens the next chat normally", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const user = userEvent.setup();
  function Next() {
    const navigate = useNavigate();
    return <button onClick={() => navigate("/agents/ok")}>next chat</button>;
  }
  render(
    <MemoryRouter initialEntries={["/agents/bad"]}>
      <Next />
      <Routes>
        <Route element={<ChatsLayout />}>
          <Route path="/agents/bad" element={<Boom explode />} />
          <Route path="/agents/ok" element={<Boom explode={false} />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText("Something broke")).toBeInTheDocument();
  expect(screen.getByRole("searchbox")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "next chat" }));
  expect(screen.getByText("view content")).toBeInTheDocument();
});

describe("ErrorNotice", () => {
  const reject = (reason: unknown) =>
    act(() => {
      window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));
    });

  it("tells the user when nothing else handled a failure, without showing keys", async () => {
    render(<ErrorNotice />);
    reject(new Error("could not reach sk-ant-abcdefgh12345"));
    expect(screen.getByRole("alert")).toHaveTextContent("could not reach [redacted]");
    await userEvent.setup().click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("stays quiet when the user cancelled", () => {
    render(<ErrorNotice />);
    reject(new DOMException("The operation was aborted.", "AbortError"));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
