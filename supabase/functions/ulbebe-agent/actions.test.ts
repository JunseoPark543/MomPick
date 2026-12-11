import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAction } from "./actions.ts";

test("게시글은 기존 게시판 조건을 지키고 작성자 등은 외부 응답에서 받지 않는다", () => {
  assert.deepEqual(validateAction({ type: "community", board: "local", category: "question", title: " 질문 ", body: " 내용 ", author_id: "another-user", neighborhood_code: "wrong" }),
    { type: "community", board: "local", category: "question", title: "질문", body: "내용" });
  assert.equal(validateAction({ type: "community", board: "local", category: "question", title: "", body: "내용" }), null);
  assert.equal(validateAction({ type: "community", board: "other", category: "question", title: "질문", body: "내용" }), null);
});

test("중고 매물은 가격과 상태를 추측하지 않고 범위·형식을 확인한다", () => {
  const item = { type: "used", title: "유모차", description: "사용한 유모차", category: "stroller", price: 0, condition: "good" };
  assert.deepEqual(validateAction(item), item);
  for (const price of [undefined, null, "1000", -1, 1.5, 100000001]) assert.equal(validateAction({ ...item, price }), null);
  assert.equal(validateAction({ ...item, condition: null }), null);
  assert.equal(validateAction({ ...item, category: "unknown" }), null);
});

test("너무 긴 글, 제어문자와 잘못된 응답을 거절한다", () => {
  assert.equal(validateAction(null), null);
  assert.equal(validateAction([]), null);
  assert.equal(validateAction({ type: "community", board: "local", category: "info", title: "가".repeat(61), body: "내용" }), null);
  assert.equal(validateAction({ type: "community", board: "local", category: "info", title: "글", body: "내용\u0000" }), null);
});
