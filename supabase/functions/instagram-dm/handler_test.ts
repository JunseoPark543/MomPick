import { handleInstagramWebhook, type Config } from "./handler.ts";
import { schedulerRequest } from "./scheduler_fixture.ts";

const RealDate = Date;
let fixedNow = RealDate.parse("2026-12-06T12:00:00+09:00");
globalThis.Date = new Proxy(RealDate, {
  construct(target, args) { return Reflect.construct(target, args.length ? args : [fixedNow]); },
  get(target, property) { return property === "now" ? () => fixedNow : Reflect.get(target, property); },
});

const config: Config = { appSecret: "app-secret", accountId: "account", metaToken: "meta-token", geminiKey: "gemini-key", supabaseUrl: "https://example.test", serviceKey: "service-key" };

async function signed(payload: string): Promise<Request> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(config.appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  const signature = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return new Request("https://example.test", { method: "POST", headers: { "x-hub-signature-256": `sha256=${signature}` }, body: payload });
}
function json(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } }); }

Deno.test("webhook queues a message without sending even when replies are off", async () => {
  const original = globalThis.fetch;
  const calls: { url: string; body: string }[] = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: String(init?.body ?? "") });
    return Promise.resolve(new Response(null, { status: 201 }));
  }) as typeof fetch;
  try {
    const body = JSON.stringify({ object: "instagram", entry: [{ id: "account", messaging: [{ sender: { id: "sender" }, recipient: { id: "account" }, timestamp: Date.now(), message: { mid: "mid", text: "hello" } }] }] });
    const result = await handleInstagramWebhook(await signed(body), config);
    if (result.status !== 200 || calls.length !== 1 || !calls[0].url.includes("instagram_dm_events") || calls[0].body.includes("hello") || !calls[0].body.includes("queued")) throw new Error("not queued correctly");
  } finally { globalThis.fetch = original; }
});

Deno.test("scheduler sends one reply for a claimed conversation and marks it sent", async () => {
  const original = globalThis.fetch;
  const cutoff = new Date(Date.now() - 60_000).toISOString();
  const received = new Date(Date.now() - 600_000).toISOString();
  const transitions: string[] = [];
  let claims = 0; let sends = 0;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input); const method = init?.method ?? "GET";
    if (url.includes("instagram_dm_scheduler_secret")) return Promise.resolve(json([{ secret: "scheduler-secret" }]));
    if (url.includes("instagram_dm_schedule_slots") && method === "POST") return Promise.resolve(new Response(null, { status: 204 }));
    if (url.includes("instagram_dm_schedule_slots")) return Promise.resolve(json([{ scheduled_at: cutoff }]));
    if (url.includes("instagram_collab_control")) return Promise.resolve(json([{ enabled: false, enabled_at: null }]));
    if (url.includes("instagram_dm_control")) return Promise.resolve(json([{ enabled: true, enabled_at: new Date(Date.now() - 3600_000).toISOString() }]));
    if (url.includes("instagram_dm_settings")) return Promise.resolve(json([{ tone: "warm", guidance: "helpful", model: "gemini-3.5-flash-lite" }]));
    if (url.includes("rpc/claim_instagram_dm_batch")) return Promise.resolve(json(claims++ === 0 ? [{ message_id: "mid", sender_id: "sender", instagram_account_id: "account", received_at: received }] : []));
    if (url.includes("instagram_dm_events") && method === "PATCH") { transitions.push(JSON.parse(String(init?.body)).status); return Promise.resolve(json([{ message_id: "mid" }])); }
    if (url.includes("/account/conversations")) return Promise.resolve(json({ data: [{ id: "conversation", participants: { data: [{ id: "sender" }, { id: "account" }] } }] }));
    if (url.includes("/conversation")) return Promise.resolve(json({ messages: { data: [{ id: "mid", from: { id: "sender" }, message: "hi" }] } }));
    if (url.includes("generativelanguage.googleapis.com")) return Promise.resolve(json({ candidates: [{ content: { parts: [{ text: "hello" }] } }] }));
    if (url.includes("/account/messages") && method === "POST") { sends++; return Promise.resolve(json({ message_id: "reply" })); }
    throw new Error(`unexpected request ${url}`);
  }) as typeof fetch;
  try {
    const result = await handleInstagramWebhook(await schedulerRequest("dm", "scheduler-secret"), config);
    if (result.status !== 200 || sends !== 1 || transitions.join(",") !== "sending,sent") throw new Error(`unexpected result ${result.status}: ${sends} ${transitions}`);
  } finally { globalThis.fetch = original; }
});

