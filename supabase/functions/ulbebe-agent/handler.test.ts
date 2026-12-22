import assert from "node:assert/strict";
import { test } from "node:test";
import { handleAgent, type AgentConfig } from "./handler.ts";

const config: AgentConfig = { cleanPhoto: image => image === imageBase64 ? image : null, enabled: true, supabaseUrl: "https://local.invalid", publishableKey: "test-public", geminiKey: "test-provider", model: "test-model" };
const payload = { messages: [{ role: "user", text: "동네에 질문 글 올려줘" }], photoAttached: false };
const imageBase64 = btoa("\xff\xd8\xff\xe0test\xff\xd9");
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
const quota = (url: string) => { assert.ok(url.endsWith("/reserve_ulbebe_chat_status")); return Response.json("ok"); };
const result = (output: unknown) => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(output) }] } }] });

test("로그인과 사용량 확인 후에만 AI를 호출하고 게시 요청을 돌려준다", async () => {
  const action = { type: "community", board: "local", category: "question", title: "질문", body: "궁금해요", author_id: "other" };
  const res = await handleAgent(request(), config, backend([auth, quota, (url, init) => {
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "test-provider");
    assert.equal(JSON.parse(String(init?.body)).contents[0].parts.length, 1);
    return result({ reply: "작성할게요.", action });
  }]));
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).action, { type: "community", board: "local", category: "question", title: "질문", body: "궁금해요" });
});

test("로그인 실패, 비활성화, 한도 초과는 AI를 부르지 않는다", async () => {
  assert.equal((await handleAgent(request(payload, ""), config, backend([]))).status, 401);
  assert.equal((await handleAgent(request(), { ...config, enabled: false }, backend([]))).status, 503);
  assert.equal((await handleAgent(request(), config, backend([auth, () => Response.json("daily_limit")]))).status, 429);
  assert.equal((await handleAgent(request(), config, backend([auth, () => Response.json("unavailable")]))).status, 503);
  assert.equal((await handleAgent(request(), config, backend([() => Response.json({ id: "guest", is_anonymous: true })]))).status, 401);
});

test("사진 없는 매물이나 잘못된 응답은 게시 대상으로 돌려주지 않는다", async () => {
  const used = { type: "used", title: "유모차", description: "", category: "stroller", price: 10000, condition: "good" };
  const noPhoto = await handleAgent(request(), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: used })]));
  assert.equal((await noPhoto.json()).action, null);
  const invalid = await handleAgent(request(), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: { ...used, price: -1 } })]));
  assert.equal((await invalid.json()).action, null);
  assert.equal((await handleAgent(request({ messages: [], photoAttached: false }), config, backend([auth]))).status, 400);
});

test("지나치게 큰 요청과 잘못된 JSON은 사용량 차감과 AI 호출 전에 거절한다", async () => {
  const oversized = request({ messages: [{ role: "user", text: "가".repeat(17000) }], photoAttached: false });
  assert.equal((await handleAgent(oversized, config, backend([auth]))).status, 413);
  const invalid = new Request("https://local.invalid", { method: "POST", headers: { authorization: "Bearer test" }, body: "{" });
  assert.equal((await handleAgent(invalid, config, backend([auth]))).status, 400);
});

test("매물 가격과 상태는 사용자가 말한 경우에만 적용한다", async () => {
  const used = { type: "used", title: "유모차", description: "", category: "stroller", price: 20000, condition: "good" };
  const missing = await handleAgent(request({ messages: [{ role: "user", text: "유모차 올려줘" }], photoAttached: true, imageBase64 }), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: used })]));
  assert.equal((await missing.json()).action, null);
  const provided = await handleAgent(request({ messages: [{ role: "user", text: "유모차 2만원, 상태 좋아요. 올려줘" }], photoAttached: true, imageBase64 }), config, backend([auth, quota, () => result({ reply: "등록할게요.", action: used })]));
  assert.deepEqual((await provided.json()).action, used);
});

test("첨부한 물품 사진을 AI에 전달하고 사진을 바탕으로 작성한 판매글을 받는다", async () => {
  const action = { type: "used", title: "빨간 장난감 자동차", description: "빨간 장난감 자동차를 판매해요.", category: "toy", price: 20000, condition: "good" };
  const input = { messages: [{ role: "user", text: "사진 속 물품 2만원, 상태 좋아요. 올려줘" }], photoAttached: true, imageBase64 };
  const response = await handleAgent(request(input), config, backend([auth, quota, (_url, init) => {
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.contents[0].parts[1], { inlineData: { mimeType: "image/jpeg", data: imageBase64 } });
    assert.equal(JSON.parse(body.contents[0].parts[0].text).photoAttached, true);
    return result({ reply: "작성할게요.", action });
  }]));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).action, action);
});

