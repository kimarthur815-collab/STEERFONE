// (v0.156) 결과 화면 '다음 맵': 맵 목록 순서로 하나씩, 끝에서 처음으로 — node tests/maps.test.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { MAPS, PLAY_MAPS, nextMapId } from '../js/maps.js';

const ids = PLAY_MAPS;
assert.deepEqual(ids, ['desert', 'coast', 'winter', 'city', 'block'], '사막이 첫 번째, 서킷은 튜토리얼에서만');
const seen = new Set();
let id = ids[0];
for (let k = 0; k < ids.length; k++) {
  const n = nextMapId(id);
  assert.ok(MAPS[n], `${id} 다음 맵이 있음`);
  assert.notEqual(n, id, '다른 맵으로 넘어감');
  seen.add(n);
  id = n;
}
assert.equal(seen.size, ids.length, '모든 맵을 한 번씩 돌아 처음으로');
assert.equal(nextMapId(ids[ids.length - 1]), ids[0], '마지막 다음은 처음');
for (const m of ids) for (const f of [`img/maps/${m}.jpg`, `img/ui/map-${m}.webp`]) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `맵 그림 ${f}`); // (v0.196 그랑프리 설명 · 맵 고르기)
console.log('maps ok');
