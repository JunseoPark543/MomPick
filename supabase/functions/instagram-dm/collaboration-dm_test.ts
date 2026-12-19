import { handleInstagramWebhook, type Config } from "./handler.ts";
import { schedulerRequest } from "./scheduler_fixture.ts";
import { generateCollabAction, generateCollabOpening } from "../_shared/instagram-gemini.ts";
import type { Alert } from "./alerts.ts";

const RealDate = Date;
const initialTime = RealDate.parse("2026-12-18T11:10:00+09:00");
let now = initialTime;
const time = (ms: number) => new RealDate(now - ms).toISOString();
globalThis.Date = new Proxy(RealDate, {
  construct(target, args) { return Reflect.construct(target, args.length ? args : [now]); },
  get(target, key) { return key === "now" ? () => now : Reflect.get(target, key); },
});

const config: Config = {
  accountId: "101", appSecret: "fake", metaToken: "fake", geminiKey: "fake",
  supabaseUrl: "https://db.invalid", serviceKey: "test",
};
const caption = "오늘 처음으로 함께 공원에 다녀왔어요!";
const opening = "함께한 첫 공원 나들이라니 참 소중하네요 ㅎㅎ 🥰";
const settings = { tone: "warm", guidance: "answer questions", model: "gemini-3.5-flash-lite" };
const user = { id: "202", username: "test_user" };
const business = { id: "101" };
type Message = { id: string; from: { id: string }; created_time: string; message?: string };
const incoming = (id: string, message?: string): Message => ({ id, from: user, created_time: time(120000), message });
const outbound = (id: string): Message => ({ id, from: business, created_time: time(180000), message: opening });

type Options = {
  captionText?: string;
  openingText?: string;
  pair?: "newestFirst" | "newestLast" | "missing" | "tied" | "error" | "wrongId" | "secondRejected";
  noCaption?: boolean; disabled?: boolean; repliesOff?: boolean; mismatched?: boolean;
  expired?: boolean; failedAccept?: boolean; manual?: boolean; failedDm?: boolean;
  after?: Message[]; previous?: string; stop?: boolean; question?: boolean; timeout?: boolean;
  malformed?: boolean; stopDuringOpening?: boolean; uncertainOpening?: boolean;
  age?: number; justEnabled?: boolean; offAfterOpening?: boolean;
};

