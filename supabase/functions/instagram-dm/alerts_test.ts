import { createAlerts, type Alert } from "./alerts.ts";
import { processCollaborationInvites } from "./collaboration.ts";

const keys = { token: "12345:" + "x".repeat(35), chat: "1234", publicKey: "", privateKey: "" };
const sent: Alert = { kind: "sent", source: "message-id", username: "private_user", outgoing: "보낸 내용" };

function store(devices: unknown[] = []) {
  const prefs = { telegram_enabled: true, telegram_preview: false, web_enabled: true, kinds: ["invite", "sent", "received"] };
  const seen = new Set<string>();
  const writes: { path: string; body: unknown }[] = [];
  const db = (path: string, method: string, body?: unknown, prefer?: string): Promise<unknown> => {
    if (method !== "GET") writes.push({ path, body });
    if (path.startsWith("instagram_alert_settings")) return Promise.resolve([prefs]);
    if (path.startsWith("instagram_push_subscriptions")) return Promise.resolve(devices);
    if (method === "POST" && Array.isArray(body) && prefer?.includes("ignore-duplicates")) {
      return Promise.resolve(body.filter((row) => !seen.has(row.id) && seen.add(row.id)));
    }
    if (method === "PATCH") return Promise.resolve(null);
    throw new Error("unexpected database request");
  };
  return { prefs, seen, writes, db };
}

Deno.test("Telegram batches only selected events, deduplicates polls, and keeps content out of storage", async () => {
  const original = globalThis.fetch;
  const messages: string[] = [];
  const s = store();
  globalThis.fetch = (url, init) => {
    if (String(url) !== "https://api.telegram.org/bot" + keys.token + "/sendMessage" || init?.redirect !== "error") throw Error("endpoint");
    const payload = JSON.parse(String(init.body));
    if (payload.chat_id !== keys.chat || !payload.protect_content || payload.parse_mode) throw Error("unsafe payload");
    messages.push(payload.text);
    return Promise.resolve(Response.json({ ok: true }));
  };
  try {
    for (let i = 0; i < 2; i++) {
      const alerts = createAlerts(s.db, keys);
      if (!await alerts.watchInvites()) throw Error("expected read-only polling");
      alerts.add(sent);
      alerts.add(sent);
      alerts.add({ kind: "received", source: "incoming" });
      alerts.add({ kind: "heart", source: "skipped" });
      await alerts.flush();
    }
    if (s.seen.size !== 2 || messages.length !== 1 || !messages[0].includes("발송 완료") || !messages[0].includes("텍스트 DM") ||
        /보낸 내용|private_user|하트/.test(messages[0])) throw Error("duplicate or private message");
    s.prefs.telegram_preview = true;
    const alerts = createAlerts(s.db, keys);
    alerts.add({ ...sent, source: "different" });
    await alerts.flush();
    if (!messages[1].includes("@private_user") || !messages[1].includes("보낸 내용")) throw Error("missing approved preview");
    if (/보낸 내용|private_user|message-id|incoming|different|12345:/.test(JSON.stringify(s.writes))) throw Error("stored content");
  } finally { globalThis.fetch = original; }
});

Deno.test("turning alerts off prevents dispatch and a Telegram failure cannot retry Instagram or hide the web record", async () => {
  const s = store();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = () => { calls++; return Promise.reject(Error("offline")); };
  try {
    const off = createAlerts(s.db, keys);
    s.prefs.web_enabled = s.prefs.telegram_enabled = false;
    if (await off.watchInvites()) throw Error("unexpected polling");
    off.add(sent);
    await off.flush();
    if (s.seen.size || calls) throw Error("silent mode");
    s.prefs.web_enabled = s.prefs.telegram_enabled = true;
    const on = createAlerts(s.db, keys);
    on.add(sent);
    await on.flush();
    const state = s.writes.at(-1)?.body as Record<string, string>;
    if (Number(calls) !== 1 || state.web_status !== "inbox" || state.telegram_status !== "failed") throw Error("wrong failure state");
  } finally { globalThis.fetch = original; }
});

async function keypair(curve: "ECDSA" | "ECDH") {
  const pair = await crypto.subtle.generateKey({ name: curve, namedCurve: "P-256" }, true,
    curve === "ECDSA" ? ["sign","verify"] : ["deriveBits"]) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const publicKey = btoa(String.fromCharCode(...raw)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return { publicKey, privateKey: (await crypto.subtle.exportKey("jwk", pair.privateKey)).d! };
}

Deno.test("encrypted web push uses allowed origins, handles gone devices and exposes no message", async () => {
  const original = globalThis.fetch;
  const server = await keypair("ECDSA"), browser = await keypair("ECDH");
  const devices = [
    "https://fcm.googleapis.com/fcm/send/current", "https://web.push.apple.com/expired",
    "https://example.org/forbidden", "https://fcm.googleapis.com@other.invalid/test",
  ].map((endpoint, i) => ({ id: String(i), endpoint, p256dh: browser.publicKey, auth_key: "A".repeat(22) }));
  const s = store(devices);
  s.prefs.telegram_enabled = false;
  const seen: string[] = [];
  globalThis.fetch = (url, init) => {
    seen.push(String(url));
    const headers = new Headers(init?.headers);
    if (init?.redirect !== "error" || !headers.get("authorization")?.startsWith("vapid ") ||
      headers.get("content-encoding") !== "aes128gcm" || !(init.body instanceof Uint8Array) ||
      new TextDecoder().decode(init.body).includes(sent.outgoing!)) throw Error("invalid encryption");
    return Promise.resolve(new Response(null, { status: String(url).endsWith("expired") ? 410 : 201 }));
  };
  try {
    const alerts = createAlerts(s.db, { ...keys, ...server });
    alerts.add(sent);
    await alerts.flush();
    if (seen.length !== 2 || seen.some((u) => u.includes("invalid") || u.includes("forbidden")) ||
        !s.writes.some((w) => w.path === "instagram_push_subscriptions?id=eq.1") ||
        (s.writes.at(-1)?.body as Record<string,string>).web_status !== "partial") throw Error("device handling failed");
  } finally { globalThis.fetch = original; }
});

Deno.test("invite notifications alone only read Meta, with zero accept or DM attempts", async () => {
  const original = globalThis.fetch;
  const events: Alert[] = [], calls: string[] = [];
  globalThis.fetch = (_url, init) => {
    calls.push(init?.method ?? "GET");
    return Promise.resolve(Response.json({ data: [{ media_id: "42", caption: "private" }] }));
  };
  try {
    await processCollaborationInvites((path, method) => {
      if (!path.startsWith("instagram_collab_control?") || method !== "PATCH") throw Error("unexpected claim");
      return Promise.resolve([{ enabled: false, followup_enabled: true }]);
    }, "https://example.invalid/invites", "fake", () => { throw Error("unexpected DM"); },
      { watchInvites: () => Promise.resolve(true), add: (e) => events.push(e) });
    if (calls.join() !== "GET" || JSON.stringify(events) !== JSON.stringify([{ kind: "invite", source: "42" }])) throw Error("unexpected write");
  } finally { globalThis.fetch = original; }
});
