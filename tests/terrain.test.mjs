// 지형 테스트: node tests/terrain.test.mjs
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { buildTerrain, baseHeight, coastY } from '../js/terrain.js';

const t = new Track();
const T = buildTerrain(t);

// 1) 도로가 땅에 묻히지 않음 (다리 아닌 곳은 땅이 도로 바로 아래)
let worst = -Infinity;
for (let i = 0; i < t.count; i++) {
  if (t.bridge[i]) continue;
  worst = Math.max(worst, T.heightAt(t.x[i], t.y[i]) - t.z[i]);
}
assert.ok(worst < 0.05, `road buried by ${worst}`);

// 2) 아래 도로 위를 지나는 다리 구간은 밑이 비어 있음 (양 끝은 둑에 붙어도 됨)
let checked = 0;
for (let i = 0; i < t.count; i++) {
  if (!t.bridge[i]) continue;
  let over = false;
  for (let j = 0; j < t.count && !over; j++) {
    if (t.z[j] < t.z[i] - 4 && Math.hypot(t.x[j] - t.x[i], t.y[j] - t.y[i]) < t.wallHalf + 3) over = true;
  }
  if (!over) continue;
  checked++;
  assert.ok(T.heightAt(t.x[i], t.y[i]) < t.z[i] - 8, `bridge clearance at ${i}`);
}
assert.ok(checked > 5, 'bridge crosses the lower road');

// 3) 해안선 남쪽은 바닷속, 안쪽은 땅
assert.ok(baseHeight(-300, coastY(-300) - 50) < 0);
assert.ok(baseHeight(0, 200) > 2);

console.log('terrain ok');
