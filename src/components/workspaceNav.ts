export interface Destination {
  label: string;
  to: string;
  icon: string;
  also?: string[];
  keywords?: string;
}

export const primary: Destination[] = [
  { label: "Home", to: "/", icon: "home" },
  { label: "Office", to: "/office", icon: "agents", keywords: "team live floor watch working" },
  { label: "Chats", to: "/agents", icon: "message", keywords: "history conversations assistants" },
  { label: "Explore", to: "/marketplace", icon: "compass", keywords: "assistant store discover" },
];

export const workspace: Destination[] = [
  { label: "Models", to: "/settings?tab=models", icon: "layers", keywords: "ai library" },
  {
    label: "Phone access",
    to: "/remote",
    icon: "phone",
    keywords: "discord telegram bots remote approvals screenshots live",
  },
  { label: "Schedules", to: "/schedules", icon: "clock", keywords: "routines automation" },
  { label: "Activity", to: "/runs", icon: "activity", also: ["/observability"], keywords: "runs logs" },
  { label: "Knowledge", to: "/knowledge", icon: "book", also: ["/memory"], keywords: "documents files" },
];

export const more: Destination[] = [
  { label: "Manage packs", to: "/gaps", icon: "grid", also: ["/workshop", "/architect"] },
  { label: "Terminal", to: "/terminal", icon: "terminal" },
];

export const settings: Destination = {
  label: "Settings",
  to: "/settings",
  icon: "settings",
  keywords: "connection provider subscription API key codex claude",
};

export const tools: Destination[] = [
  {
    label: "Create image",
    icon: "image",
    to: "/settings?tab=models&section=images",
    keywords: "images generate photo picture",
  },
  {
    label: "Create video",
    icon: "video",
    to: "/settings?tab=models&section=video",
    keywords: "videos generate movie clips",
  },
  {
    label: "Voice requests",
    icon: "mic",
    to: "/settings?tab=models&section=voice",
    keywords: "audio notes speech groq",
  },
  {
    label: "Local models",
    icon: "monitor",
    to: "/settings?tab=models&section=local",
    keywords: "download ollama benchmark performance ram cpu offline speed",
  },
  {
    label: "Cloud chat",
    icon: "plug",
    to: "/settings?tab=models&section=cloud",
    keywords: "openrouter free ai model endpoint",
  },
];

export function isActive(item: Destination, path: string, search: string) {
  if (path === "/settings") {
    const models = new URLSearchParams(search).get("tab") === "models";
    return item.to === (models ? "/settings?tab=models" : "/settings");
  }
  return [item.to, ...(item.also ?? [])].some((to) => path === to || path.startsWith(to + "/"));
}
