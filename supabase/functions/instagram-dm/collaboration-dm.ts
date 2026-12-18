import type { Db, Invite } from "./collaboration.ts";
import type { AlertSink } from "./alerts.ts";
import { generateCollabOpening } from "../_shared/instagram-gemini.ts";
import { hasDmInstructions, validDmSettings } from "../_shared/instagram-dm-settings.ts";

type MetaGet = (path: string, params: Record<string, string>) => Promise<unknown>;
type Thread = { id?: string; participants?: { data?: { id?: string; username?: string }[] } };
type Contact = { threadId: string; senderId: string; incomingId: string };

export function clipDm(text: string): string {
  const encoder = new TextEncoder();
  let result = "", size = 0;
  for (const character of text) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > 1000) break;
    result += character;
    size += bytes;
  }
  return result.trim();
}

export async function followupEnabled(db: Db, requireAcceptance = false): Promise<boolean> {
  const rows = await db("instagram_collab_control?id=eq.true&select=enabled,followup_enabled", "GET");
  return Array.isArray(rows) && rows[0]?.followup_enabled === true && (!requireAcceptance || rows[0].enabled === true);
}

async function ready(db: Db) {
  const rows = await db("instagram_dm_control?id=eq.true&select=enabled", "GET");
  return Array.isArray(rows) && rows[0]?.enabled === true && await followupEnabled(db, true);
}

// Graph returns a username on an invitation, not a messaging recipient ID.
// Match an exact two-person thread, then confirm that the latest sender is still the same person.
async function latestIncoming(get: MetaGet, threadId: string, senderId: string, username: string) {
  const r = await get(encodeURIComponent(threadId), {
    fields: "messages.limit(1){id,from,created_time}",
  }) as { messages?: { data?: { id?: string; from?: { id?: string; username?: string }; created_time?: string }[] } };
  const m = r?.messages?.data?.[0];
  const age = Date.now() - Date.parse(m?.created_time ?? "");
  if (!m?.id || m.from?.id !== senderId || m.from.username?.toLowerCase() !== username ||
    !Number.isFinite(age) || age < -60_000 || age >= 86_400_000) return null;
  return m.id;
}

async function contact(get: MetaGet, account: string, username: string): Promise<Contact | null> {
  let after: string | undefined;
  for (let page = 0; page < 3; page++) {
    const r = await get(account + "/conversations", {
      platform: "instagram", fields: "id,participants,updated_time", limit: "100", ...(after ? { after } : {}),
    }) as { data?: Thread[]; paging?: { next?: string; cursors?: { after?: string } } };
    if (!Array.isArray(r?.data)) throw new Error("conversation_list_missing");
    const matches = r.data.flatMap((thread) => {
      const people = thread.participants?.data;
      if (!thread.id || people?.length !== 2 || !people.some((p) => p.id === account)) return [];
      const sender = people.find((p) => p.id !== account && p.username?.toLowerCase() === username);
      return sender?.id && /^\d+$/.test(sender.id) ? [{ threadId: thread.id, senderId: sender.id }] : [];
    });
    if (matches.length > 1) return null;
    if (matches.length === 1) {
      const { threadId, senderId } = matches[0];
      const incomingId = await latestIncoming(get, threadId, senderId, username);
      return incomingId ? { threadId, senderId, incomingId } : null;
    }
    after = r.paging?.next ? r.paging.cursors?.after : undefined;
    if (!after) break;
  }
  return null;
}

export type Delivery = { kind: "reply"; text: string } | { kind: "heart"; messageId: string };

export async function deliver(
  endpoint: string, token: string, senderId: string, action: Delivery,
): Promise<string> {
  const payload = action.kind === "heart"
    ? { sender_action: "react", payload: { message_id: action.messageId, reaction: "❤️" } }
    : { message: { text: clipDm(action.text) } };
  const res = await fetch(endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(20_000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ recipient: { id: senderId }, ...payload }),
  });
  const result = await res.json().catch(() => null);
  if (res.status >= 400 && res.status < 500 && result?.error) throw new Error("message_rejected");
  if (!res.ok || !result || result.error || (result.recipient_id && result.recipient_id !== senderId)) {
    throw new Error("send_unconfirmed");
  }
  if (action.kind === "heart" && (result.success === true || result.recipient_id === senderId || result.message_id === action.messageId)) {
    return action.messageId;
  }
  if (action.kind === "reply" && typeof result.message_id === "string" && result.message_id) return result.message_id;
  throw new Error("send_unconfirmed");
}