async function scenario(f: Options = {}) {
  const old = globalThis.fetch;
  let accepted = false, claimed = false, stage = "", attempts = 0, openingStatus = "", previous = "", decisions = 0;
  let lastSlot = "", nextSlot = false, polls = 0;
  const errors: string[] = [], sent: Record<string, unknown>[] = [], prompts: string[] = [];
  let openingInstructions = "";
  const acceptedIds = new Set<string>(), skipped: string[] = [];
  const notices: Alert[] = [];
  let sentFor = "", timeReads = 0;
  const enabled = !f.disabled;
  const json = (v: unknown, code = 200) => Promise.resolve(Response.json(v, { status: code }));
  globalThis.fetch = (input, init) => {
    const url = new URL(String(input));
    const path = url.pathname;
    const method = init?.method ?? "GET";
    const body = JSON.parse(String(init?.body || "{}"));
    if (url.hostname === "db.invalid") {
      if (String(init?.body).includes(caption) || String(init?.body).includes("test_user")) errors.push("stored post");
      if (path.endsWith("/instagram_dm_scheduler_secret")) return json([{ secret: "local" }]);
      if (path.endsWith("/instagram_collab_control")) {
        const on = enabled && !(f.stopDuringOpening && prompts.length) && !(f.stop && stage === "processing") && !(nextSlot && f.offAfterOpening);
        if (body.last_slot_at) {
          if (!on || lastSlot === body.last_slot_at) return json([]);
          if (!url.searchParams.get("or")?.includes("last_slot_at.lt.")) errors.push("missing slot guard");
          lastSlot = body.last_slot_at;
        }
        return json([{ enabled: on, enabled_at: f.justEnabled ? time(0) : time(7200000) }]);
      }
      if (path.endsWith("/rpc/claim_instagram_collab")) return json(acceptedIds.has(body.p_media_id) ? "duplicate" : "claimed");
      if (path.endsWith("/instagram_collab_attempts")) {
        if (method === "GET") {
          if (url.searchParams.get("dm_sender_id") !== "eq.202" || url.searchParams.get("dm_account_id") !== "eq.101") errors.push("unbound");
          return json(url.searchParams.get("last_reply_id") === "eq." + previous ? [{ id: "attempt" }] : []);
        }
        const filter = url.searchParams.get("media_id") ?? "";
        if (body.status === "accepted") { accepted = true; acceptedIds.add(filter.slice(3)); }
        if (body.dm_status === "skipped") skipped.push(filter);
        if (body.dm_status === "sent") sentFor = filter;
        if (body.dm_status) openingStatus = body.dm_status;
        if (body.last_reply_id) previous = body.last_reply_id;
        return json([{}]);
      }
      if (path.endsWith("/instagram_dm_settings")) return json([settings]);
      if (path.endsWith("/instagram_dm_control")) return json([{ enabled: !f.repliesOff, enabled_at: time(7200000) }]);
      if (path.endsWith("/instagram_dm_schedule_slots")) return json([{ scheduled_at: time(f.age ?? 5000) }]);
      if (path.endsWith("/rpc/claim_instagram_dm_batch")) {
        if (!nextSlot || claimed) return json([]);
        claimed = true; stage = "processing";
        return json([{ message_id: "follow", sender_id: "202", instagram_account_id: "101", received_at: time(120000) }]);
      }
      if (path.endsWith("/instagram_dm_events")) { stage = body.status; return json([{}]); }
    }
    if (url.hostname === "graph.facebook.com") {
      if (path.endsWith("/collaboration_invites")) {
        if (method === "GET") polls++;
        if (nextSlot && method === "GET") return json({ data: [] });
        if (method === "GET" && f.pair) {
          const newer = { media_id: "987", media_owner_username: "test_user", caption: f.noCaption ? " " : caption };
          const older = { media_id: "999", media_owner_username: "TEST_USER", caption: "이전 게시물" };
          const [first, second] = f.pair === "newestFirst" ? [newer, older] : [older, newer];
          return url.searchParams.has("after") ? json({ data: [second] })
            : json({ data: [first], paging: { next: "unused", cursors: { after: "2" } } });
        }
        if (method === "GET") return json({ data: [{ media_id: "987", media_owner_username: "test_user",
          caption: f.noCaption ? " " : (f.captionText ?? caption), media_url: "https://video.invalid" }] });
        decisions++;
        return json({ success: !f.failedAccept && !(f.pair === "secondRejected" && decisions === 2) });
      }
      if (path.endsWith("/101") && method === "GET" && f.pair) {
        timeReads++;
        const id = url.searchParams.get("fields")?.match(/^collaborative_media_search\.media_id\((987|999)\)\{id,timestamp\}$/)?.[1];
        if (!id || acceptedIds.size !== 2) errors.push("unexpected time lookup");
        if (f.pair === "error") return json({ error: { code: 10 } }, 403);
        return json({ collaborative_media_search: {
          id: f.pair === "wrongId" ? "100" : id,
          timestamp: f.pair === "missing" && id === "987" ? undefined : time(id === "987" || f.pair === "tied" ? 120000 : 900000),
        } });
      }
      if (path.endsWith("/101/conversations")) {
        const person = f.mismatched ? { ...user, username: "test_user2" } : user;
        return json({ data: [{ id: "chat", participants: { data: [person, business] } }] });
      }
      if (path.endsWith("/chat")) {
        attempts++;
        if (stage) {
          const messages = [...(f.after ?? []), outbound(f.previous ?? "initial-dm")];
          if (f.manual && attempts === 4) messages.unshift(outbound("operator"));
          return json({ messages: { data: messages } });
        }
        const first = incoming("invitation");
        if (f.expired) first.created_time = time(86400001);
        return json({ messages: { data: [f.manual && !f.after && attempts > 1 ? outbound("operator") : first] } });
      }
      if (path.endsWith("/101/messages") && method === "POST") {
        if (!accepted || body.recipient?.id !== "202" || init?.redirect !== "error") errors.push("unsafe delivery");
        sent.push(body);
        if (f.failedDm) return json({ error: { code: 10 } }, 403);
        if (f.uncertainOpening) return Promise.reject(new Error("timeout"));
        if (body.sender_action === "react") {
          if (f.timeout) return Promise.reject(new Error("timeout"));
          return json({ success: true });
        }
        return json({ recipient_id: "202", message_id: stage ? "answer" : "initial-dm" });
      }
    }
    if (url.hostname === "generativelanguage.googleapis.com") {
      if (!accepted) errors.push("premature generation");
      prompts.push(JSON.stringify(body.contents));
      const instruction = body.systemInstruction.parts[0].text;
      if (!stage) openingInstructions = instruction;
      if (!stage && (!instruction.includes("한 문장") || !/감사 인사.*금지/.test(instruction) ||
        !instruction.includes(settings.tone) || !instruction.includes("[SKIP]"))) errors.push("unexpected opening instructions");
      let text = stage ? "안내할게요" : (f.openingText ?? opening);
      if (body.generationConfig) text = f.malformed ? "{}" : JSON.stringify({ isQuestion: !!f.question, reply: f.question ? "답변입니다" : "" });
      return json({ candidates: [{ content: { parts: [{ text }] } }] });
    }
    errors.push(path); return json({}, 500);
  };
  try {
    for (const job of ["collaboration", "dm", "dm", ...(f.after ? ["followup"] : [])]) {
      nextSlot = job === "followup";
      if (nextSlot) now += 3600000;
      const res = await handleInstagramWebhook(await schedulerRequest(nextSlot ? "dm" : job, "local"), {
        ...config, alerts: { add: (event) => notices.push(event), watchInvites: () => Promise.resolve(false) },
      });
      if (!res.ok) throw new Error("unexpected status " + res.status);
      if (job === "collaboration" && (decisions || polls || sent.length)) throw new Error("15-minute tick sent or accepted");
      if (!nextSlot && sent.length > 1) throw new Error("early follow-up");
    }
    if (errors.length) throw new Error(errors.join(","));
    return { accepted, openingStatus, openingInstructions, decisions, stage, sent, prompts, previous, skipped, sentFor, timeReads, notices, polls };
  } finally { globalThis.fetch = old; now = initialTime; }
}

