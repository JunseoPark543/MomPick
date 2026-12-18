import type { AlertSink } from "./alerts.ts";

export type Db = (path: string, method: string, body?: unknown) => Promise<unknown>;
export type Invite = { media_id: string; caption?: string; media_owner_username?: string };
type Result = "ok" | "more" | "limited" | "permission" | "failed" | "unknown";
const MAX_DECISIONS = 5;
type GraphReply = {
  data?: Invite[];
  paging?: { next?: string; cursors?: { after?: string } };
  success?: boolean;
  error?: { code?: number };
};

async function graph(token: string, url: URL, method: "GET" | "POST") {
  const uncertain = method === "POST" ? "unknown" : "failed";
  try {
    const res = await fetch(url, {
      method, redirect: "error", headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(10_000),
    });
    const body: GraphReply | null = await res.json().catch(() => null);
    const code = body?.error?.code ?? 0;
    if (res.status === 429 || [4, 17, 32, 613, 80002, 80004].includes(code)) return { result: "limited" } as const;
    if ([10, 190, 200].includes(code) || res.status === 401 || res.status === 403) return { result: "permission" } as const;
    if (!res.ok || !body || body.error) {
      return { result: res.status >= 400 && res.status < 500 ? "failed" : uncertain } as const;
    }
    return { result: "ok", body } as const;
  } catch {
    return { result: uncertain } as const;
  }
}

export async function pendingInvites(endpoint: string, token: string) {
  const invites: Invite[] = [];
  let after: string | undefined;
  const seen = new Set<string>();
  // Take a snapshot before accepting anything. Accepting changes the pending list,
  // and two invitations from one author may be on different pages.
  for (let page = 0; page < 3; page++) {
    const list = new URL(endpoint);
    if (after) list.searchParams.set("after", after);
    const response = await graph(token, list, "GET");
    if (response.result !== "ok") return { result: response.result };
    const { data, paging } = response.body;
    if (!Array.isArray(data)) return { result: "failed" as const };
    for (const invite of data) {
      const id = invite?.media_id;
      if (typeof id !== "string" || !/^[0-9]{1,32}$/.test(id)) return { result: "failed" as const };
      if (seen.has(id)) continue;
      seen.add(id);
      invites.push(invite);
    }
    if (!paging?.next) { after = undefined; break; }
    // Use only the cursor. Never follow a URL containing a token or another hostname.
    const cursor = paging.cursors?.after;
    if (typeof cursor !== "string" || !cursor || cursor === after) return { result: "failed" as const };
    after = cursor;
  }
  return { result: "ok" as const, invites, more: !!after };
}

export async function acceptClaimedInvite(db: Db, endpoint: string, token: string, id: string) {
  const url = new URL(endpoint);
  url.searchParams.set("media_id", id);
  url.searchParams.set("accept", "true");
  const reply = await graph(token, url, "POST");
  const result = reply.result === "ok" && reply.body.success !== true ? "unknown" : reply.result;
  const status = result === "ok" ? "accepted" : result === "permission" ? "failed" : result;
  const changed = await db("instagram_collab_attempts?media_id=eq." + id + "&status=eq.sending", "PATCH", { status });
  if (!Array.isArray(changed) || changed.length !== 1) throw new Error("collab_status_unconfirmed");
  return result;
}

// Meta allows 300 list calls and 50 decisions per rolling 24 hours per account.
// One poll per 15 min, up to 3 pages, and a database claim per decision.
export async function processCollaborationInvites(
  db: Db, endpoint: string, token: string, afterAccept?: (invites: Invite[]) => Promise<unknown>,
  alerts?: AlertSink,
): Promise<void> {
  const now = new Date();
  const cutoff = encodeURIComponent(new Date(now.getTime() - 14 * 60_000).toISOString());
  const rows = await db(
    "instagram_collab_control?id=eq.true&or=(last_tick_at.is.null,last_tick_at.lte." + cutoff + ")",
    "PATCH", { last_tick_at: now.toISOString() },
  );
  const control = Array.isArray(rows) ? rows[0] : null;
  if (!control) return;
  const observe = await alerts?.watchInvites();
  if ((control.enabled !== true && !observe) || Date.parse(control.retry_after) > now.getTime()) return;

  let accepted = 0;
  let decisions = 0;
  async function poll(): Promise<Result> {
    const pending = await pendingInvites(endpoint, token);
    if (pending.result !== "ok") return pending.result;
    const groups = new Map<string, Invite[]>();
    for (const invite of pending.invites) {
      const id = invite.media_id;
      if (observe) alerts?.add({ kind: "invite", source: id });
      if (control.enabled !== true) continue;
      const owner = control.followup_enabled === true && invite.media_owner_username?.trim().toLowerCase();
      const key = owner ? "@" + owner : id;
      const group = groups.get(key) ?? [];
      group.push(invite);
      groups.set(key, group);
    }
    if (control.enabled !== true) return "ok";
    for (const group of groups.values()) {
      // Leave the pair together for the next poll when only one decision remains.
      if (decisions > 0 && decisions + group.length > MAX_DECISIONS) return "more";
      const confirmed: Invite[] = [];
      for (const invite of group) {
        const id = invite.media_id;
        if (decisions >= MAX_DECISIONS || Date.now() - now.getTime() > 70_000) return "more";
        const claim = await db("rpc/claim_instagram_collab", "POST", { p_media_id: id });
        if (claim === "duplicate") continue;
        if (claim === "closed") return "ok";
        if (claim === "limited") return "limited";
        if (claim !== "claimed") throw new Error("collab_claim_failed");

        decisions++;
        const result = await acceptClaimedInvite(db, endpoint, token, id);
        if (result !== "ok") return result;
        accepted++;
        alerts?.add({ kind: "accepted", source: id });
        confirmed.push(invite);
      }
      // A DM failure must never change an accepted post back into a pending operation.
      if (confirmed.length && control.followup_enabled === true && afterAccept) {
        try { await afterAccept(confirmed); }
        catch { console.error("Instagram collaboration DM status unavailable"); }
      }
    }
    return pending.more ? "more" : "ok";
  }

  const result = await poll().catch(() => "unknown" as const);
  if (result !== "ok" && result !== "more") alerts?.add({ kind: "error", source: "poll:" + now.toISOString() });
  const delay = result === "limited" || result === "permission" ? 60 * 60_000 : 0;
  await db("instagram_collab_control?id=eq.true", "PATCH", {
    last_checked_at: new Date().toISOString(), last_result: result, last_accepted: accepted,
    retry_after: delay ? new Date(Date.now() + delay).toISOString() : null,
  });
}