Deno.test("a scheduler request with the wrong key cannot run", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = ((input: RequestInfo | URL) => {
    calls++;
    if (String(input).includes("instagram_dm_scheduler_secret")) return Promise.resolve(json([{ secret: "scheduler-secret" }]));
    throw new Error("unexpected request");
  }) as typeof fetch;
  try {
    const result = await handleInstagramWebhook(await schedulerRequest("dm", "incorrect-value"), config);
    if (result.status !== 403 || calls !== 1) throw new Error("unauthorized scheduler ran");
  } finally { globalThis.fetch = original; }
});

Deno.test("turning replies on after a batch waits until the next batch", async () => {
  const original = globalThis.fetch;
  let claimed = false;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input); const method = init?.method ?? "GET";
    if (url.includes("instagram_dm_scheduler_secret")) return Promise.resolve(json([{ secret: "scheduler-secret" }]));
    if (url.includes("instagram_dm_schedule_slots") && method === "POST") return Promise.resolve(new Response(null, { status: 204 }));
    if (url.includes("instagram_dm_schedule_slots")) return Promise.resolve(json([{ scheduled_at: new Date(Date.now() - 60_000).toISOString() }]));
    if (url.includes("instagram_collab_control")) return Promise.resolve(json([{ enabled: false, enabled_at: null }]));
    if (url.includes("instagram_dm_control")) return Promise.resolve(json([{ enabled: true, enabled_at: new Date().toISOString() }]));
    if (url.includes("instagram_dm_settings")) return Promise.resolve(json([{ tone: "warm", guidance: "helpful", model: "gemini-3.5-flash-lite" }]));
    if (url.includes("rpc/claim_instagram_dm_batch")) { claimed = true; return Promise.resolve(json([])); }
    throw new Error(`unexpected request ${url}`);
  }) as typeof fetch;
  try {
    const result = await handleInstagramWebhook(await schedulerRequest("dm", "scheduler-secret"), config);
    if (result.status !== 200 || claimed) throw new Error("old batch processed after switching on");
  } finally { globalThis.fetch = original; }
});

