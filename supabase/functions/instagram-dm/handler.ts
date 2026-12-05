import { instagramIncomingTexts, type InstagramIncomingText } from "../_shared/instagram-webhook-events.ts";
import { generateGeminiReply, type GeminiMessage } from "../_shared/instagram-gemini.ts";
import { formatDmInstructions, hasDmInstructions, validDmSettings } from "../_shared/instagram-dm-settings.ts";
import { dailyReplyTimes, withinReplyHours } from "../_shared/instagram-dm-schedule.ts";

export type Config = {
  appSecret: string; accountId: string; metaToken: string; geminiKey: string;
  supabaseUrl: string; serviceKey: string;
};

type Message = { id?: string; created_time?: string; from?: { id?: string }; message?: string };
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

async function db(config: Config, path: string, method: string, body?: unknown, prefer = "return=representation"): Promise<unknown> {
  const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    method, headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json", Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10_000),
  });
  if (!result.ok) throw new Error(`database_${result.status}`);
  return result.status === 204 ? null : result.json();
}
async function graphGet(config: Config, path: string, params: Record<string, string>): Promise<unknown> {
  const url = new URL(`${graph}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const result = await fetch(url, { headers: { Authorization: `Bearer ${config.metaToken}` }, signal: AbortSignal.timeout(10_000) });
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
async function autoReplyEnabled(config: Config): Promise<boolean> {
  const rows = await db(config, "instagram_dm_control?id=eq.true&select=enabled", "GET");
  return Array.isArray(rows) && record(rows[0])?.enabled === true;
}
async function batchStillEnabled(config: Config, cutoff: string): Promise<boolean> {
  const rows = await db(config, "instagram_dm_control?id=eq.true&select=enabled,enabled_at", "GET");
  const control = Array.isArray(rows) ? record(rows[0]) : null;
  return control?.enabled === true && typeof control.enabled_at === "string" && Date.parse(control.enabled_at) <= Date.parse(cutoff);
}
function clipped(text: string): string {
  const encoder = new TextEncoder(); let result = ""; let size = 0;
  for (const character of text) { const bytes = encoder.encode(character).length; if (size + bytes > 1000) break; result += character; size += bytes; }
  return result.trim();
}

async function groupStatus(config: Config, event: InstagramIncomingText, cutoff: string, from: string, to: string, retryAfter?: string): Promise<boolean> {
  const query = `instagram_dm_events?sender_id=eq.${encodeURIComponent(event.senderId)}&instagram_account_id=eq.${encodeURIComponent(event.accountId)}&status=eq.${from}&created_at=lte.${encodeURIComponent(cutoff)}&received_at=lte.${encodeURIComponent(cutoff)}`;
  const rows = await db(config, query, "PATCH", { status: to, updated_at: new Date().toISOString(), retry_after: retryAfter ?? null });
  return Array.isArray(rows) && rows.length > 0;
}

async function processScheduled(config: Config, event: InstagramIncomingText, cutoff: string): Promise<void> {
  let sending = false;
  try {
    if (!withinReplyHours(Date.now()) || !await batchStillEnabled(config, cutoff)) { await groupStatus(config, event, cutoff, "processing", "queued"); return; }
    const rows = await db(config, "instagram_dm_settings?id=eq.true&select=tone,guidance,model", "GET");
    const settings = Array.isArray(rows) ? rows[0] : null;
    if (!validDmSettings(settings) || !hasDmInstructions(settings)) { await groupStatus(config, event, cutoff, "processing", "queued"); return; }
    const history = await getMessages(config, event);
    const index = history.findIndex((message) => message.id === event.messageId);
    if (index < 0) throw new Error("message_not_yet_visible");
    if (history.slice(0, index).some((message) => message.from?.id === config.accountId)) {
      await groupStatus(config, event, cutoff, "processing", "cancelled"); return;
    }
    if (history.slice(0, index).some((message) => message.from?.id === event.senderId && message.message?.trim())) {
      await groupStatus(config, event, cutoff, "processing", "cancelled"); return;
    }
    const messages: GeminiMessage[] = history.slice(index).reverse().flatMap((message): GeminiMessage[] => {
      if (!message.message?.trim()) return [];
      if (message.from?.id === config.accountId) return [{ role: "assistant", content: message.message }];
      if (message.from?.id === event.senderId) return [{ role: "user", content: message.message }];
      return [];
    });
    if (messages.at(-1)?.role !== "user") throw new Error("invalid_conversation");
    const reply = clipped(await generateGeminiReply(messages, config.geminiKey, settings.model, formatDmInstructions(settings)));
    if (!reply) throw new Error("empty_reply");
    const latest = await getMessages(config, event);
    const latestIndex = latest.findIndex((message) => message.id === event.messageId);
    if (latestIndex < 0) throw new Error("message_not_yet_visible");
    if (latest.slice(0, latestIndex).some((message) => message.from?.id === config.accountId)) {
      await groupStatus(config, event, cutoff, "processing", "cancelled"); return;
    }
    if (latest.slice(0, latestIndex).some((message) => message.from?.id === event.senderId && message.message?.trim())) {
      await groupStatus(config, event, cutoff, "processing", "cancelled"); return;
    }
    if (Date.now() - event.timestamp >= 24 * 60 * 60 * 1000) {
      await groupStatus(config, event, cutoff, "processing", "expired"); return;
    }
    if (!withinReplyHours(Date.now()) || !await batchStillEnabled(config, cutoff)) { await groupStatus(config, event, cutoff, "processing", "queued"); return; }
    if (!await groupStatus(config, event, cutoff, "processing", "sending")) return;
    sending = true;
    const result = await fetch(`${graph}/${config.accountId}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${config.metaToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: event.senderId }, message: { text: reply } }), signal: AbortSignal.timeout(20_000),
    });
    if (!result.ok || !record(await result.json())?.message_id) throw new Error("send_unconfirmed");
    if (!await groupStatus(config, event, cutoff, "sending", "sent")) throw new Error("status_unconfirmed");
  } catch {
    console.error("Instagram scheduled reply failed", sending ? "send_unconfirmed" : "processing_failed");
    try {
      await groupStatus(config, event, cutoff, sending ? "sending" : "processing", sending ? "unknown" : "queued", sending ? undefined : new Date(Date.now() + 5 * 60_000).toISOString());
    } catch { /* preserve for review */ }
  }
}

