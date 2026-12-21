import { Link, useSearchParams } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { Tabs } from "@/components/ui";
import { useSettings } from "@/stores/settings";
import { PageBody, PageHeader } from "@/components/Shell";
import { isDesktop } from "@/lib/platform";
import { ModelsSection } from "./settings/ModelsSection";
import { ApiSection } from "./settings/ApiSection";
import { RuntimeSection } from "./settings/RuntimeSection";
import { RemoteSection } from "./settings/RemoteSection";
import { AppearanceSection } from "./settings/AppearanceSection";
import { PricingSection } from "./settings/PricingSection";
import { DataSection } from "./settings/DataSection";
import { UpdateCheck } from "./settings/UpdateCheck";

const APP_VERSION = __APP_VERSION__;

const TABS = [
  { id: "connection", label: "Connection", icon: "plug" },
  { id: "appearance", label: "Appearance", icon: "settings" },
  { id: "phone", label: "Phone access", icon: "phone" },
  { id: "data", label: "Your data", icon: "book" },
];

export function SettingsView() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get("tab"))?.id ?? "connection";
  const setTab = (tab: string) => setParams({ tab }, { replace: true });
  const runtime = useSettings((s) => s.runtime);
  if (params.get("tab") === "models")
    return (
      <div>
        <PageHeader
          title="Models & tools"
          back={{ to: "/", label: "Home" }}
          actions={
            <Link to="/settings" className="btn-outline">
              <Icon name="plug" size={16} />
              Connection
            </Link>
          }
        />
        <PageBody className="space-y-5">
          <ModelsSection />
        </PageBody>
      </div>
    );
  return (
    <div>
      <PageHeader
        title="Settings"
        back={{ to: "/", label: "Home" }}
        actions={isDesktop() ? <UpdateCheck /> : undefined}
      />
      <PageBody className="max-w-3xl space-y-5">
        <Tabs tabs={TABS} value={tab} onChange={setTab} className="flex-wrap gap-y-2 border-b border-border pb-1" />
        {tab === "connection" && (
          <>
            <Link to="/settings?tab=models" className="card flex items-center gap-3 p-4 hover:border-brand/60">
              <Icon name="layers" className="shrink-0 text-brand" size={22} />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">Models &amp; tools</h2>
                <p className="text-[13px] text-ink-3">
                  Choose local or cloud AI, generate images and videos, or set up voice.
                </p>
              </div>
              <Icon name="chevron" size={16} />
            </Link>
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
        {tab === "phone" && <RemoteSection />}
        {tab === "data" && <DataSection />}
        <p className="text-center text-xs text-ink-3">Forge {APP_VERSION} · Saved on this device</p>
      </PageBody>
    </div>
  );
}