// Pending invites have no timestamp or guaranteed order. After acceptance Meta
// exposes the original publication time through collaborative_media_search.
async function newestPost(invites: Invite[], get: MetaGet, account: string): Promise<Invite | null> {
  const posts = await Promise.all(invites.map(async (invite) => {
    const result = await get(account, {
      fields: "collaborative_media_search.media_id(" + invite.media_id + "){id,timestamp}",
    }) as { collaborative_media_search?: { id?: string; timestamp?: string } };
    const post = result?.collaborative_media_search;
    const time = Date.parse(post?.timestamp ?? "");
    if (post?.id !== invite.media_id || !Number.isFinite(time)) throw new Error("missing_collaboration_time");
    return { invite, time };
  }));
  posts.sort((a, b) => b.time - a.time);
  return posts[0].time === posts[1].time ? null : posts[0].invite;
}

export async function replyToCollaborator(
  invites: Invite[], db: Db, get: MetaGet, account: string, geminiKey: string,
  send: (sender: string, text: string) => Promise<string>,
  usedEmojis: Set<string>, alerts?: AlertSink, mode: "automatic" | "manual" = "automatic",
): Promise<"sent" | "skipped" | "failed" | "unknown"> {
  if (!invites.length) return "skipped";
  const allowed = () => mode === "manual" || ready(db);
  let invite = invites[0];
  if (invites.length > 1) {
    const latest = await allowed() ? await newestPost(invites, get, account).catch(() => null) : null;
    const skipped = invites.filter((item) => item !== latest).map((item) => item.media_id);
    await db("instagram_collab_attempts?status=eq.accepted&dm_status=is.null&media_id=in.(" + skipped.join(",") + ")",
      "PATCH", { dm_status: "skipped" });
    if (!latest) return "skipped";
    invite = latest;
  }
  const path = "instagram_collab_attempts?media_id=eq." + invite.media_id + "&status=eq.accepted&dm_status=";
  const mark = (value: string) => db(path + "is.null", "PATCH", { dm_status: value });
  let sending = false;
  try {
    const username = invite.media_owner_username?.trim().toLowerCase();
    const caption = invite.caption?.trim();
    if (!username || !/^[a-z0-9._]{1,30}$/.test(username) || !caption || !await allowed()) {
      await mark("skipped"); return "skipped";
    }
    const rows = await db("instagram_dm_settings?id=eq.true&select=tone,guidance,model", "GET");
    const settings = Array.isArray(rows) ? rows[0] : null;
    if (!validDmSettings(settings) || !hasDmInstructions(settings) || !geminiKey) {
      alerts?.add({ kind: "error", source: "opening:" + invite.media_id });
      await mark("failed"); return "failed";
    }
    const target = await contact(get, account, username);
    if (!target) { await mark("skipped"); return "skipped"; }
    const text = await generateCollabOpening(caption, geminiKey, settings.model, settings.tone, usedEmojis);
    if (!text || await latestIncoming(get, target.threadId, target.senderId, username) !== target.incomingId || !await allowed()) {
      await mark("skipped"); return "skipped";
    }
    // Claim before the irreversible call. A crash or timeout leaves an explicit unknown, never an automatic retry.
    const claim = await mark("unknown");
    if (!Array.isArray(claim) || claim.length !== 1) return "unknown";
    sending = true;
    const id = await send(target.senderId, text);
    const confirmed = await db(path + "eq.unknown", "PATCH", {
      dm_status: "sent", dm_account_id: account, dm_sender_id: target.senderId, last_reply_id: id,
    });
    if (!Array.isArray(confirmed) || confirmed.length !== 1) throw new Error("delivery_status_unconfirmed");
    alerts?.add({ kind: "sent", source: id, username, outgoing: text });
    return "sent";
  } catch (err) {
    alerts?.add({ kind: "error", source: "opening:" + invite.media_id });
    if (!sending) { await mark("failed"); return "failed"; }
    if (err instanceof Error && err.message === "message_rejected") {
      await db(path + "eq.unknown", "PATCH", { dm_status: "failed" });
      return "failed";
    }
    return "unknown";
  }
}
