// Only in memory. Unsent text stays out of disk storage, backups and navigation URLs.
const drafts = new Map<string, Map<string, string>>();

export function chatDrafts(owner: string) {
  return drafts.get(owner);
}

export function saveChatDraft(owner: string, thread: string, text: string) {
  const slots = drafts.get(owner) ?? new Map<string, string>();
  if (text) slots.set(thread, text);
  else slots.delete(thread);
  if (slots.size) drafts.set(owner, slots);
  else drafts.delete(owner);
}

/** Home always begins a separate request. Keep an unfinished new chat in History. */
export function stageChatDraft(agentId: string, text: string) {
  const owner = "agent:" + agentId;
  const slots = drafts.get(owner);
  const previous = slots?.get("");
  if (slots && previous) {
    let n = 1;
    while (slots.has("draft:" + n)) n++;
    slots.set("draft:" + n, previous);
  }
  saveChatDraft(owner, "", text);
}
