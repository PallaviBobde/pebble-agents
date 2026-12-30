import { Navigate, useSearchParams } from "react-router-dom";
import { useSettings } from "@/stores/settings";
import { PageBody, PageHeader } from "@/components/Page";
import { isDesktop } from "@/lib/platform";
import { ModelsSection } from "./settings/ModelsSection";
import { ApiSection } from "./settings/ApiSection";
import { RuntimeSection } from "./settings/RuntimeSection";
import { AppearanceSection } from "./settings/AppearanceSection";
import { PricingSection } from "./settings/PricingSection";
import { DataSection } from "./settings/DataSection";
import { UpdateCheck } from "./settings/UpdateCheck";

const APP_VERSION = __APP_VERSION__;

const TITLES: Record<string, [title: string, subtitle: string]> = {
  connection: ["Connection", "Choose how your assistants reply."],
  appearance: ["Appearance", "Your name and how Pebble Agents looks."],
  data: ["Your data", "Back up, move or reset what Pebble Agents keeps on this device."],
};

export function SettingsView() {
  const [params] = useSearchParams();
  const requested = params.get("tab") ?? "";
  const tab = requested in TITLES ? requested : "connection";
  const runtime = useSettings((s) => s.runtime);
  // Phone settings live on their own page now.
  if (requested === "phone") return <Navigate to="/remote" replace />;
  if (requested === "models")
    return (
      <div>
        <PageHeader title="Models" subtitle="Choose what powers chat, images, video and voice." />
        <PageBody className="space-y-5">
          <ModelsSection />
        </PageBody>
      </div>
    );
  return (
    <div>
      <PageHeader
        title={TITLES[tab][0]}
        subtitle={TITLES[tab][1]}
        actions={isDesktop() ? <UpdateCheck /> : undefined}
      />
      <PageBody className="space-y-5">
        {tab === "connection" && (
          <>
            <RuntimeSection />
            {runtime === "api" && <ApiSection />}
            <details className="rounded-xl border border-border p-4">
              <summary className="cursor-pointer text-sm font-medium text-ink-2">Model pricing</summary>
              <div className="mt-4">
                <PricingSection />
              </div>
            </details>
          </>
        )}
        {tab === "appearance" && <AppearanceSection />}
        {tab === "data" && <DataSection />}
        <p className="text-center text-xs text-ink-3">Pebble Agents {APP_VERSION} · Saved on this device</p>
      </PageBody>
    </div>
  );
}
