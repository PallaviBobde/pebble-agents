import { useEffect, useState } from "react";
import { Card, CardHeader } from "@/components/ui";
import { invoke } from "@/lib/platform";
import { useRuns } from "@/stores/runs";

export function Performance({ total }: { total: number }) {
  const [stats, setStats] = useState<{ cpu: number; ram: number } | null>();
  const runs = useRuns((s) => s.runs);
  const recent = runs.find((r) => r.runtime === "library" && r.endedAt && r.status === "success");
  useEffect(() => {
    let alive = true,
      timer: number;
    async function sample() {
      if (!document.hidden) {
        try {
          const next = await invoke<{ cpu: number; ram: number }>("machine_stats");
          if (alive) setStats(next);
        } catch {
          if (alive) setStats(null);
        }
      }
      if (alive) timer = window.setTimeout(sample, 4000);
    }
    void sample();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  const seconds = recent?.endedAt ? (recent.endedAt - recent.startedAt) / 1000 : 0;
  return (
    <Card>
      <CardHeader
        title="Performance"
        hint="System usage sampled about every five seconds while visible. Reply speed includes tool time and model loading."
      />
      {stats ? (
        <div className="grid grid-cols-2 gap-4">
          {(
            [
              ["CPU", stats.cpu, 100, Math.round(stats.cpu) + "%"],
              ["Memory", stats.ram, total, stats.ram.toFixed(1) + " GiB / " + total],
            ] as const
          ).map(([name, value, max, label]) => (
            <div key={name} className="rounded-lg bg-surface-2 p-3">
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span>{name}</span>
                <strong>{label}</strong>
              </div>
              <meter className="mt-1 w-full" aria-label={name} value={value} max={max} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-ink-3">
          {stats === null ? "System metrics unavailable." : "Measuring system usage…"}
        </p>
      )}
      <p className="mt-3 text-xs text-ink-2">
        {runs.some((r) => r.runtime === "library" && !r.endedAt) ? "Model request running · " : ""}
        {recent && seconds > 0
          ? `Last reply · ${recent.model} · ${seconds.toFixed(1)} s · ${recent.tokensOut} output tokens · ${(recent.tokensOut / seconds).toFixed(1)} tokens/s`
          : "Run a library model to see reply speed."}
      </p>
    </Card>
  );
}
