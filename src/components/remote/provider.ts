export type ChannelKind = "telegram" | "discord";

export const PROVIDER: Record<ChannelKind, { name: string; icon: string }> = {
  telegram: { name: "Telegram", icon: "send" },
  discord: { name: "Discord", icon: "message" },
};

export const PROVIDERS = Object.keys(PROVIDER) as ChannelKind[];
