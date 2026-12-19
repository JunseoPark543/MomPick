import { instagramIncomingTexts, type InstagramIncomingText } from "../_shared/instagram-webhook-events.ts";
import { generateCollabAction, generateGeminiReply, type GeminiMessage } from "../_shared/instagram-gemini.ts";
import { formatDmInstructions, hasDmInstructions, validDmSettings } from "../_shared/instagram-dm-settings.ts";
import { dailyReplyTimes, withinReplyHours } from "../_shared/instagram-dm-schedule.ts";
import { observeInvites, processCollaborationInvites, type Db, type Invite } from "./collaboration.ts";
import { deliver, replyToCollaborator, type Delivery } from "./collaboration-dm.ts";
import { handleReplyNow, type ReplyOutcome } from "./reply-now.ts";
import type { AlertSink } from "./alerts.ts";

export type Config = {
  appSecret: string; accountId: string; metaToken: string; geminiKey: string;
  supabaseUrl: string; serviceKey: string; publishableKey?: string;
  alerts?: AlertSink;
};

type Message = { id?: string; created_time?: string; from?: { id?: string; username?: string }; message?: string };
const graph = "https://graph.facebook.com/v27.0";

function response(status: number) { return new Response(null, { status, headers: { "Cache-Control": "no-store" } }); }
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
async function validSignature(secret: string, data: Uint8Array<ArrayBuffer>, header: string | null): Promise<boolean> {
  if (!header || !/^sha256=[0-9a-f]{64}$/i.test(header)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, data));
  const hex = header.slice(7);
  let difference = 0;
  for (let i = 0; i < digest.length; i++) difference |= digest[i] ^ parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return difference === 0;
}

