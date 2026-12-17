// 자동 해상도 시험: 느린 그래픽 카드는 60fps 근처까지 내려가서 거기 머무름, 50Hz 모니터·CPU가 막는 기기는 쓸데없이 흐려지지 않음, 올렸다 내리기를 되풀이하지 않음
import assert from 'node:assert/strict';
import { DynRes } from '../js/env/quality.js';
const Q = { name: 'low', minScale: 0.45, slowMs: 30, fastMs: 20 };
// ms(scale, t) → 그 해상도에서 한 프레임 걸리는 시간
function run(ms, secs, q = Q, start = 0) {
  const sets = [], d = new DynRes(q, (s) => sets.push(s)); d.i = start;
  let t = 0; const at = [];
  while (t < secs) { const dt = ms(d.scale, t); d.frame(dt); t += dt / 1000; at.push([t, d.scale]); }
  return { d, sets, time: (s) => at.filter((a, i) => a[1] === s).length / at.length };
}
const vs = (g) => Math.max(1000 / 60, g); // 60Hz 화면
const slow = run((s) => vs(5 + 40 * s * s), 120);
console.log('느린 카드', slow.sets.map((x) => x.toFixed(2)).join(' → '), '끝', slow.d.scale, (1000 / vs(5 + 40 * slow.d.scale ** 2)).toFixed(0) + 'fps');
assert.ok(slow.d.scale <= 0.57 && slow.d.scale >= 0.5 && slow.sets.length <= 6);
const fast = run((s) => vs(2 + 6 * s * s), 60);
assert.equal(fast.sets.length, 0); // 빠른 카드는 그대로
const hz50 = run(() => 20, 100);
console.log('50Hz 모니터', hz50.sets.map((x) => x.toFixed(2)).join(' → '), '끝', hz50.d.scale);
assert.equal(hz50.d.scale, 1);
const edge = run((s) => vs(1 + 17.4 * s * s), 600, Q, 1); // 한 단계 올리면 살짝 느려지는 자리
console.log('아슬아슬', edge.sets.length, '번 바꿈, 끝', edge.d.scale);
assert.ok(edge.sets.length <= 12);
const phone = { matches: true }; globalThis.matchMedia = () => phone;
const ph = run((s) => 18 + 10 * s * s, 60); // 폰: 예전 기준 (33fps까지는 그대로)
assert.equal(ph.sets.length, 0);
console.log('dynres ok');