test("사진만 보내면 사진을 보고 답하지만 게시 요청 없이 등록하지 않는다", async () => {
  const input = { messages: [{ role: "user", text: "사진을 첨부했어요." }], photoAttached: true, imageBase64 };
  const response = await handleAgent(request(input), config, backend([auth, quota, (_url, init) => {
    assert.equal(JSON.parse(String(init?.body)).contents[0].parts[1].inlineData.data, imageBase64);
    return result({ reply: "빨간 장난감 자동차네요. 가격과 상태를 알려주세요.", action: null });
  }]));
  assert.deepEqual(await response.json(), { reply: "빨간 장난감 자동차네요. 가격과 상태를 알려주세요.", action: null });
});

test("사진과 가격·상태만 있어도 명시적으로 올려 달라는 요청 없이는 등록하지 않는다", async () => {
  const action = { type: "used", title: "장난감 자동차", description: "빨간 장난감 자동차예요.", category: "toy", price: 20000, condition: "good" };
  const input = { messages: [{ role: "user", text: "2만원이고 상태 좋아요." }], photoAttached: true, imageBase64 };
  const response = await handleAgent(request(input), config, backend([auth, quota, () => result({ reply: "등록할게요.", action })]));
  assert.equal((await response.json()).action, null);
});

test("사진으로 글만 써 달라는 요청에는 게시하지 않고 초안을 보여준다", async () => {
  const action = { type: "used", title: "장난감 자동차", description: "빨간 장난감 자동차예요.", category: "toy", price: 20000, condition: "good" };
  const input = { messages: [{ role: "user", text: "2만원이고 상태 좋아요. 사진 보고 판매글 써줘." }], photoAttached: true, imageBase64 };
  const response = await handleAgent(request(input), config, backend([auth, quota, () => result({ reply: "등록할게요.", action })]));
  const body = await response.json();
  assert.equal(body.action, null);
  assert.match(body.reply, /제목: 장난감 자동차/);
  assert.match(body.reply, /올려줘/);
});

test("긴 초안은 다음 대화를 방해하지 않도록 간결하게 보여준다", async () => {
  const action = { type: "used", title: "장난감 자동차", description: "🚗".repeat(2000), category: "toy", price: 20000, condition: "good" };
  const input = { messages: [{ role: "user", text: "2만원이고 상태 좋아요. 사진 보고 판매글 써줘." }], photoAttached: true, imageBase64 };
  const response = await handleAgent(request(input), config, backend([auth, quota, () => result({ reply: "작성했어요.", action })]));
  const body = await response.json();
  assert.equal(body.action, null);
  assert.ok(body.reply.length <= 1000);
});

test("이전에 게시를 요청했더라도 마지막에 취소하면 등록하지 않는다", async () => {
  const action = { type: "used", title: "장난감 자동차", description: "빨간 장난감 자동차예요.", category: "toy", price: 20000, condition: "good" };
  const input = { messages: [
    { role: "user", text: "2만원, 상태 좋아요. 중고에 올려줘." },
    { role: "assistant", text: "글을 준비할게요." },
    { role: "user", text: "잠깐, 올리지 마." },
  ], photoAttached: true, imageBase64 };
  const response = await handleAgent(request(input), config, backend([auth, quota, () => result({ reply: "등록할게요.", action })]));
  const body = await response.json();
  assert.equal(body.action, null);
  assert.match(body.reply, /등록하지 않을게요/);
});

test("잘못된 사진이나 사진 유무가 맞지 않는 요청은 AI를 부르기 전에 거절한다", async () => {
  const messages = [{ role: "user", text: "물건을 올려줘" }];
  for (const input of [
    { messages, photoAttached: true },
    { messages, photoAttached: true, imageBase64: "https://example.invalid/photo.jpg" },
    { messages, photoAttached: true, imageBase64: btoa("not a jpeg") },
    { messages, photoAttached: false, imageBase64 },
  ]) {
    assert.equal((await handleAgent(request(input), config, backend([auth]))).status, 400);
  }
  const tooLarge = { messages, photoAttached: true, imageBase64: "A".repeat(4 * Math.ceil((2 * 1024 * 1024) / 3) + 4) };
  assert.equal((await handleAgent(request(tooLarge), config, backend([auth]))).status, 413);
});
