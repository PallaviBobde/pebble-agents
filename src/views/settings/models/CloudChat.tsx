import { useState } from "react";
import { Button, Card, CardHeader, Field } from "@/components/ui";
import { completeModel } from "@/lib/models/completion";
import { freeBase } from "@/lib/models/library";
import { useSettings } from "@/stores/settings";
import type { Task } from "./useTask";

/** An OpenAI-compatible provider: tested with one real reply before it is used. */
export function CloudChat({ task }: { task: Task }) {
  const { provider, runtime } = useSettings();
  const { busy, error } = task;
  const cloud = provider?.kind === "cloud" ? provider : undefined;
  const [base, setBase] = useState(cloud?.base ?? freeBase);
  const [model, setModel] = useState(cloud?.model ?? "openrouter/free");
  const [key, setKey] = useState(cloud?.key ?? "");
  return (
    <Card>
      <CardHeader
        title="Cloud chat"
        hint="Use an OpenAI-compatible Chat Completions provider. It receives your chat, relevant knowledge and tool output."
      />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 p-3">
          <div>
            <p className="text-sm font-medium">OpenRouter free</p>
            <p className="text-xs text-ink-3">Requires a key. Usage limits apply.</p>
          </div>
          <Button
            className="h-9 px-3 text-[13px]"
            disabled={!!busy || (base === freeBase && model === "openrouter/free")}
            onClick={() => {
              if (base !== freeBase) setKey("");
              setBase(freeBase);
              setModel("openrouter/free");
              task.clearError();
            }}
          >
            {base === freeBase && model === "openrouter/free" ? "Preset selected" : "Use free preset"}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="API base URL">
            <input
              type="url"
              className="input"
              value={base}
              onChange={(e) => {
                setBase(e.target.value);
                setKey("");
                task.clearError();
              }}
            />
          </Field>
          <Field label="Model ID">
            <input
              className="input"
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                task.clearError();
              }}
            />
          </Field>
        </div>
        <Field label="Provider key" hint="Stored on this device and excluded from backups.">
          <input
            type="password"
            autoComplete="off"
            className="input"
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              task.clearError();
            }}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={!!busy || !base.trim() || !model.trim() || (base.trim() === freeBase && !key.trim())}
            onClick={() =>
              void task.run("cloud", "Testing cloud connection", async () => {
                const next = { kind: "cloud" as const, base: base.trim(), model: model.trim(), key: key.trim() };
                await completeModel(next, "Reply briefly.", [{ role: "user", content: "Reply OK." }], []);
                useSettings.setState({ provider: next, runtime: "library" });
              })
            }
          >
            Test & use cloud model
          </Button>
          <p className="text-xs text-ink-3">Paid models may charge for this test and replies.</p>
        </div>
        {error?.at === "cloud" && (
          <p role="alert" className="text-[13px] text-danger">
            {error.text}
          </p>
        )}
        {runtime === "library" &&
          cloud &&
          cloud.base === base.trim() &&
          cloud.model === model.trim() &&
          cloud.key === key.trim() && (
            <p role="status" className="break-all text-[13px] text-success">
              Using {cloud.model} for workspace chat.
            </p>
          )}
      </div>
    </Card>
  );
}
