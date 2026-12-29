/** `http` and `code` skills: plain HTTP requests and sandboxed JavaScript. */
import { preview } from "@/lib/security/approval";
import { httpFetch } from "@/lib/security/http";
import { redact } from "@/lib/platform/log";
import { RESPONSE_LIMIT } from "./shared";
import type { ClientTool } from "./types";

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "a website";
  }
};

export const httpTool: ClientTool = {
  def: {
    name: "http_request",
    description:
      "Make an HTTP request to a URL and return the response body. Use for calling public APIs or fetching web pages.",
    input_schema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Absolute URL" },
        method: { type: "string", enum: ["GET", "POST", "PUT", "DELETE"], default: "GET" },
        headers: { type: "object", description: "Optional request headers" },
        body: { type: "string", description: "Optional request body" },
      },
      required: ["url"],
    },
  },
  run: async (input, ctx) => {
    const method = String(input.method ?? "GET").toUpperCase();
    const url = String(input.url);
    const headers = input.headers as Record<string, string> | undefined;
    const body = input.body as string | undefined;
    // The person approves what is sent, not just where. Keys stay masked: this
    // can be shown in a phone chat.
    const sends = [
      headers && Object.keys(headers).length && `Headers: ${preview(JSON.stringify(redact(headers)))}`,
      body && `Body:\n${preview(String(body))}`,
    ].filter(Boolean);
    const r = await httpFetch({
      method,
      url,
      headers,
      body,
      signal: ctx.signal,
      prompt: {
        agentId: ctx.agent.id,
        channel: ctx.channel,
        turn: ctx.turn,
        signal: ctx.signal,
        title: `Allow ${method} request?`,
        body: [`${method} ${url}`, ...sends].join("\n\n"),
        confirmLabel: "Send",
        phone: { wants: `send information to ${hostOf(url)}`, risky: true },
      },
    });
    return `HTTP ${r.status}\n${r.body.slice(0, RESPONSE_LIMIT)}`;
  },
};

export const jsTool: ClientTool = {
  def: {
    name: "run_javascript",
    description:
      "Execute JavaScript in a sandbox. Use `return` for the result, or console.log. Use for calculations and data manipulation. No network or DOM access.",
    input_schema: {
      type: "object",
      properties: { code: { type: "string", description: "JavaScript source to run" } },
      required: ["code"],
    },
  },
  run: async (input) => runInWorker(String(input.code ?? "")),
};

const JS_TIMEOUT_MS = 4000;

/**
 * Everything a worker could reach the network or saved data with. The code is
 * written by a model that may have read a hostile page, and running it asks
 * nobody, so these are removed before it starts.
 */
const BLOCKED_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "EventSource",
  "WebTransport",
  "importScripts",
  "Worker",
  "SharedWorker",
  "indexedDB",
  "caches",
  "cookieStore",
  "BroadcastChannel",
  "navigator",
];

/**
 * The worker's whole script. The code is part of the script rather than passed
 * to `new Function`, which the app's CSP (no 'unsafe-eval') refuses to run.
 */
export function workerSource(code: string): string {
  return `
for (const k of ${JSON.stringify(BLOCKED_GLOBALS)}) {
  for (let o = self; o; o = Object.getPrototypeOf(o)) delete o[k];
  if (k in self) Object.defineProperty(self, k, { value: undefined });
}
const logs = [];
(async (console) => {
${code}
})({ log: (...a) => logs.push(a.map(String).join(" ")) }).then(
  (r) => self.postMessage({ ok: true, result: r === undefined ? "" : String(r), logs }),
  (e) => self.postMessage({ ok: false, result: String(e), logs }),
);`;
}

/** Run code in a throwaway Web Worker so it never blocks the UI thread. */
function runInWorker(code: string, timeoutMs = JS_TIMEOUT_MS): Promise<string> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([workerSource(code)], { type: "application/javascript" }));
    const worker = new Worker(url);
    const done = (out: string) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(out);
    };
    const timer = setTimeout(() => done("Error: execution timed out."), timeoutMs);
    // A syntax error stops the script before it can report anything itself.
    worker.onerror = (e) => done(`Error: ${e.message}`);
    worker.onmessage = (e: MessageEvent<{ ok: boolean; result: string; logs?: string[] }>) => {
      const { ok, result, logs } = e.data;
      const out = [logs?.length ? logs.join("\n") : "", result ? `=> ${result}` : ""].filter(Boolean).join("\n");
      done(ok ? out || "(no output)" : `Error: ${result}`);
    };
  });
}
