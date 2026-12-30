import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "@/App";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ErrorNotice } from "@/components/ErrorNotice";
import { DialogProvider } from "@/components/Confirm";
// Bundled, not fetched: the desktop app works offline and calls no font CDN.
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/globals.css";
import { foldBrainsIntoAgents } from "@/lib/packs/foldBrains";
import { installGlobalErrorHandlers, logger } from "@/lib/platform/log";

import { maintainLibrary } from "@/lib/models/library";
installGlobalErrorHandlers();
const cleanModels = () => void maintainLibrary().catch((e) => console.warn("Model cleanup deferred", e));
cleanModels();
window.setInterval(cleanModels, 86400000);

// Stores hydrate synchronously from localStorage, so this sees the saved data.
// A failed upgrade step must not stop the window from opening; it runs again next launch.
try {
  foldBrainsIntoAgents();
} catch (error) {
  logger("app").error("upgrade step failed", { error });
}

function mount() {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary title="Pebble Agents hit an unexpected error" fatal>
        <DialogProvider>
          <App />
          <ErrorNotice />
        </DialogProvider>
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

mount();

// End-to-end test builds only (VITE_FORGE_E2E=1 at build time): expose the
// stores and channel runtime so a test can set the app up without the GUI.
if (import.meta.env.VITE_FORGE_E2E) {
  void Promise.all([
    import("@/stores/gaps"),
    import("@/stores/settings"),
    import("@/stores/channelRuntime"),
    import("@/stores/conversations"),
    import("@/stores/runs"),
    import("@/lib/channelRuntime"),
  ]).then(([gaps, settings, rt, convs, runs, channels]) => {
    (window as unknown as { __forge: object }).__forge = {
      ...gaps,
      ...settings,
      ...rt,
      ...convs,
      ...runs,
      ...channels,
    };
  });
}