Deno.test("only the scheduled minute accepts invitations, once, after the switch was enabled", async () => {
  for (const option of [{ disabled: true }, { justEnabled: true }, { age: 60000 }, { age: -1 }, { age: 5400000 }]) {
    const run = await scenario(option);
    if (run.polls || run.accepted || run.sent.length) throw new Error("accepted outside slot");
  }
  const run = await scenario({ repliesOff: true });
  if (run.polls !== 1 || run.decisions !== 1 || run.sent.length !== 1) throw new Error("slot did not open exactly once");
});

Deno.test("collaboration automation works independently and never answers general DMs when off", async () => {
  const after = [incoming("follow", "감사해요!")];
  const heart = await scenario({ repliesOff: true, after });
  const text = await scenario({ repliesOff: true, after: [incoming("follow", "다음에도 되나요?")], question: true });
  if (heart.stage !== "reacted" || text.stage !== "sent" || text.previous !== "answer") throw new Error("missing follow-up");
  for (const opt of [{ repliesOff: true, previous: "unrelated" }, { offAfterOpening: true }]) {
    const run = await scenario({ after, ...opt });
    if (run.sent.length !== 1 || run.stage !== "queued" || run.prompts.length !== 1) throw new Error("wrong switch");
  }
});

Deno.test("only the caption informs the first DM and the recipient's thanks still gets a heart", async () => {
  const run = await scenario({ after: [incoming("follow", "네 감사합니다 🥰")] });
  if (!run.accepted || run.decisions !== 1 || run.openingStatus !== "sent" || run.prompts.length !== 1) throw new Error("duplicate or absent opening");
  if (run.notices.map((e) => e.kind).join() !== "accepted,sent,heart" || run.notices[1].outgoing !== opening) throw new Error("wrong alert sequence");
  if (run.prompts[0] !== JSON.stringify([{ role: "user", parts: [{ text: caption }] }])) throw new Error("extra input");
  if (JSON.stringify(run.sent[0].message) !== JSON.stringify({ text: opening })) throw new Error("first DM changed");
  if (run.sent.length !== 2 || run.stage !== "reacted" || JSON.stringify(run.sent[1]) !== JSON.stringify({
    recipient: { id: "202" }, sender_action: "react", payload: { message_id: "follow", reaction: "❤️" },
  })) throw new Error("no single native heart");
});

