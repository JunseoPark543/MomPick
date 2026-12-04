import { instagramIncomingTexts, type InstagramIncomingText } from "../_shared/instagram-webhook-events.ts";
import { generateGeminiReply, type GeminiMessage } from "../_shared/instagram-gemini.ts";
import { formatDmInstructions, hasDmInstructions, validDmSettings } from "../_shared/instagram-dm-settings.ts";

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

async function db(config: Config, path: string, method: string, body?: unknown): Promise<unknown> {
  const result = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
    method, headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, "Content-Type": "application/json", Prefer: "return=representation" },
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
async function setStatus(config: Config, messageId: string, from: string, to: string): Promise<boolean> {
  const rows = await db(config, `instagram_dm_events?message_id=eq.${encodeURIComponent(messageId)}&status=eq.${from}`, "PATCH", { status: to, updated_at: new Date().toISOString() });
  return Array.isArray(rows) && rows.length === 1;
}
async function autoReplyEnabled(config: Config): Promise<boolean> {
  const rows = await db(config, "instagram_dm_control?id=eq.true&select=enabled", "GET");
  return Array.isArray(rows) && record(rows[0])?.enabled === true;
}
function clipped(text: string): string {
  const encoder = new TextEncoder(); let result = ""; let size = 0;
  for (const character of text) { const bytes = encoder.encode(character).length; if (size + bytes > 1000) break; result += character; size += bytes; }
  return result.trim();
}

async function processEvent(config: Config, event: InstagramIncomingText): Promise<boolean> {
  if (event.timestamp > Date.now() + 60_000 || Date.now() - event.timestamp >= 24 * 60 * 60 * 1000) return true;
  if (!await autoReplyEnabled(config)) return true;
  const rows = await db(config, "instagram_dm_settings?id=eq.true&select=tone,guidance,model", "GET");
  const settings = Array.isArray(rows) ? rows[0] : null;
  // An unset configuration must not silently send a default response to customers.
  if (!validDmSettings(settings) || !hasDmInstructions(settings)) return true;
  const claimed = await db(config, "rpc/claim_instagram_dm_event", "POST", {
    p_message_id: event.messageId, p_account_id: event.accountId, p_sender_id: event.senderId, p_received_at: new Date(event.timestamp).toISOString(),
  });
  if (claimed !== true) {
    const rows = await db(config, `instagram_dm_events?message_id=eq.${encodeURIComponent(event.messageId)}&select=status`, "GET");
    const status = Array.isArray(rows) ? record(rows[0])?.status : null;
    return status === "sent" || status === "sending" || status === "unknown" || status === "cancelled";
  }
  let sending = false;
  try {
    const history = await getMessages(config, event);
    const index = history.findIndex((message) => message.id === event.messageId);
    if (index < 0) throw new Error("message_not_yet_visible");
    if (history.slice(0, index).some((message) => message.from?.id === config.accountId)) {
      await setStatus(config, event.messageId, "processing", "sent"); return true;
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
    const lastIndex = latest.findIndex((message) => message.id === event.messageId);
    if (lastIndex < 0 || latest.slice(0, lastIndex).some((message) => message.from?.id === event.senderId && message.message?.trim())) throw new Error("conversation_changed");
    if (latest.slice(0, lastIndex).some((message) => message.from?.id === config.accountId)) {
      await setStatus(config, event.messageId, "processing", "sent"); return true;
    }
    if (!await autoReplyEnabled(config)) {
      await setStatus(config, event.messageId, "processing", "cancelled"); return true;
    }
    if (!await setStatus(config, event.messageId, "processing", "sending")) return false;
    sending = true;
    const result = await fetch(`${graph}/${config.accountId}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${config.metaToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: event.senderId }, message: { text: reply } }), signal: AbortSignal.timeout(20_000),
    });
    if (!result.ok || !record(await result.json())?.message_id) throw new Error("send_unconfirmed");
    if (!await setStatus(config, event.messageId, "sending", "sent")) throw new Error("status_unconfirmed");
    return true;
  } catch {
    console.error("Instagram DM 처리 실패", sending ? "전송 결과 확인 필요" : "전송 전 처리 실패");
    try { await setStatus(config, event.messageId, sending ? "sending" : "processing", sending ? "unknown" : "failed"); } catch { /* keep the existing state for review */ }
    return sending;
  }
}

export async function handleInstagramWebhook(request: Request, config: Config): Promise<Response> {
  if (request.method !== "POST") return response(405);
  if (!Object.values(config).every((value) => typeof value === "string" && value.trim())) return response(503);
  if (Number(request.headers.get("content-length")) > 1_048_576) return response(413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > 1_048_576) return response(413);
  if (!await validSignature(config.appSecret, bytes, request.headers.get("x-hub-signature-256"))) return response(403);
  let payload: unknown;
  try { payload = JSON.parse(new TextDecoder().decode(bytes)); } catch { return response(400); }
  const events = instagramIncomingTexts(payload, config.accountId);
  try {
    let retry = false;
    for (const event of events.sort((a, b) => b.timestamp - a.timestamp)) {
      if (!await processEvent(config, event)) retry = true;
    }
    return response(retry ? 503 : 200);
  } catch {
    console.error("Instagram DM 데이터 저장 실패"); return response(503);
  }
}
