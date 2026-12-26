import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { districtAt } from '../apps/mobile/src/lib/localDistrict.ts';

test('서울 427개 동, 서울시청과 서울 외부', () => {
  const districts = JSON.parse(readFileSync('apps/mobile/public/data/seoul-20261001.json','utf8'));
  assert.equal(new Set(districts.map(([code])=>code)).size,427);
  assert.equal(districtAt(districts,126.9780,37.5663),'1114055000');
  assert.equal(districtAt(districts,126.9763,37.5659),'1114052000');
  assert.equal(districtAt(districts,126.9769,37.5796),'1111051500');
  assert.equal(districtAt(districts,129.0756,35.1796),null);
});
test('구멍이 있는 경계', () => {
  const area = [['동',[[0,0,100,0,100,100,0,100],[20,20,80,20,80,80,20,80]]]];
  assert.equal(districtAt(area,127.0005,37.5005),null);
  assert.equal(districtAt(area,127.0001,37.5001),'동');
});