Deno.test("a short title with hashtags gets explicit instructions against inventing a scene", async () => {
  const captionText = "아기 곰돌이 🐻\n#육아일상 #아기";
  const openingText = "아기 곰돌이라니 너무 귀여워요 ㅎㅎ 🐻";
  const run = await scenario({ captionText, openingText });
  const rules = run.openingInstructions;
  if (!rules.includes("그 소재만") || !/본문에 없는 행동·소리·표정.*빼세요/.test(rules)) {
    throw new Error("missing short caption rules");
  }
  if (run.prompts.length !== 1 || run.prompts[0] !== JSON.stringify([{ role: "user", parts: [{ text: captionText }] }]) ||
    run.sent.length !== 1 || JSON.stringify(run.sent[0].message) !== JSON.stringify({ text: openingText })) {
    throw new Error("unexpected short caption context or output");
  }
});

Deno.test("the first DM praises a contrast, respects an explicit subject and keeps nicknames optional", async () => {
  const first = await scenario({ captionText: "평소와 다른 그", openingText: "반전 매력이 가득한 천사네요 🤭🩷" });
  const second = await scenario({ captionText: "평소와 다른 아빠", openingText: "아빠의 반전 매력도 멋지네요 😊" });
  const rules = first.openingInstructions;
  if (rules !== second.openingInstructions || !rules.includes("모호한 경우 아기") || !rules.includes("다른 사람이 적혀 있으면") ||
    !rules.includes("반전 매력") || !rules.includes("애칭을 가끔") || !rules.includes("질문과 설명은 생략")) {
    throw new Error("unexpected compliment instructions");
  }
  if (first.openingStatus !== "sent" || second.openingStatus !== "sent" || second.prompts[0].includes("천사")) {
    throw new Error("nickname required or prior reply reused");
  }
});

Deno.test("even separate polls vary a common emoji pair by topic without rewriting the compliment", async () => {
  const endings = new Set<string>();
  for (const words of ["반전 매력이 넘치네요 ㅎㅎ", "첫 생일 축하해요", "미소가 예뻐요", "봄 나들이가 즐거우셨겠어요", "정말 고생하셨어요"]) {
    const run = await scenario({ openingText: words + " 🥰🫶🏻" });
    const text = (run.sent[0]?.message as { text?: string })?.text;
    if (run.prompts.length !== 1 || run.sent.length !== 1 || !text?.startsWith(words + " ")) throw new Error("changed text or retried");
    const ending = text.slice(words.length + 1);
    if (!/^(?:\p{RGI_Emoji}){1,2}$/v.test(ending) || endings.has(ending)) throw new Error("missing or repetitive emoji");
    endings.add(ending);
  }
});

Deno.test("a batch keeps distinct endings and varies duplicates including skin tone variants", async () => {
  const old = globalThis.fetch;
  const used = new Set<string>();
  const words = "아기 곰돌이 🐻 정말 사랑스럽네요 ㅎㅎ ";
  let text = words + "🫶🏻🩷";
  globalThis.fetch = () => Promise.resolve(Response.json({ candidates: [{ content: { parts: [{ text }] } }] }));
  const generate = () => generateCollabOpening(caption, "fake", settings.model, settings.tone, used);
  try {
    if (await generate() !== text) throw new Error("distinct ending changed");
    const endings = new Set(["🫶🩷"]);
    for (const ending of ["🫶🩷", "🫶🏼 🩷", "🫶🏻🩷", "🫶🏻🩷", "🫶🏻🩷"]) {
      text = words + ending;
      const result = await generate();
      if (!result?.startsWith(words)) throw new Error("changed words or inline emoji");
      endings.add(result.slice(words.length).replace(/[\s\uFE0F\p{Emoji_Modifier}]/gu, ""));
    }
    if (endings.size !== 6) throw new Error("reused emoji in batch");
    text = "반전 매력이 넘치네요 ㅎㅎ";
    if (await generate() !== text) throw new Error("altered plain text");
  } finally { globalThis.fetch = old; }
});

Deno.test("a generic thank-you or an empty context signal never reaches the recipient", async () => {
  for (const openingText of ["초대해 주셔서 감사해요 🥰", opening + " 함께해 주셔서 감사합니다!", "고마워요!", "감사 드립니다.", "[SKIP]"]) {
    const run = await scenario({ openingText });
    if (!run.accepted || run.openingStatus !== "skipped" || run.sent.length || run.prompts.length !== 1) {
      throw new Error("invalid opening sent or retried");
    }
  }
});

