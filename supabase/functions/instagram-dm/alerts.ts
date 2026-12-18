import { buildPushPayload } from "@block65/webcrypto-web-push";

const labels = {
  invite: "공동게시물 초대 도착", accepted: "공동게시물 수락 완료", sent: "DM 발송 완료",
  received: "새 텍스트 DM 도착", heart: "하트 반응 완료", error: "인스타그램 처리 확인 필요",
};
export type Alert = { kind: keyof typeof labels; source: string; username?: string; outgoing?: string };
export type AlertSink = {
  add: (event: Alert) => void;
  watchInvites: () => Promise<boolean>;
};
type Settings = {
  web_enabled: boolean; telegram_enabled: boolean; telegram_preview: boolean; kinds: string[];
};
type Secrets = { token: string; chat: string; publicKey: string; privateKey: string };
type Store = (path: string, method: string, body?: unknown, prefer?: string) => Promise<unknown>;
type Device = { id: string; endpoint: string; p256dh: string; auth_key: string };
const inbox = "https://admin.mompik.com/instagram#alerts";
const table = "instagram_alert_settings?id=eq.true";

// Device URLs come from a browser. Never send a server request to an arbitrary address.
function allowedEndpoint(endpoint: string) {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash) return false;
  return ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].includes(url.hostname) ||
    /^([a-z0-9-]+\.)+(push\.apple\.com|notify\.windows\.com)$/.test(url.hostname);
}

async function push(device: Device, payload: { title: string; body: string; id: string }, keys: Secrets, db: Store) {
  if (!allowedEndpoint(device.endpoint)) throw new Error("invalid_device");
  const request = await buildPushPayload({ data: payload, options: { ttl: 1800 } }, {
    endpoint: device.endpoint, expirationTime: null, keys: { p256dh: device.p256dh, auth: device.auth_key },
  }, { subject: "https://admin.mompik.com", publicKey: keys.publicKey, privateKey: keys.privateKey });
  const response = await fetch(device.endpoint, { ...request, redirect: "error", signal: AbortSignal.timeout(6000) });
  await response.body?.cancel();
  if ([404, 410].includes(response.status)) {
    await db("instagram_push_subscriptions?id=eq." + encodeURIComponent(device.id), "DELETE", undefined, "return=minimal");
  }
  if (!response.ok) throw new Error("push_failed");
}

function describe(events: Alert[]) {
  const counts = new Map<Alert["kind"], number>();
  for (const event of events) counts.set(event.kind, (counts.get(event.kind) ?? 0) + 1);
  return Array.from(counts, ([kind, n]) => labels[kind] + (n > 1 ? " " + n + "건" : "")).join(" · ");
}

async function telegram(events: Alert[], preview: boolean, keys: Secrets) {
  const lines = ["맘픽 인스타그램", describe(events)];
  if (preview) {
    for (const e of events) {
      if (e.kind !== "sent" || !e.outgoing) continue;
      const name = e.username && /^[a-zA-Z0-9_.]{1,30}$/.test(e.username) ? "@" + e.username : "보낸 답장";
      lines.push(name + "\n" + Array.from(e.outgoing).slice(0, 300).join(""));
    }
  }
  lines.push(inbox);
  const res = await fetch("https://api.telegram.org/bot" + keys.token + "/sendMessage", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(6000), headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: keys.chat, text: lines.join("\n\n"), protect_content: true, link_preview_options: { is_disabled: true } }),
  });
  return res.ok && (await res.json())?.ok === true ? "sent" : "failed";
}

async function fingerprint(event: Alert) {
  const input = new TextEncoder().encode(event.kind + ":" + event.source);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}

// One instance per signed request. Only the event fingerprint and delivery states reach the DB.
export function createAlerts(db: Store, keys: Secrets) {
  const events: Alert[] = [];
  const telegramReady = /^\d+:[a-zA-Z0-9_-]{30,}$/.test(keys.token) && /^[1-9]\d{0,18}$/.test(keys.chat);
  const pushReady = /^B[\w-]{86}$/.test(keys.publicKey) && /^[\w-]{43}$/.test(keys.privateKey);
  const deviceTable = "instagram_push_subscriptions";

  async function watchInvites() {
    // Use the existing signed 15-minute tick to publish capabilities, even with acceptance off.
    try {
      const rows = await db(table, "PATCH", {
        telegram_ready: telegramReady, vapid_public_key: pushReady ? keys.publicKey : null,
        checked_at: new Date().toISOString(),
      }) as Settings[];
      const s = rows[0];
      return !!s && (s.web_enabled || (s.telegram_enabled && telegramReady)) && s.kinds.includes("invite");
    } catch { return false; }
  }

  async function sendWeb(fresh: Alert[], id: string) {
    const devices = await db(deviceTable + "?select=id,endpoint,p256dh,auth_key", "GET") as Device[];
    if (!devices.length) return "inbox";
    if (!pushReady) return "failed";
    const payload = { title: "맘픽 인스타그램", body: describe(fresh), id };
    const results = await Promise.allSettled(devices.map((d) => push(d, payload, keys, db)));
    const done = results.filter((r) => r.status === "fulfilled").length;
    return done === devices.length ? "sent" : done ? "partial" : "failed";
  }

  async function deliver() {
    if (!events.length) return;
    const [s] = await db(table + "&select=web_enabled,telegram_enabled,telegram_preview,kinds", "GET") as Settings[];
    if (!s?.web_enabled && !s?.telegram_enabled) return;
    const unique = new Map<string, Alert>();
    for (const event of events) {
      if (s.kinds.includes(event.kind)) unique.set(await fingerprint(event), event);
    }
    if (!unique.size) return;
    // INSERT/ON CONFLICT is the claim. A repeated webhook or overlapping poll cannot resend it.
    const rows = Array.from(unique, ([id, e]) => ({
      id, kind: e.kind, web_status: s.web_enabled ? "pending" : "off",
      telegram_status: s.telegram_enabled ? "pending" : "off",
    }));
    const inserted = await db("instagram_alerts?on_conflict=id&select=id", "POST", rows,
      "resolution=ignore-duplicates,return=representation") as { id: string }[];
    const ids = inserted.map((row) => row.id).filter((id) => unique.has(id));
    if (!ids.length) return;
    const fresh = ids.map((id) => unique.get(id)!);
    const [web_status, telegram_status] = await Promise.all([
      s.web_enabled ? sendWeb(fresh, ids[0]).catch(() => "failed") : "off",
      !s.telegram_enabled ? "off" : telegramReady ? telegram(fresh, s.telegram_preview, keys).catch(() => "failed") : "failed",
    ]);
    await db("instagram_alerts?id=in.(" + ids.join(",") + ")", "PATCH", { web_status, telegram_status }, "return=minimal");
  }
  return {
    add: (event: Alert) => { events.push(event); },
    watchInvites,
    flush: () => deliver().catch(() => { console.error("Instagram alert processing unavailable"); }),
  };
}
