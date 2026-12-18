import { handleInstagramWebhook, type Config } from "./handler.ts";
import type { PendingItem } from "../_shared/instagram-reply-now.ts";

const config: Config = {
  appSecret: "meta", accountId: "101", metaToken: "meta-test", geminiKey: "ai-test",
  supabaseUrl: "https://db.invalid", serviceKey: "server", publishableKey: "public",
};
const origin = "https://admin.mompik.com";
const inviteList = { action: "list", inbox: "invites" };
const dmRun = { action: "run", inbox: "messages", messageId: "in" };
const run = (items: PendingItem[]) => ({
  action: "run", inbox: "invites", targets: items.map(({ id, check }) => ({ id, check })),
});

function check(test: unknown, label: string) {
  if (!test) throw new Error(label);
}

async function fixture(test: (f: ReturnType<typeof setup>) => Promise<void>) {
  const original = globalThis.fetch;
  const f = setup();
  globalThis.fetch = f.fetch as typeof fetch;
  try {
    await test(f);
    check(!f.violations.length, f.violations.join(","));
  } finally { globalThis.fetch = original; }
}

function setup() {
  const incoming = { id: "202", username: "test_mom" };
  const business = { id: config.accountId };
  const now = new Date().toISOString(), received = new Date(Date.now() - 60000).toISOString();
  const state = {
    admin: true, claimed: false, linked: false, answered: false, lost: false, rejected: false,
    expired: false, noSettings: false, noClaim: false, newMessage: false, notified: [] as string[],
    accepts: [] as string[], sends: [] as string[], prompts: [] as string[], updates: [] as string[],
    reads: 0, dbCalls: 0, metaCalls: 0,
    invites: [
      { media_id: "11", media_owner_username: "test_mom", caption: "함께한 공원 산책" },
      { media_id: "12", media_owner_username: "TEST_MOM", caption: "오래된 게시물" },
      { media_id: "13", media_owner_username: "other", caption: "다른 게시물" },
    ],
  };
  const violations: string[] = [];
  async function request(body: unknown, auth = "Bearer user", site = origin) {
    const result = await handleInstagramWebhook(new Request("https://db.invalid/functions/v1/instagram-dm/reply-now", {
      method: "POST", headers: { authorization: auth, origin: site, "content-type": "application/json" }, body: JSON.stringify(body),
    }), {
      ...config, alerts: { add: (event) => state.notified.push(event.kind), watchInvites: () => Promise.resolve(false) },
    });
    const json = await result.json();
    return { status: result.status, ...json };
  }
  function fetch(input: RequestInfo | URL, init?: RequestInit) {
    const url = new URL(String(input)), path = url.pathname;
    const method = init?.method ?? "GET";
    const body = JSON.parse(String(init?.body ?? "{}"));
    const json = (value: unknown, status = 200) => Promise.resolve(Response.json(value, { status }));
    if (url.hostname === "db.invalid") {
      const auth = new Headers(init?.headers);
      if (path === "/auth/v1/user" || path.endsWith("/rpc/is_admin")) {
        if (auth.get("authorization") !== "Bearer user" || auth.get("apikey") !== "public") violations.push("wrong auth context");
        return json(path.endsWith("user") ? { id: "u" } : state.admin);
      }
      if (auth.get("apikey") !== "server" || JSON.stringify(body).includes("공원")) violations.push("unsafe storage");
      state.dbCalls++;
      if (path.endsWith("/instagram_dm_settings")) return json(state.noSettings ? [] :
        [{ tone: "따뜻하게", guidance: "문의 응대", model: "gemini-3.5-flash-lite" }]);
      if (path.endsWith("/instagram_collab_control") && method === "GET") return json([{ enabled: false, followup_enabled: false }]);
      if (path.endsWith("/rpc/claim_instagram_collab_now")) {
        if (state.claimed) return json("duplicate");
        state.claimed = true;
        return json("claimed");
      }
      if (path.endsWith("/instagram_collab_attempts")) return json(method === "PATCH" || state.linked ? [{}] : []);
      if (path.endsWith("/rpc/claim_instagram_dm_now")) {
        if (body.p_message_id !== "in" || body.p_account_id !== business.id) violations.push("unexpected claim");
        return json(state.noClaim ? [] : [{ message_id: "in", instagram_account_id: business.id, sender_id: incoming.id, received_at: received, cutoff: now }]);
      }
      if (path.endsWith("/instagram_dm_events")) {
        if (method === "GET") return json(["in","older"].map((message_id) => ({ sender_id: incoming.id, message_id, received_at: received })));
        state.updates.push(body.status);
        return json([{}]);
      }
    }
    if (url.hostname === "graph.facebook.com") {
      state.metaCalls++;
      if (path.endsWith("/collaboration_invites")) {
        if (method === "GET") return json({ data: state.invites });
        if (!state.claimed) violations.push("unclaimed acceptance");
        state.accepts.push(url.searchParams.get("media_id") ?? "");
        return json({ success: !(state.rejected && state.accepts.length === 2) });
      }
      if (path.endsWith("/101")) {
        const id = url.searchParams.get("fields")?.includes("(11)") ? "11" : "12";
        return json({ collaborative_media_search: { id, timestamp: id === "11" ? now : received } });
      }
      if (path.endsWith("/101/conversations")) return json({ data: [{ id: "chat", participants: { data: [incoming, business] } }] });
      if (path.endsWith("/chat")) {
        state.reads++;
        const data = [{ id: "in", from: incoming, message: "감사합니다!", created_time: state.expired ? "2020-01-01" : received }];
        if (state.linked) data.push({ ...data[0], from: { ...incoming, ...business }, id: "out" });
        if (state.answered || (state.reads > 1 && state.newMessage)) data.unshift({ ...data[0], from: { ...incoming, ...business }, id: "new" });
        return json({ messages: { data } });
      }
      if (path.endsWith("/101/messages")) {
        if (body.recipient.id !== incoming.id) violations.push("wrong recipient");
        state.sends.push(body.sender_action ?? "reply");
        if (state.lost) return Promise.reject(new Error("timeout"));
        return json({ message_id: "sent", recipient_id: incoming.id });
      }
    }
    if (url.hostname === "generativelanguage.googleapis.com") {
      state.prompts.push(JSON.stringify(body.contents));
      return json({ candidates: [{ content: { parts: [{ text: "공원 산책이 정말 즐거웠겠어요 🌷" }] } }] });
    }
    violations.push(method + " " + path);
    return json({}, 500);
  }
  return { state, fetch, request, violations };
}

