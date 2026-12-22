import assert from 'node:assert/strict';
import test from 'node:test';
import { chatRisk, needsSafetyReview } from '../apps/mobile/src/lib/tradeSafety.ts';

test('대화 속 거래 유도와 일반 가격·시간을 구분한다', () => {
  for (const text of ['www.example.org','HTTPS://example.com', 'bit.ly/demo', '카 톡 abc', '오픈채팅', '계 좌 번호', '123-456-789012', '선입금', '０１０１２３４５６７８']) {
    assert.ok(chatRisk(text), text);
  }
  for (const text of ['오후 3시 30분 어때요?', '120,000원', '2026-12-22', '직거래할게요', '5만원 가능할까요?']) {
    assert.equal(chatRisk(text), null, text);
  }
});
test('카시트와 수유용품에 추가 확인을 요청한다', () => {
  assert.ok(needsSafetyReview('carseat') && needsSafetyReview('feeding') && !needsSafetyReview('toy'));
});