export async function db(config: Config, path: string, method: string, body?: unknown, prefer = "return=representation"): Promise<unknown> {
  const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    method, headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json", Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10_000),
  });
  if (!result.ok) throw new Error(`database_${result.status}`);
  // PostgREST may return 201 with an empty body for a successful minimal insert.
  return result.status === 204 || prefer.includes("return=minimal") ? null : result.json();
}
async function graphGet(config: Config, path: string, params: Record<string, string>): Promise<unknown> {
  const url = new URL(`${graph}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const result = await fetch(url, { redirect: "error", headers: { Authorization: `Bearer ${config.metaToken}` }, signal: AbortSignal.timeout(10_000) });
  if (!result.ok) throw new Error(`meta_read_${result.status}`);
  return result.json();
}
async function getMessages(config: Config, event: InstagramIncomingText): Promise<Message[]> {
  let id: unknown;
  let after: string | undefined;
  const seen = new Set<string>();
  do {
    const params: Record<string, string> = { platform: "instagram", user_id: event.senderId, fields: "id,participants", limit: "100" };
    if (after) params.after = after;
    const conversations = record(await graphGet(config, `${config.accountId}/conversations`, params));
    if (!Array.isArray(conversations?.data)) throw new Error("conversation_unavailable");
    for (const raw of conversations.data) {
      const item = record(raw);
      const participants = record(item?.participants)?.data;
      if (Array.isArray(participants) && participants.some((person) => record(person)?.id === event.senderId)
        && participants.some((person) => record(person)?.id === config.accountId)) { id = item?.id; break; }
    }
    if (id) break;
    const paging = record(conversations.paging);
    const cursor = record(paging?.cursors)?.after;
    if (paging?.next && (typeof cursor !== "string" || !cursor || seen.has(cursor))) throw new Error("conversation_pagination_failed");
    after = paging?.next && typeof cursor === "string" ? cursor : undefined;
    if (after) seen.add(after);
  } while (after);
  if (typeof id !== "string" || !id) throw new Error("conversation_unavailable");
  const conversation = record(await graphGet(config, encodeURIComponent(id), { fields: "messages.limit(20){id,from,created_time,message}" }));
  const messages = record(conversation?.messages)?.data;
  if (!Array.isArray(messages)) throw new Error("messages_unavailable");
  return messages as Message[];
}
async function batchEnabled(config: Config, kind: "collab" | "dm", cutoff: string): Promise<boolean> {
  if (!withinReplyHours(Date.now())) return false;
  const rows = await db(config, `instagram_${kind}_control?id=eq.true&select=enabled,enabled_at`, "GET");
  const control = Array.isArray(rows) ? record(rows[0]) : null;
  return control?.enabled === true && typeof control.enabled_at === "string" && Date.parse(control.enabled_at) <= Date.parse(cutoff);
}
function lastOutbound(history: Message[], index: number, account: string) {
  return history.slice(index + 1).find((m) => m.from?.id === account);
}

async function collabThread(db: Db, event: InstagramIncomingText, previous?: Message) {
  if (!previous?.id) return null;
  const query = "instagram_collab_attempts?status=eq.accepted&dm_status=eq.sent" +
    "&dm_account_id=eq." + encodeURIComponent(event.accountId) + "&dm_sender_id=eq." + encodeURIComponent(event.senderId) +
    "&last_reply_id=eq." + encodeURIComponent(previous.id);
  const matched = await db(query + "&select=id&limit=1", "GET");
  if (!Array.isArray(matched)) throw new Error("invalid_conversation_link");
  return matched.length ? query : null;
}

async function groupStatus(config: Config, event: InstagramIncomingText, cutoff: string, from: string, to: string, retryAfter?: string): Promise<boolean> {
  const query = `instagram_dm_events?sender_id=eq.${encodeURIComponent(event.senderId)}&instagram_account_id=eq.${encodeURIComponent(event.accountId)}&status=eq.${from}&created_at=lte.${encodeURIComponent(cutoff)}&received_at=lte.${encodeURIComponent(cutoff)}`;
  const rows = await db(config, query, "PATCH", { status: to, updated_at: new Date().toISOString(), retry_after: retryAfter ?? null });
  return Array.isArray(rows) && rows.length > 0;
}

async function processConversation(
  config: Config, event: InstagramIncomingText, cutoff: string, mode: "scheduled" | "manual",
): Promise<ReplyOutcome> {
  const manual = mode === "manual";
  async function stop(status: "expired" | "cancelled" | "queued"): Promise<ReplyOutcome> {
    await groupStatus(config, event, cutoff, "processing", status);
    return status === "cancelled" ? "skipped" : status;
  }
  let sending = false;
  try {
    if (!manual && !withinReplyHours(Date.now())) return await stop("queued");
    const rows = await db(config, "instagram_dm_settings?id=eq.true&select=tone,guidance,model", "GET");
    const settings = Array.isArray(rows) ? rows[0] : null;
    if (!validDmSettings(settings) || !hasDmInstructions(settings)) return await stop("queued");
    const history = await getMessages(config, event);
    const index = history.findIndex((message) => message.id === event.messageId);
    if (index < 0 || history[index].from?.id !== event.senderId || !history[index].message?.trim()) throw new Error("message_not_yet_visible");
    if (history.slice(0, index).some((message) => message.from?.id === config.accountId)) {
      return await stop("cancelled");
    }
    if (history.slice(0, index).some((message) => message.from?.id === event.senderId && message.message?.trim())) {
      return await stop("cancelled");
    }
    const store: Db = (path, method, body) => db(config, path, method, body);
    const previous = lastOutbound(history, index, config.accountId);
    const linked = await collabThread(store, event, previous);
    // A previous manual outbound ends the collaboration thread. Never fall back
    // to a general AI reply just because collaboration automation was disabled.
    const allowed = () => manual || batchEnabled(config, linked ? "collab" : "dm", cutoff);
    if (!await allowed()) return await stop("queued");
    const messages: GeminiMessage[] = history.slice(index).reverse().flatMap((message): GeminiMessage[] => {
      if (!message.message?.trim()) return [];
      if (message.from?.id === config.accountId) return [{ role: "assistant", content: message.message }];
      if (message.from?.id === event.senderId) return [{ role: "user", content: message.message }];
      return [];
    });
    if (messages.at(-1)?.role !== "user") throw new Error("invalid_conversation");
    let delivery: Delivery;
    if (linked && previous) {
      const incoming = history.slice(index, history.indexOf(previous)).reverse()
        .filter((m) => m.from?.id === event.senderId && m.message?.trim()).map((m) => m.message!);
      const action = await generateCollabAction(incoming, previous.message ?? "", config.geminiKey, settings.model, formatDmInstructions(settings));
      delivery = action.kind === "heart" ? { kind: "heart", messageId: event.messageId } : action;
    } else {
      const text = await generateGeminiReply(messages, config.geminiKey, settings.model, formatDmInstructions(settings));
      delivery = { kind: "reply", text };
    }
    const latest = await getMessages(config, event);
    const latestIndex = latest.findIndex((message) => message.id === event.messageId);
    if (latestIndex < 0 || latest[latestIndex].from?.id !== event.senderId || !latest[latestIndex].message?.trim()) throw new Error("message_not_yet_visible");
    if (latest.slice(0, latestIndex).some((message) => message.from?.id === config.accountId)) {
      return await stop("cancelled");
    }
    if (latest.slice(0, latestIndex).some((message) => message.from?.id === event.senderId && message.message?.trim())) {
      return await stop("cancelled");
    }
    if (lastOutbound(latest, latestIndex, config.accountId)?.id !== previous?.id ||
      latest[latestIndex].message !== history[index].message) {
      return await stop("cancelled");
    }
    if (Date.now() - event.timestamp >= 24 * 60 * 60 * 1000) {
      return await stop("expired");
    }
    if (!await allowed()) return await stop("queued");
    if (!await groupStatus(config, event, cutoff, "processing", "sending")) return "skipped";
    sending = true;
    const id = await deliver(`${graph}/${config.accountId}/messages`, config.metaToken, event.senderId, delivery);
    if (linked && delivery.kind === "reply") {
      const changed = await store(linked, "PATCH", { last_reply_id: id });
      if (!Array.isArray(changed) || changed.length !== 1) throw new Error("link_unconfirmed");
    }
    const state = delivery.kind === "heart" ? "reacted" : "sent";
    if (!await groupStatus(config, event, cutoff, "sending", state)) throw new Error("status_unconfirmed");
    config.alerts?.add(delivery.kind === "heart"
      ? { kind: "heart", source: event.messageId }
      : { kind: "sent", source: id, username: history[index].from?.username, outgoing: delivery.text });
    return state;
  } catch (err) {
    config.alerts?.add({ kind: "error", source: "reply:" + event.messageId });
    console.error("Instagram reply failed", sending ? "send_unconfirmed" : "processing_failed");
    try {
      const failure = err instanceof Error && err.message === "message_rejected" ? "failed" : "unknown";
      await groupStatus(config, event, cutoff, sending ? "sending" : "processing", sending ? failure : "queued", sending ? undefined : new Date(Date.now() + 5 * 60_000).toISOString());
      return sending ? failure : "queued";
    } catch { return "unknown"; }
  }
}

async function schedulerAuthorized(config: Config, job: string, supplied: string | null): Promise<boolean> {
  const match = supplied?.match(/^(\d{10}):(sha256=[a-f0-9]{64})$/);
  if (!match || Math.abs(Date.now() - Number(match[1]) * 1000) > 120_000) return false;
  const rows = await db(config, "instagram_dm_scheduler_secret?id=eq.true&select=secret", "GET");
  const secret = Array.isArray(rows) ? record(rows[0])?.secret : null;
  return typeof secret === "string" && !!secret &&
    await validSignature(secret, new TextEncoder().encode(job + ":" + match[1]), match[2]);
}

function openConversation(config: Config, store: Db, invites: Invite[], usedEmojis: Set<string>, cutoff: string | null) {
  return replyToCollaborator(
    invites, store, (path, params) => graphGet(config, path, params), config.accountId, config.geminiKey,
    (sender, text) => deliver(`${graph}/${config.accountId}/messages`, config.metaToken, sender, { kind: "reply", text }),
    usedEmojis, config.alerts, () => cutoff === null ? Promise.resolve(true) : batchEnabled(config, "collab", cutoff),
  );
}

async function scheduledTick(config: Config, request: Request): Promise<Response> {
  const job = request.headers.get("x-mompik-job");
  if (job !== "dm" && job !== "collaboration") return response(403);
  if (!await schedulerAuthorized(config, job, request.headers.get("x-mompik-scheduler-key"))) return response(403);
  const store: Db = (path, method, body) => db(config, path, method, body);
  const endpoint = `${graph}/${encodeURIComponent(config.accountId)}/collaboration_invites`;
  if (job === "collaboration") {
    await observeInvites(store, endpoint, config.metaToken, config.alerts);
    return response(200);
  }
  if (!config.geminiKey.trim()) return response(503);
  const now = new Date();
  const day = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const slots = dailyReplyTimes(day).map((scheduled_at, slot) => ({ day, slot, scheduled_at }));
  await db(config, "instagram_dm_schedule_slots?on_conflict=day,slot", "POST", slots, "resolution=ignore-duplicates,return=minimal");
  const slotRows = await db(config, `instagram_dm_schedule_slots?day=eq.${day}&scheduled_at=lte.${encodeURIComponent(now.toISOString())}&order=scheduled_at.desc&limit=1`, "GET");
  const cutoff = Array.isArray(slotRows) ? record(slotRows[0])?.scheduled_at : null;
  if (typeof cutoff !== "string") return response(200);
  const age = now.getTime() - Date.parse(cutoff);
  if (!Number.isFinite(age) || age < 0 || age >= 90 * 60_000) return response(200);
  const [collab, general] = await Promise.all([batchEnabled(config, "collab", cutoff), batchEnabled(config, "dm", cutoff)]);
  if (!collab && !general) return response(200);
  const settingsRows = await db(config, "instagram_dm_settings?id=eq.true&select=tone,guidance,model", "GET");
  const settings = Array.isArray(settingsRows) ? settingsRows[0] : null;
  if (!validDmSettings(settings) || !hasDmInstructions(settings)) return response(200);
  // Only the scheduled minute admits new invites. Later ticks drain messages
  // that were already queued at the cutoff, never replies to this slot's DM.
  if (collab && age < 60_000) {
    const usedEmojis = new Set<string>();
    await processCollaborationInvites(
      store, endpoint, config.metaToken, cutoff,
      (invites) => openConversation(config, store, invites, usedEmojis, cutoff), config.alerts,
    );
  }
  for (let i = 0; i < 3 && Date.now() - now.getTime() < 45_000; i++) {
    if (!withinReplyHours(Date.now())) break;
    const claimed = await db(config, "rpc/claim_instagram_dm_batch", "POST", { p_cutoff: cutoff });
    const item = Array.isArray(claimed) ? record(claimed[0]) : null;
    if (!item) break;
    if (typeof item.message_id !== "string" || typeof item.sender_id !== "string" || item.instagram_account_id !== config.accountId ||
      typeof item.received_at !== "string" || !Number.isFinite(Date.parse(item.received_at))) throw new Error("invalid_claim");
    await processConversation(config, { messageId: item.message_id, senderId: item.sender_id, accountId: item.instagram_account_id, timestamp: Date.parse(item.received_at), text: "" }, cutoff, "scheduled");
  }
  return response(200);
}

export async function handleInstagramWebhook(request: Request, config: Config): Promise<Response> {
  if (new URL(request.url).pathname.endsWith("/instagram-dm/reply-now")) {
    const store: Db = (path, method, body) => db(config, path, method, body);
    return handleReplyNow(request, config, {
      store, endpoint: `${graph}/${encodeURIComponent(config.accountId)}/collaboration_invites`,
      get: (path, params) => graphGet(config, path, params),
      open: (invites) => openConversation(config, store, invites, new Set(), null),
      reply: (event, cutoff) => processConversation(config, event, cutoff, "manual"),
    });
  }
  if (request.method !== "POST") return response(405);
  if (![config.supabaseUrl, config.serviceKey, config.accountId].every((value) => value?.trim())) return response(503);
  if (request.headers.has("x-mompik-scheduler-key")) {
    if (!config.metaToken.trim()) return response(503);
    try { return await scheduledTick(config, request); }
    catch { console.error("Instagram scheduler failed"); return response(503); }
  }
  if (!config.appSecret.trim()) return response(503);
  if (Number(request.headers.get("content-length")) > 1_048_576) return response(413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > 1_048_576) return response(413);
  if (!await validSignature(config.appSecret, bytes, request.headers.get("x-hub-signature-256"))) return response(403);
  let payload: unknown;
  try { payload = JSON.parse(new TextDecoder().decode(bytes)); } catch { return response(400); }
  const events = instagramIncomingTexts(payload, config.accountId);
  try {
    const now = Date.now();
    for (const event of events) {
      if (event.timestamp > now + 60_000 || now - event.timestamp >= 24 * 60 * 60 * 1000) continue;
      const inserted = await db(config, "instagram_dm_events?on_conflict=message_id", "POST", {
        message_id: event.messageId, instagram_account_id: event.accountId, sender_id: event.senderId,
        received_at: new Date(event.timestamp).toISOString(), status: "queued",
      }, config.alerts ? "resolution=ignore-duplicates,return=representation" : "resolution=ignore-duplicates,return=minimal");
      if (Array.isArray(inserted) && inserted.length) config.alerts?.add({ kind: "received", source: event.messageId });
    }
    return response(200);
  } catch {
    console.error("Instagram DM 데이터 저장 실패"); return response(503);
  }
}
