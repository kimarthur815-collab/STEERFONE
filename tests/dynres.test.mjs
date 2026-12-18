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
// (v0.105) 화면 주기 V, 그래픽 g(해상도, 초), CPU c, 딴 창을 보고 온 때 pause [[초, 길이]] 를 흉내
function sim({ V = 1000 / 60, g, c = 6, pause = [], start = 0 }, secs) {
  const d = new DynRes(Q, () => {}); d.i = start;
  let t = 0, f1 = 0; const at = [];
  while (t < secs * 1000) {
    const done = Math.max(f1, t) + g(d.scale, t / 1000), prev = f1; f1 = done;
    let next = Math.ceil(Math.max(t + V, t + c, prev) / V - 1e-6) * V;
    for (const [a, b] of pause) if (t < a * 1000 && next >= a * 1000) next = (a + b) * 1000;
    d.frame(next - t); at.push([t / 1000, d.scale, next - t]); t = next;
  }
  const mean = (a, b, k) => { const L = at.filter((x) => x[0] >= a && x[0] < b); return L.reduce((s, x) => s + x[k], 0) / L.length; };
  return { res: (a, b) => mean(a, b, 1), fps: (a, b) => 1000 / mean(a, b, 2), end: d.scale };
}
const pcFast = (s) => 2 + 6 * s * s, pc = (s) => 4 + 58 * s * s;
assert.equal(sim({ g: pcFast, pause: [[5, 8], [40, 60]] }, 60).res(0, 60), 1); // 딴 창을 보고 와도 흐려지지 않음
const go = sim({ g: (s, t) => (t < 6 ? 3 + 22 * s * s : pc(s)) }, 40); // 맞추는 사이에 경주가 시작돼 무거워짐
console.log('메뉴 6초 뒤 경주', go.fps(20, 40).toFixed(0) + 'fps', go.end);
assert.ok(go.fps(20, 40) > 52);
const hz = [sim({ V: 20, g: pcFast }, 300), sim({ V: 20, g: pcFast, start: 6 }, 120), sim({ V: 20, g: pc }, 120)]; // 50Hz 모니터: 안 흐려짐, 흐려져 있었으면 돌아옴, 느린 카드는 50fps까지만 내림
console.log('50Hz', hz[0].res(0, 300), hz[1].end, hz[2].end, hz[2].fps(20, 120).toFixed(0) + 'fps');
assert.ok(hz[0].res(0, 300) === 1 && hz[1].end === 1 && hz[2].end >= 0.5 && hz[2].fps(20, 120) > 48);
const cpu = sim({ g: (s, t) => (t < 60 ? pcFast(s) : 4 + 41 * s * s), c: 22 }, 120); // CPU가 막는 기기: 그대로 두다가, 그래픽이 무거워지면 내림
console.log('CPU가 막음', cpu.res(10, 60), cpu.end);
assert.ok(cpu.res(10, 60) === 1 && cpu.fps(75, 120) > 29);
const phone = { matches: true }; globalThis.matchMedia = () => phone;
const ph = run((s) => 18 + 10 * s * s, 60); // 폰: 예전 기준 (33fps까지는 그대로)
assert.equal(ph.sets.length, 0);
console.log('dynres ok');