Deno.test("manual actions deny guests, cross-origin requests and non-admins before any privileged work", () =>
  fixture(async ({ request, state }) => {
    check((await request(inviteList, "")).status === 401, "guest");
    check((await request(dmRun, "Bearer user", "https://other.invalid")).status === 403, "origin");
    state.admin = false;
    check((await request(dmRun)).status === 403, "role");
    state.admin = true;
    check((await request({ ...dmRun, recipient: "other" })).status === 400, "override");
    check((await request(run([]))).status === 400, "empty selection");
    check(!state.metaCalls && !state.dbCalls, "privileged call");
  }));

Deno.test("manual selection uses fresh invitations, groups only the selected posts and sends once with all switches off", () =>
  fixture(async ({ request, state }) => {
    const list = await request(inviteList);
    check(list.items.length === 3 && !state.claimed && !state.sends.length, "read-only");
    const command = run(list.items.slice(0, 2));
    state.invites.push({ ...state.invites[0], media_id: "14" });
    const result = await request(command);
    check(result.accepted === 2 && result.outcome === "sent" && state.accepts.join() === "11,12", "scope");
    check(state.prompts.length === 1 && state.prompts[0].includes("공원") && !state.prompts[0].includes("오래된"), "newest only");
    check((await request(command)).outcome === "changed" && state.sends.join() === "reply", "duplicate");
    check(state.notified.join() === "accepted,accepted,sent", "alerts");
  }));

Deno.test("changed captions, mixed authors, deleted invitations and missing settings stop before acceptance", () =>
  fixture(async ({ request, state }) => {
    const { items } = await request(inviteList);
    check((await request(run(items))).outcome === "changed", "mixed authors");
    state.invites[0].caption = "edited";
    check((await request(run([items[0]]))).outcome === "changed", "edited");
    state.invites.shift();
    check((await request(run([items[0]]))).outcome === "changed", "deleted");
    state.noSettings = true;
    check((await request(run([items[1]]))).outcome === "settings" && !state.claimed, "settings");
  }));

Deno.test("a partial acceptance or expired DM window never sends an opening", async () => {
  for (const partial of [true, false]) await fixture(async ({ request, state }) => {
    state.rejected = partial;
    state.expired = !partial;
    const result = await request(run((await request(inviteList)).items.slice(0, 2)));
    check(result.accepted === (partial ? 1 : 2) && result.outcome === (partial ? "unknown" : "skipped") && !state.sends.length, "unsafe opening");
  });
});

Deno.test("one manual conversation is grouped, with a reaction for a linked acknowledgement", () =>
  fixture(async ({ request, state }) => {
    state.linked = true;
    const { items } = await request({ action: "list", inbox: "messages" });
    check(items.length === 1 && items[0].id === "in" && items[0].username === "test_mom", "list");
    const result = await request(dmRun);
    check(result.outcome === "reacted" && state.sends.join() === "react" && !state.prompts.length, "manual reaction");
    check(state.updates.join() === "sending,reacted", "state");
  }));

Deno.test("manual DM skips stale or answered conversations, including changes while generating", async () => {
  for (const option of ["noClaim", "answered", "newMessage"] as const) await fixture(async ({ request, state }) => {
    state[option] = true;
    const result = await request(dmRun);
    check(result.outcome === (option === "noClaim" ? "changed" : "skipped") && !state.sends.length, "stale message");
  });
});

Deno.test("manual text reply uses the normal delivery guard, with no fallback on lost acknowledgement", async () => {
  for (const lost of [true, false]) await fixture(async ({ request, state }) => {
    state.lost = lost;
    const result = await request(dmRun);
    const expected = lost ? "unknown" : "sent";
    check(result.outcome === expected && state.sends.join() === "reply" && state.updates.join() === "sending," + expected, "reply");
  });
});
