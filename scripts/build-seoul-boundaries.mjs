// node scripts/build-seoul-boundaries.mjs <HangJeongDong_ver20261001.geojson>
// https://github.com/vuski/admdongkor/tree/master/ver20261001 · CC BY 4.0
// 기존 행정동 코드에 해당하는 경계만 0.00001도 단위 정수로 압축한다.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';

const seed = readFileSync('supabase/migrations/20261113000002_seed_seoul_neighborhoods.sql','utf8');
const codes = new Set(Array.from(seed.matchAll(/'([0-9]{10})'/g), (match) => match[1]));
const polygons = [];
for (const feature of JSON.parse(readFileSync(process.argv[2], 'utf8')).features) {
  const code = feature.properties.adm_cd2;
  if (!codes.has(code)) continue;
  const areas = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  for (const area of areas) {
    const rings = area.map((ring) => ring.flatMap(([x, y]) => [Math.round((x-127)*1e5), Math.round((y-37.5)*1e5)]));
    polygons.push([code, rings]);
  }
}
assert.equal(codes.size, 427);
assert.deepEqual(new Set(polygons.map(([code])=>code)),codes);
mkdirSync('apps/mobile/public/data', {recursive:true});
writeFileSync('apps/mobile/public/data/seoul-20261001.json',polygons.map(p=>JSON.stringify(p)).join(',\n').replace(/^/, '[')+']\n');
