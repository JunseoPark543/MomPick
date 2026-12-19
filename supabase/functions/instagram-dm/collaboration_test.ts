import { db, handleInstagramWebhook, type Config } from "./handler.ts";
import { processCollaborationInvites } from "./collaboration.ts";
import { schedulerRequest } from "./scheduler_fixture.ts";

const config: Config = {
  appSecret: "test", accountId: "123", metaToken: "fake", geminiKey: "",
  supabaseUrl: "https://local.invalid", serviceKey: "test",
};

type Fixture = {
  key?: string;
  enabled?: boolean;
  retry?: boolean;
  claim?: string;
  pages?: string[][];
  owners?: Record<string, string>;
  failure?: "timeout" | "denied" | "missing" | "limited" | "read-limit";
};

async function simulate(f: Fixture = {}) {
  const original = globalThis.fetch;
  const decisions: string[] = [];
  const results: string[] = [];
  const problems: string[] = [];
  let result = "";
  let lists = 0;
  let dbCalls = 0;
  const pages = f.pages ?? [["101", "102"]];
  globalThis.fetch = (input, init) => {
    const url = new URL(String(input));
    const send = (value: unknown, status = 200) => Promise.resolve(Response.json(value, { status }));
    if (url.hostname === "local.invalid") {
      dbCalls++;
      if (url.pathname.endsWith("/instagram_dm_scheduler_secret")) return send([{ secret: "local" }]);
      const payload = JSON.parse(String(init?.body ?? "{}"));
      if (/caption|media_url|Bearer|username|sensitive/.test(String(init?.body))) problems.push("content stored");
      if (url.pathname.endsWith("/instagram_collab_control") && init?.method === "PATCH") {
        if (payload.last_tick_at || payload.last_slot_at) return send([{ enabled: f.enabled ?? true, retry_after: f.retry ? "2099-01-01" : null }]);
        result = payload.last_result;
        return send([{}]);
      }
      if (url.pathname.endsWith("/rpc/claim_instagram_collab")) return send(f.claim ?? "claimed");
      if (url.pathname.endsWith("/instagram_dm_control")) return send([{ enabled: false }]);
      if (url.pathname.endsWith("/instagram_collab_attempts") && init?.method === "PATCH") {
        results.push(payload.status);
        return send([{}]);
      }
    } else if (url.origin === "https://graph.facebook.com" && url.pathname === "/v27.0/123/collaboration_invites") {
      if (init?.redirect !== "error" || url.searchParams.has("access_token")) problems.push("unsafe request");
      if (init?.method === "GET") {
        const page = lists++;
        if (f.failure === "read-limit") return send({ error: { code: 4 } }, 403);
        if (page && url.searchParams.get("after") !== String(page)) problems.push("cursor");
        return send({ data: pages[page].map((media_id) => ({ media_id, caption: "sensitive", media_owner_username: f.owners?.[media_id] })),
          paging: pages[page + 1] && { next: "https://other.invalid", cursors: { after: String(page + 1) } } });
      }
      if (init?.method === "POST" && url.searchParams.get("accept") === "true") {
        decisions.push(url.searchParams.get("media_id")!);
        if (f.failure === "limited") return send({ error: { code: 4 } }, 403);
        if (f.failure === "denied") return send({ error: { code: 190 } }, 401);
        if (f.failure === "timeout") return Promise.reject(new Error("timeout"));
        if (f.failure === "missing") return send({});
        return send({ success: true });
      }
    }
    problems.push(url.pathname);
    return send({}, 500);
  };
  try {
    const response = await handleInstagramWebhook(await schedulerRequest("collaboration", f.key ?? "local"), config);
    if (decisions.length || lists) throw new Error("heartbeat ran automatic actions");
    if (response.ok) {
      await processCollaborationInvites(
        (path, method, body) => db(config, path, method, body),
        "https://graph.facebook.com/v27.0/123/collaboration_invites", config.metaToken,
        new Date().toISOString(), () => Promise.resolve(),
      );
    }
    if (problems.length) throw new Error(problems.join(", "));
    return { status: response.status, dbCalls, decisions, results, lists, result };
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("an expired schedule or a signature for a different task cannot accept invites", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(Response.json([{ secret: "local" }]))) as typeof fetch;
  try {
    const wrongTask = await schedulerRequest("dm", "local");
    wrongTask.headers.set("x-mompik-job", "collaboration");
    const expired = await schedulerRequest("collaboration", "local", Date.now() - 121_000);
    for (const req of [wrongTask, expired]) {
      if ((await handleInstagramWebhook(req, config)).status !== 403) throw new Error("bad signature accepted");
    }
  } finally { globalThis.fetch = original; }
});

Deno.test("only the scheduler can poll, and OFF or a cooldown makes no Meta requests", async () => {
  const bad = await simulate({ key: "invalid" });
  if (bad.status !== 403 || bad.dbCalls !== 1 || bad.lists) throw new Error("invalid scheduler");
  for (const input of [{ enabled: false }, { retry: true }]) {
    const actual = await simulate(input);
    if (actual.status !== 200 || actual.lists || actual.decisions.length) throw new Error("unexpected poll");
  }
});

Deno.test("multiple pages, duplicate IDs and untrusted links never post twice or forward a token", async () => {
  const actual = await simulate({ pages: [["101"], ["101", "102"]] });
  if (actual.decisions.join() !== "101,102" || actual.results.join() !== "accepted,accepted" || actual.result !== "ok") throw new Error("decisions");
});

Deno.test("the five-decision cap leaves both posts by the same author for the next poll", async () => {
  const owners = { "5": "someone", "6": "Someone" };
  const first = await simulate({ owners, pages: [["1", "2", "3", "4", "5"], ["6"]] });
  if (first.result !== "more" || first.decisions.join() !== "1,2,3,4") throw new Error("pair split across polls");
  const next = await simulate({ owners, pages: [["5", "6"]] });
  if (next.result !== "ok" || next.decisions.join() !== "5,6") throw new Error("deferred invitations not accepted");
});

Deno.test("switch turned off, another worker's claim and rolling daily limit all prevent public actions", async () => {
  for (const claim of ["closed", "duplicate", "limited"]) {
    const actual = await simulate({ claim });
    if (actual.decisions.length || (claim === "limited" && actual.result !== "limited")) throw new Error(claim);
  }
});

Deno.test("rate limiting and permission errors stop the batch", async () => {
  for (const failure of ["read-limit", "limited", "denied"] as const) {
    const actual = await simulate({ failure });
    if (actual.result !== (failure === "denied" ? "permission" : "limited") || actual.decisions.length !== (failure === "read-limit" ? 0 : 1)) throw new Error(failure);
  }
});

Deno.test("timeout or missing success requires manual review", async () => {
  for (const failure of ["timeout", "missing"] as const) {
    const actual = await simulate({ failure });
    if (actual.decisions.length !== 1 || actual.result !== "unknown" || actual.results.join() !== "unknown") throw new Error(failure);
  }
});

Deno.test("polling is bounded and rejects malformed identifiers", async () => {
  const many = await simulate({ pages: [["1"], ["2"], ["3"], ["4"]] });
  if (many.lists !== 3 || many.result !== "more") throw new Error("bounded pages");
  const invalid = await simulate({ pages: [["a&accept=false"]] });
  if (invalid.decisions.length || invalid.result !== "failed") throw new Error("invalid media");
});