Deno.test("same author on separate pages gets one DM for the newest post regardless of ID or list order", async () => {
  for (const pair of ["newestFirst", "newestLast"] as const) {
    const run = await scenario({ pair, after: [incoming("follow", "고마워요!")] });
    if (run.decisions !== 2 || run.timeReads !== 2 || run.sentFor !== "eq.987" || run.skipped.join() !== "in.(999)" ||
      run.sent.length !== 2 || run.stage !== "reacted" || run.prompts.length !== 1 ||
      run.prompts[0] !== JSON.stringify([{ role: "user", parts: [{ text: caption }] }])) throw new Error("wrong post or duplicate DM");
  }
});

Deno.test("no fallback to an older post for uncertain timestamps, missing caption or incomplete acceptance", async () => {
  for (const pair of ["missing", "tied", "error", "wrongId", "secondRejected"] as const) {
    const run = await scenario({ pair });
    if (run.decisions !== 2 || run.prompts.length || run.sent.length) throw new Error("unexpected fallback");
  }
  for (const opt of [{ noCaption: true }, { disabled: true }]) {
    const run = await scenario({ pair: "newestLast", ...opt });
    if (run.sent.length || run.prompts.length || (!opt.noCaption && run.timeReads)) throw new Error("unexpected generation");
  }
});

Deno.test("declined or unclear acceptance, missing context, expired conversations and OFF do not send", async () => {
  for (const option of [{ disabled: true }, { failedAccept: true }, { noCaption: true },
    { expired: true }, { mismatched: true }, { manual: true }, { stopDuringOpening: true }]) {
    const run = await scenario(option);
    if (run.sent.length) throw new Error("unexpected opening");
  }
  const failed = await scenario({ failedDm: true });
  if (!failed.accepted || failed.openingStatus !== "failed" || failed.sent.length !== 1) throw new Error("lost acceptance");
});

Deno.test("a lost opening DM acknowledgement stays unknown without undoing the acceptance", async () => {
  const run = await scenario({ uncertainOpening: true });
  if (run.notices.map((e) => e.kind).join() !== "accepted,error") throw new Error("ambiguous DM announced as sent");
  if (!run.accepted || run.openingStatus !== "unknown" || run.sent.length !== 1) throw new Error("retried or mislabelled DM");
});

Deno.test("a question grouped with an acknowledgement gets one text reply", async () => {
  const run = await scenario({ after: [incoming("follow", "감사해요"), incoming("ask", "다음에도 초대해도 되나요")], question: true });
  if (run.sent.length !== 2 || run.previous !== "answer" || run.stage !== "sent" || run.sent[1].sender_action ||
    !run.prompts[1].includes("되나요") || !JSON.stringify(run.sent[1]).includes("답변입니다")) throw new Error("missed grouped question");
});

Deno.test("natural non-questions get only a reaction and a timeout cannot trigger a fallback DM", async () => {
  for (const timeout of [false, true]) {
    const run = await scenario({ after: [incoming("follow", "함께해 주셔서 정말 기뻐요")], timeout });
    if (run.sent.length !== 2 || run.sent[1].sender_action !== "react" || run.stage !== (timeout ? "unknown" : "reacted")) throw new Error("wrong reaction");
  }
});

Deno.test("a manual reply, disabled follow-up, or invalid classification fails closed", async () => {
  for (const opt of [{ manual: true }, { stop: true }, { malformed: true }]) {
    const run = await scenario({ after: [incoming("follow", "정말 반가워요")], ...opt });
    if (run.sent.length !== 1 || !["cancelled", "queued"].includes(run.stage)) throw new Error("unexpected action");
  }
});

Deno.test("an unrelated prior DM keeps the existing text answer path", async () => {
  const run = await scenario({ previous: "unrelated", after: [incoming("follow", "감사합니다")] });
  if (run.sent.length !== 2 || !run.sent[1].message || run.sent[1].sender_action) throw new Error("unrelated reaction");
});

Deno.test("emoji and simple acknowledgements do not require an AI call", async () => {
  for (const text of ["💕", "넵!!", "네네 ㅎㅎ", "감사합니다☺️"]) {
    const action = await generateCollabAction([text], "", "", "", "");
    if (action.kind !== "heart") throw new Error("expected a heart");
  }
});
