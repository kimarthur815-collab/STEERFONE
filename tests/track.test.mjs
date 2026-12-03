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

// 3) 코스끼리 너무 붙지 않음: 서로 다른 구간이 벽 두 개 거리보다 가까우면 그곳은 다리(높이 8m 넘게 차이)여야 함
let minSep = Infinity, minClear = Infinity;
for (let i = 0; i < N; i += 3) {
  for (let j = i + 1; j < N; j += 3) {
    const ds = Math.min(Math.abs(t.s[i] - t.s[j]), t.length - Math.abs(t.s[i] - t.s[j]));
    if (ds < 150) continue;
    const d = Math.hypot(t.x[i] - t.x[j], t.y[i] - t.y[j]);
    if (d < t.wallHalf * 2 + 4) minClear = Math.min(minClear, Math.abs(t.z[i] - t.z[j]));
    else minSep = Math.min(minSep, d);
  }
}
assert.ok(minSep > t.wallHalf * 2 + 4, `sections too close ${minSep}`);
assert.ok(minClear >= 8, `bridge clearance ${minClear}`);
assert.ok(t.bridge.some((b) => b), 'bridge detected');

// 4) 가장 가까운 점: 중심선에서 왼쪽으로 3m 떨어진 점 → d = +3 (도로 위)
for (const i of [0, 400, 1234, N - 1]) {
  const px = t.x[i] - t.ty[i] * 3, py = t.y[i] + t.tx[i] * 3;
  const q = t.closest(px, py, -1, t.z[i]);
  assert.ok(Math.abs(q.d - 3) < 0.05, `d ${q.d}`);
  const q2 = t.closest(px, py, (i + 20) % N); // 근처 힌트로도 같은 답
  assert.ok(Math.abs(q2.d - 3) < 0.05);
  assert.equal(t.surface(q.d), 0);
  assert.equal(t.surface(t.roadHalf + 0.5), 1);
}

// 5) 다리 위·아래 갈림: 교차점에서 높이를 주면 그 높이의 길을 고름
{
  let lo = -1, hi = -1;
  for (let i = 0; i < N; i++) if (Math.hypot(t.x[i], t.y[i]) < 1.5) { if (t.z[i] < 15) lo = i; else hi = i; }
  assert.ok(lo >= 0 && hi >= 0, 'both levels pass the crossing');
  assert.ok(Math.abs(t.closest(0, 0, -1, t.z[lo]).z - t.z[lo]) < 0.5);
  assert.ok(Math.abs(t.closest(0, 0, -1, t.z[hi]).z - t.z[hi]) < 0.5);
  assert.ok(Math.abs(t.closest(0, 0, lo, t.z[lo]).i - lo) < 3);
  assert.ok(Math.abs(t.closest(0, 0, hi, t.z[hi]).i - hi) < 3);
}

console.log('track ok');
