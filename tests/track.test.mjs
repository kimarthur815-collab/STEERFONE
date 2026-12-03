// 서킷 모양 테스트: node tests/track.test.mjs
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';

const t = new Track();
const N = t.count;

// 1) 길이 1.5~4km, 1m 간격
assert.ok(t.length > 1500 && t.length < 4000, `length ${t.length}`);
assert.ok(Math.abs(t.seg - 1) < 0.01);

// 2) 가장 급한 코너 반지름이 벽 거리보다 큼 (벽이 꼬이지 않음)
let minR = Infinity;
for (let i = 0; i < N; i++) {
  const a = (i - 3 + N) % N, b = (i + 3) % N;
  const ang = Math.atan2(t.tx[a] * t.ty[b] - t.ty[a] * t.tx[b], t.tx[a] * t.tx[b] + t.ty[a] * t.ty[b]);
  minR = Math.min(minR, (6 * t.seg) / Math.abs(ang || 1e-9));
}
assert.ok(minR > t.wallHalf + 5, `min radius ${minR}`);

// 3) 코스끼리 너무 붙지 않음 (서로 다른 구간의 벽이 겹치지 않게)
let minSep = Infinity;
for (let i = 0; i < N; i += 3) {
  for (let j = i + 1; j < N; j += 3) {
    const ds = Math.min(Math.abs(t.s[i] - t.s[j]), t.length - Math.abs(t.s[i] - t.s[j]));
    if (ds < 150) continue;
    minSep = Math.min(minSep, Math.hypot(t.x[i] - t.x[j], t.y[i] - t.y[j]));
  }
}
assert.ok(minSep > t.wallHalf * 2 + 20, `sections too close ${minSep}`);

// 4) 가장 가까운 점: 중심선에서 왼쪽으로 5m 떨어진 점 → d = +5
for (const i of [0, 400, 1234, N - 1]) {
  const px = t.x[i] - t.ty[i] * 5, py = t.y[i] + t.tx[i] * 5;
  const q = t.closest(px, py, -1);
  assert.ok(Math.abs(q.d - 5) < 0.05, `d ${q.d}`);
  const q2 = t.closest(px, py, (i + 20) % N); // 근처 힌트로도 같은 답
  assert.ok(Math.abs(q2.d - 5) < 0.05);
  assert.equal(t.surface(q.d), 0);
  assert.equal(t.surface(10), 1);
}

console.log('track ok');
