import type { Config } from "./handler.ts";
import type { InstagramIncomingText } from "../_shared/instagram-webhook-events.ts";
import type { ManualRequest, NowResult, PendingItem, PendingList, ReplyOutcome } from "../_shared/instagram-reply-now.ts";
import { hasDmInstructions, validDmSettings } from "../_shared/instagram-dm-settings.ts";
import { acceptClaimedInvite, pendingInvites, type Db, type Invite } from "./collaboration.ts";

export type { ReplyOutcome };

type Services = {
  store: Db;
  endpoint: string;
  get: (path: string, params: Record<string, string>) => Promise<unknown>;
  open: (invites: Invite[]) => Promise<ReplyOutcome>;
  reply: (event: InstagramIncomingText, cutoff: string) => Promise<ReplyOutcome>;
};

const origin = "https://admin.mompik.com";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

async function adminStatus(request: Request, config: Config) {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer [\w.-]+$/i.test(authorization)) return 401;
  if (!config.publishableKey || !config.supabaseUrl) return 503;
  // Validate the session and membership using the caller's token, never the service key.
  const userHeaders = { apikey: config.publishableKey, authorization, "Content-Type": "application/json" };
  const user = await fetch(config.supabaseUrl + "/auth/v1/user", {
    headers: userHeaders, redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!user.ok) return user.status >= 500 ? 503 : 401;
  const identity = await user.json();
  if (!identity?.id || identity.is_anonymous) return 401;
  const role = await fetch(config.supabaseUrl + "/rest/v1/rpc/is_admin", {
    method: "POST", headers: userHeaders, body: "{}", redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!role.ok) return 503;
  return await role.json() === true ? 200 : 403;
}

function validRequest(value: ManualRequest | null): value is ManualRequest {
  if (!value || !["messages", "invites"].includes(value.inbox)) return false;
  if (value.action === "list") return Object.keys(value).length === 2;
  if (value.action !== "run" || Object.keys(value).length !== 3) return false;
  if (value.inbox === "messages") return typeof value.messageId === "string" && value.messageId.length > 0 && value.messageId.length <= 1024;
  const targets = value.targets;
  return Array.isArray(targets) && targets.length > 0 && targets.length <= 50 &&
    targets.every((t) => typeof t?.id === "string" && /^\d{1,32}$/.test(t.id) && typeof t.check === "string" &&
      /^[a-f0-9]{64}$/.test(t.check) && Object.keys(t).length === 2) &&
    new Set(targets.map((t) => t.id)).size === targets.length;
}

const owner = (invite: Invite) => invite.media_owner_username?.trim().toLowerCase() ?? "";
async function fingerprint(invite: Invite) {
  const input = JSON.stringify([invite.media_id, owner(invite), invite.caption ?? ""]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

async function conversations(config: Config, services: Services): Promise<PendingList> {
  const since = encodeURIComponent(new Date(Date.now() - 86400000).toISOString());
  const rows = await services.store("instagram_dm_events?instagram_account_id=eq." + encodeURIComponent(config.accountId) +
    "&status=eq.queued&received_at=gt." + since + "&order=received_at.desc,created_at.desc,message_id.desc" +
    "&select=message_id,sender_id,received_at,retry_after&limit=1000", "GET");
  if (!Array.isArray(rows)) throw new Error("queue_unavailable");
  const senders = new Map<string, PendingItem>();
  for (const item of rows) {
    if (senders.has(item.sender_id)) continue;
    const date = new Date(item.received_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
    senders.set(item.sender_id, { id: item.message_id, username: "", description: date + " 수신 · 계정 번호 " + item.sender_id });
  }
  if (senders.size) {
    // Names are best-effort labels only. The DB claim determines the actual recipient.
    const threads = await services.get(config.accountId + "/conversations", {
      platform: "instagram", fields: "participants", limit: "100",
    }).catch(() => null) as { data?: { participants?: { data?: { id: string; username?: string }[] } }[] } | null;
    for (const thread of threads?.data ?? []) {
      const people = thread.participants?.data;
      if (people?.length !== 2 || !people.some((p) => p.id === config.accountId)) continue;
      for (const p of people) {
        const item = senders.get(p.id);
        if (item && p.username) item.username = p.username;
      }
    }
  }
  return { items: [...senders.values()], more: rows.length === 1000 };
}

async function runInvites(
  config: Config, services: Services, targets: { id: string; check: string }[], current: Invite[],
): Promise<NowResult> {
  // Re-read the pending list before committing. Never accept new arrivals, a
  // changed caption, or a client-supplied recipient. One request per author.
  const group: Invite[] = [];
  for (const target of targets) {
    const invite = current.find((i) => i.media_id === target.id);
    if (!invite || !/^[a-z0-9._]{1,30}$/.test(owner(invite)) || await fingerprint(invite) !== target.check ||
      (group.length && owner(invite) !== owner(group[0]))) return { outcome: "changed", accepted: 0 };
    group.push(invite);
  }
  const ids = group.map((i) => i.media_id);
  const claim = await services.store("rpc/claim_instagram_collab_now", "POST", { p_media_ids: ids });
  if (claim !== "claimed") return { outcome: claim === "limited" ? "limited" : "changed", accepted: 0 };
  let accepted = 0;
  const start = Date.now();
  for (const invite of group) {
    const stop = Date.now() - start > 70000;
    const outcome = stop ? "limited" :
      await acceptClaimedInvite(services.store, services.endpoint, config.metaToken, invite.media_id);
    if (outcome !== "ok") {
      // Unattempted invitations may be retried. Never retry uncertain acceptance.
      const remaining = ids.slice(accepted + (stop ? 0 : 1));
      if (remaining.length) await services.store("instagram_collab_attempts?status=eq.sending&media_id=in.(" +
        remaining.join(",") + ")", "PATCH", { status: "limited" });
      if (accepted) await services.store("instagram_collab_attempts?status=eq.accepted&dm_status=is.null&media_id=in.(" +
        ids.slice(0, accepted).join(",") + ")", "PATCH", { dm_status: "skipped" });
      if (outcome === "limited" || outcome === "permission") await backoff(services.store);
      config.alerts?.add({ kind: "error", source: "accept:" + invite.media_id });
      return { accepted, outcome };
    }
    accepted++;
    config.alerts?.add({ kind: "accepted", source: invite.media_id });
  }
  return { accepted, outcome: await services.open(group).catch(() => "unknown" as const) };
}

async function backoff(store: Db) {
  await store("instagram_collab_control?id=eq.true", "PATCH", { retry_after: new Date(Date.now() + 3600000).toISOString() });
}

async function runMessage(config: Config, services: Services, id: string): Promise<NowResult> {
  const claimed = await services.store("rpc/claim_instagram_dm_now", "POST", { p_account_id: config.accountId, p_message_id: id });
  const item = Array.isArray(claimed) ? claimed[0] : null;
  if (!item || item.message_id !== id || item.instagram_account_id !== config.accountId || !item.sender_id ||
    !Number.isFinite(Date.parse(item.cutoff)) || !Number.isFinite(Date.parse(item.received_at))) return { outcome: "changed", accepted: 0 };
  const outcome = await services.reply({
    messageId: id, senderId: item.sender_id, accountId: config.accountId, timestamp: Date.parse(item.received_at), text: "",
  }, item.cutoff);
  return { outcome, accepted: 0 };
}

export async function handleReplyNow(request: Request, config: Config, services: Services): Promise<Response> {
  if (request.headers.has("origin") && request.headers.get("origin") !== origin) return json({}, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({}, 405);
  if (Number(request.headers.get("content-length")) > 16384) return json({}, 413);
  try {
    const status = await adminStatus(request, config);
    if (status !== 200) return json({}, status);
    if (!config.serviceKey || !config.accountId || !config.metaToken) return json({}, 503);
    const body = await request.json().catch(() => null);
    if (!validRequest(body)) return json({}, 400);
    if (body.action === "run") {
      const rows = await services.store("instagram_dm_settings?id=eq.true&select=tone,guidance,model", "GET");
      const settings = Array.isArray(rows) ? rows[0] : null;
      if (!config.geminiKey || !validDmSettings(settings) || !hasDmInstructions(settings)) return json({ outcome: "settings", accepted: 0 });
    }
    if (body.inbox === "messages") {
      return json(body.action === "list" ? await conversations(config, services) : await runMessage(config, services, body.messageId));
    }
    const control = await services.store("instagram_collab_control?id=eq.true&select=retry_after", "GET");
    if (!Array.isArray(control) || !control[0]) return json({}, 503);
    if (Date.parse(control[0].retry_after) > Date.now()) return json({ outcome: "limited", accepted: 0 });
    const pending = await pendingInvites(services.endpoint, config.metaToken);
    if (pending.result !== "ok") {
      if (pending.result === "limited" || pending.result === "permission") await backoff(services.store);
      return json({ outcome: pending.result, accepted: 0 });
    }
    if (body.action === "run") return json(await runInvites(config, services, body.targets, pending.invites));
    const items = await Promise.all(pending.invites.map(async (invite) => ({
      id: invite.media_id, username: owner(invite), check: await fingerprint(invite),
      description: invite.caption?.trim() || "본문 없음 · 첫 DM은 건너뛰어요.",
    })));
    return json({ items, more: pending.more });
  } catch {
    return json({}, 503);
  }
}
