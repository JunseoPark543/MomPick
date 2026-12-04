type RecordValue = Record<string, unknown>;

export type InstagramIncomingText = {
  messageId: string;
  senderId: string;
  accountId: string;
  timestamp: number;
  text: string;
};

function record(value: unknown): RecordValue | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null;
}

/** Extract incoming text only; outgoing echoes, other accounts and non-message events are ignored. */
export function instagramIncomingTexts(payload: unknown, accountId: string): InstagramIncomingText[] {
  const root = record(payload);
  if (!accountId || root?.object !== "instagram" || !Array.isArray(root.entry)) return [];
  const result: InstagramIncomingText[] = [];
  for (const rawEntry of root.entry) {
    const entry = record(rawEntry);
    if (entry?.id !== accountId || !Array.isArray(entry.messaging)) continue;
    for (const rawEvent of entry.messaging) {
      const event = record(rawEvent);
      const sender = record(event?.sender);
      const recipient = record(event?.recipient);
      const message = record(event?.message);
      if (!event || !sender || !recipient || !message || recipient.id !== accountId || sender.id === accountId) continue;
      if (typeof sender.id !== "string" || !sender.id || typeof message.mid !== "string" || !message.mid) continue;
      if (typeof message.text !== "string" || !message.text.trim() || typeof event.timestamp !== "number" || !Number.isFinite(event.timestamp)) continue;
      if (message.is_echo || message.is_self || message.is_deleted || message.is_unsupported) continue;
      result.push({ messageId: message.mid, senderId: sender.id, accountId, timestamp: event.timestamp, text: message.text });
    }
  }
  return result;
}
