import { create } from "zustand";

/** The conversation on screen, so the chat list can mark it. Empty for a new or no chat. */
export const useOpenChat = create<{ id: string }>(() => ({ id: "" }));
