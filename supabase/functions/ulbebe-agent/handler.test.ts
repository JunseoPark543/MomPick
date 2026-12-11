import assert from "node:assert/strict";
import { test } from "node:test";
import { handleAgent, type AgentConfig } from "./handler.ts";

const config: AgentConfig = { enabled: true, supabaseUrl: "https://local.invalid", publishableKey: "test-public", geminiKey: "test-provider", model: "test-model" };
const payload = { messages: [{ role: "user", text: "동네에 질문 글 올려줘" }], photoAttached: false };
function request(body: unknown = payload, token = "Bearer test-session") {
  return new Request("https://local.invalid", { method: "POST", headers: { authorization: token, "content-type": "application/json" }, body: JSON.stringify(body) });
}
function backend(handlers: ((url: string, init?: RequestInit) => Response)[]): typeof fetch {
  let i = 0;
  return (url, init) => {
    const fn = handlers[i++];
    if (!fn) throw new Error("unexpected network call");
    return Promise.resolve(fn(String(url), init));
  };
}
const auth = (url: string) => { assert.ok(url.endsWith("/auth/v1/user")); return Response.json({ id: "buyer", is_anonymous: false }); };
const quota = (url: string) => { assert.ok(url.endsWith("/reserve_ulbebe_chat")); return Response.json(true); };
const result = (output: unknown) => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(output) }] } }] });

test("로그인과 사용량 확인 후에만 AI를 호출하고 게시 요청을 돌려준다", async () => {
  const action = { type: "community", board: "local", category: "question", title: "질문", body: "궁금해요", author_id: "other" };
  const res = await handleAgent(request(), config, backend([auth, quota, (url, init) => {
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "test-provider");
    return result({ reply: "작성할게요.", action });
  }]));
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).action, { type: "community", board: "local", category: "question", title: "질문", body: "궁금해요" });
});

test("로그인 실패, 비활성화, 한도 초과는 AI를 부르지 않는다", async () => {
  assert.equal((await handleAgent(request(payload, ""), config, backend([]))).status, 401);
  assert.equal((await handleAgent(request(), { ...config, enabled: false }, backend([]))).status, 503);
  assert.equal((await handleAgent(request(), config, backend([auth, () => Response.json(false)]))).status, 429);
  assert.equal((await handleAgent(request(), config, backend([() => Response.json({ id: "guest", is_anonymous: true })]))).status, 401);
});

test("사진 없는 매물이나 잘못된 응답은 게시 대상으로 돌려주지 않는다", async () => {
  const used = { type: "used", title: "유모차", description: "", category: "stroller", price: 10000, condition: "good" };
  const noPhoto = await handleAgent(request(), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: used })]));
  assert.equal((await noPhoto.json()).action, null);
  const invalid = await handleAgent(request(), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: { ...used, price: -1 } })]));
  assert.equal((await invalid.json()).action, null);
  assert.equal((await handleAgent(request({ messages: [], photoAttached: false }), config, backend([]))).status, 400);
});

test("지나치게 큰 요청과 잘못된 JSON은 외부 호출 전에 거절한다", async () => {
  const oversized = new Request("https://local.invalid", { method: "POST", headers: { authorization: "Bearer test" }, body: "가".repeat(17000) });
  assert.equal((await handleAgent(oversized, config, backend([]))).status, 413);
  const invalid = new Request("https://local.invalid", { method: "POST", headers: { authorization: "Bearer test" }, body: "{" });
  assert.equal((await handleAgent(invalid, config, backend([]))).status, 400);
});

test("매물 가격과 상태는 사용자가 말한 경우에만 적용한다", async () => {
  const used = { type: "used", title: "유모차", description: "", category: "stroller", price: 20000, condition: "good" };
  const missing = await handleAgent(request({ messages: [{ role: "user", text: "유모차 올려줘" }], photoAttached: true }), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: used })]));
  assert.equal((await missing.json()).action, null);
  const provided = await handleAgent(request({ messages: [{ role: "user", text: "유모차 2만원, 상태 좋아요. 올려줘" }], photoAttached: true }), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: used })]));
  assert.deepEqual((await provided.json()).action, used);
});
