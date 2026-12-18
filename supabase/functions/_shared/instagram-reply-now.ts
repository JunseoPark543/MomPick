// The browser only selects an existing invitation or queued conversation.
// User text, recipient IDs and outgoing messages are never accepted as commands.
export type Inbox = "invites" | "messages";
export type PendingItem = {
  id: string;
  username: string;
  description: string;
  check?: string;
};
export type PendingList = { items: PendingItem[]; more: boolean };
export type ReplyOutcome = "sent" | "reacted" | "skipped" | "expired" | "failed" | "unknown" | "queued";
export type ResultCode = ReplyOutcome | "changed" | "limited" | "permission" | "settings";
export type NowResult = { outcome: ResultCode; accepted: number };
export type ManualRequest =
  | { action: "list"; inbox: Inbox }
  | { action: "run"; inbox: "invites"; targets: { id: string; check: string }[] }
  | { action: "run"; inbox: "messages"; messageId: string };