Deno.test("a manually answered conversation is cancelled before Gemini or sending", async () => {
  const original = globalThis.fetch;
  const cutoff = new Date(Date.now() - 60_000).toISOString();
  let claims = 0; let cancelled = false;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input); const method = init?.method ?? "GET";
    if (url.includes("instagram_dm_scheduler_secret")) return Promise.resolve(json([{ secret: "scheduler-secret" }]));
    if (url.includes("instagram_dm_schedule_slots") && method === "POST") return Promise.resolve(new Response(null, { status: 204 }));
    if (url.includes("instagram_dm_schedule_slots")) return Promise.resolve(json([{ scheduled_at: cutoff }]));
    if (url.includes("instagram_collab_control")) return Promise.resolve(json([{ enabled: false, enabled_at: null }]));
    if (url.includes("instagram_dm_control")) return Promise.resolve(json([{ enabled: true, enabled_at: new Date(Date.now() - 3600_000).toISOString() }]));
    if (url.includes("instagram_dm_settings")) return Promise.resolve(json([{ tone: "warm", guidance: "helpful", model: "gemini-3.5-flash-lite" }]));
    if (url.includes("rpc/claim_instagram_dm_batch")) return Promise.resolve(json(claims++ ? [] : [{ message_id: "mid", sender_id: "sender", instagram_account_id: "account", received_at: new Date(Date.now() - 600_000).toISOString() }]));
    if (url.includes("instagram_dm_events") && method === "PATCH") { cancelled = JSON.parse(String(init?.body)).status === "cancelled"; return Promise.resolve(json([{ message_id: "mid" }])); }
    if (url.includes("/account/conversations")) return Promise.resolve(json({ data: [{ id: "conversation", participants: { data: [{ id: "sender" }, { id: "account" }] } }] }));
    if (url.includes("/conversation")) return Promise.resolve(json({ messages: { data: [{ id: "manual", from: { id: "account" }, message: "answered" }, { id: "mid", from: { id: "sender" }, message: "hi" }] } }));
    throw new Error(`unexpected request ${url}`);
  }) as typeof fetch;
  try {
    const result = await handleInstagramWebhook(await schedulerRequest("dm", "scheduler-secret"), config);
    if (result.status !== 200 || !cancelled) throw new Error("manual reply not cancelled");
  } finally { globalThis.fetch = original; }
});

Deno.test("an in-flight reply is returned to the queue at midnight", async () => {
  const original = globalThis.fetch;
  const initial = fixedNow;
  fixedNow = RealDate.parse("2026-12-06T23:59:59+09:00");
  const cutoff = new Date(fixedNow - 30_000).toISOString();
  let claims = 0; let queued = false; let sends = 0;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input); const method = init?.method ?? "GET";
    if (url.includes("instagram_dm_scheduler_secret")) return Promise.resolve(json([{ secret: "scheduler-secret" }]));
    if (url.includes("instagram_dm_schedule_slots") && method === "POST") return Promise.resolve(new Response(null, { status: 204 }));
    if (url.includes("instagram_dm_schedule_slots")) return Promise.resolve(json([{ scheduled_at: cutoff }]));
    if (url.includes("instagram_collab_control")) return Promise.resolve(json([{ enabled: false, enabled_at: null }]));
    if (url.includes("instagram_dm_control")) return Promise.resolve(json([{ enabled: true, enabled_at: new Date(fixedNow - 3600_000).toISOString() }]));
    if (url.includes("instagram_dm_settings")) return Promise.resolve(json([{ tone: "warm", guidance: "helpful", model: "gemini-3.5-flash-lite" }]));
    if (url.includes("rpc/claim_instagram_dm_batch")) return Promise.resolve(json(claims++ ? [] : [{ message_id: "mid", sender_id: "sender", instagram_account_id: "account", received_at: new Date(fixedNow - 600_000).toISOString() }]));
    if (url.includes("instagram_dm_events") && method === "PATCH") { queued = JSON.parse(String(init?.body)).status === "queued"; return Promise.resolve(json([{ message_id: "mid" }])); }
    if (url.includes("/account/conversations")) return Promise.resolve(json({ data: [{ id: "conversation", participants: { data: [{ id: "sender" }, { id: "account" }] } }] }));
    if (url.includes("/conversation")) return Promise.resolve(json({ messages: { data: [{ id: "mid", from: { id: "sender" }, message: "hi" }] } }));
    if (url.includes("generativelanguage.googleapis.com")) { fixedNow += 2000; return Promise.resolve(json({ candidates: [{ content: { parts: [{ text: "hello" }] } }] })); }
    if (url.includes("/account/messages") && method === "POST") { sends++; return Promise.resolve(json({ message_id: "reply" })); }
    throw new Error(`unexpected request ${url}`);
  }) as typeof fetch;
  try {
    const result = await handleInstagramWebhook(await schedulerRequest("dm", "scheduler-secret"), config);
    if (result.status !== 200 || !queued || sends) throw new Error("reply sent during quiet hours");
  } finally { globalThis.fetch = original; fixedNow = initial; }
});
