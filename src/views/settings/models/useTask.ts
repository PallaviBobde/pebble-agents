import { useState } from "react";
import { errorMessage } from "@/lib/shared/runError";

/** One model job at a time across the panels: what is running, and where the last one failed. */
export function useTask() {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<{ at: string; text: string }>();
  return {
    busy,
    error,
    clearError: () => setError(undefined),
    async run(at: string, label: string, work: () => Promise<void>) {
      setBusy(label);
      setError(undefined);
      try {
        await work();
      } catch (e) {
        setError({ at, text: errorMessage(e) });
      } finally {
        setBusy("");
      }
    },
  };
}
export type Task = ReturnType<typeof useTask>;