async function schedulerAuthorized(config: Config, supplied: string | null): Promise<boolean> {
  if (!supplied) return false;
  const rows = await db(config, "instagram_dm_scheduler_secret?id=eq.true&select=secret", "GET");
  const expected = Array.isArray(rows) ? record(rows[0])?.secret : null;
  if (typeof expected !== "string" || supplied.length !== expected.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  return difference === 0;
}

async function scheduledTick(config: Config, request: Request): Promise<Response> {
  if (!await schedulerAuthorized(config, request.headers.get("x-mompik-scheduler-key"))) return response(403);
  const now = new Date();
  const day = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const slots = dailyReplyTimes(day).map((scheduled_at, slot) => ({ day, slot, scheduled_at }));
  await db(config, "instagram_dm_schedule_slots?on_conflict=day,slot", "POST", slots, "resolution=ignore-duplicates,return=minimal");
  const controlRows = await db(config, "instagram_dm_control?id=eq.true&select=enabled,enabled_at", "GET");
  const control = Array.isArray(controlRows) ? record(controlRows[0]) : null;
  if (control?.enabled !== true || typeof control.enabled_at !== "string") return response(200);
  const settingsRows = await db(config, "instagram_dm_settings?id=eq.true&select=tone,guidance,model", "GET");
  const settings = Array.isArray(settingsRows) ? settingsRows[0] : null;
  if (!validDmSettings(settings) || !hasDmInstructions(settings)) return response(200);
  const slotRows = await db(config, `instagram_dm_schedule_slots?day=eq.${day}&scheduled_at=lte.${encodeURIComponent(now.toISOString())}&order=scheduled_at.desc&limit=1`, "GET");
  const cutoff = Array.isArray(slotRows) ? record(slotRows[0])?.scheduled_at : null;
  if (typeof cutoff !== "string" || Date.parse(cutoff) < Date.parse(control.enabled_at) || now.getTime() - Date.parse(cutoff) >= 90 * 60 * 1000) return response(200);
  for (let i = 0; i < 3; i++) {
    if (!await autoReplyEnabled(config)) break;
    const claimed = await db(config, "rpc/claim_instagram_dm_batch", "POST", { p_cutoff: cutoff });
    const item = Array.isArray(claimed) ? record(claimed[0]) : null;
    if (!item) break;
    if (typeof item.message_id !== "string" || typeof item.sender_id !== "string" || typeof item.instagram_account_id !== "string" || typeof item.received_at !== "string") throw new Error("invalid_claim");
    await processScheduled(config, { messageId: item.message_id, senderId: item.sender_id, accountId: item.instagram_account_id, timestamp: Date.parse(item.received_at), text: "" }, cutoff);
  }
  return response(200);
}

export async function handleInstagramWebhook(request: Request, config: Config): Promise<Response> {
  if (request.method !== "POST") return response(405);
  if (!Object.values(config).every((value) => typeof value === "string" && value.trim())) return response(503);
  if (request.headers.has("x-mompik-scheduler-key")) {
    try { return await scheduledTick(config, request); }
    catch { console.error("Instagram scheduler failed"); return response(503); }
  }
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
      await db(config, "instagram_dm_events?on_conflict=message_id", "POST", {
        message_id: event.messageId, instagram_account_id: event.accountId, sender_id: event.senderId,
        received_at: new Date(event.timestamp).toISOString(), status: "queued",
      }, "resolution=ignore-duplicates,return=minimal");
    }
    return response(200);
  } catch {
    console.error("Instagram DM 데이터 저장 실패"); return response(503);
  }
}
