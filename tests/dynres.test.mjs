// 자동 해상도 시험: 느린 그래픽 카드는 60fps 근처까지 내려가서 거기 머무름, 50Hz 모니터·CPU가 막는 기기는 쓸데없이 흐려지지 않음, 올렸다 내리기를 되풀이하지 않음
import assert from 'node:assert/strict';
import { DynRes, GpuQueue } from '../js/env/quality.js';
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
// (v0.212) 맵마다 맞춘 해상도를 따로 기억: 도시에서 내려간 해상도로 해안을 시작하지 않고, 도시로 돌아오면 그 단계에서 시작. 처음 가는 맵은 방금 하던 맵의 단계에서
{
  const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }; globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
  const a = new DynRes(Q, () => {}, true, 'coast'); assert.equal(a.i, 0); a._set(1, 0); const b = new DynRes(Q, () => {}, true, 'city'); assert.equal(b.i, 1); b._set(4, 0); b.begin(1); assert.equal(b.i, 4);
  assert.equal(new DynRes(Q, () => {}, true, 'coast').i, 1); assert.equal(new DynRes(Q, () => {}, true, 'city').i, 4); const c = new DynRes(Q, () => {}, true, 'winter'); c.begin(1); assert.equal(c.i, 1);
  store['steerfone.res'] = JSON.stringify({ q: Q.name, a: 1280 * 720, i: 2 }); assert.equal(new DynRes(Q, () => {}, true, 'city').i, 2); // 예전 판이 적어 둔 것도 읽음
  globalThis.innerWidth = 2560; assert.equal(new DynRes(Q, () => {}, true, 'city').i, 0); delete globalThis.localStorage; delete globalThis.innerWidth; delete globalThis.innerHeight;
}
// (v0.212) 올린 게 무리였으면 바로(4초 안) 도로 내림: 0.66에선 60장, 0.76에선 열에 하나를 놓치는 그래픽 카드
{
  globalThis.matchMedia = () => ({ matches: false }); let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), d = new DynRes({ ...Q, sixty: 17.6 }, () => {}); d.i = 3; d.age = 30; let t = 0, high = 0, ups = 0, was = 3; while (t < 170) { const ms = d.i < 3 && rnd() < 0.1 ? 1000 / 30 : 1000 / 60; d.frame(ms); t += ms / 1000; if (d.i < 3) high += ms / 1000; if (d.i < was) ups++; was = d.i; }
  console.log('무리하게 올려 본 시간', high.toFixed(1), '초,', ups, '번'); assert.ok(ups >= 1 && ups <= 3 && high / ups < 4.5);
}
// (v0.212) 그림이 안 쌓이게 (윈도우): 한 장에 g ms 걸리는 그래픽 카드를 흉내
{
  const play = (g, { stuck = false, on = true } = {}) => {
    let t = 0, busy = 0, n = 0, most = 0; const gl = { SIGNALED: 1, SYNC_STATUS: 2, isContextLost: () => false, flush() {}, deleteSync() {}, fenceSync: () => ({ at: (busy = Math.max(busy, t) + g) }), getSyncParameter: (s) => (!stuck && s.at <= t ? 1 : 0) }, G = new GpuQueue(gl, on), L = [];
    for (let k = 0; k < 600; k++) { t = (k * 1000) / 60; if (G.full(t)) continue; n++; G.mark(); L.push(busy); most = Math.max(most, L.filter((x) => x > t).length); } return { fps: n / 10, most };
  };
  const quick = play(10), edge = play(16), slow = play(24.6), hung = play(10, { stuck: true }), free = play(24.6, { on: false }); console.log('쌓인 그림', quick, edge, slow, hung);
  assert.ok(quick.fps === 60 && edge.fps === 60); assert.ok(slow.most <= 2 && slow.fps > 40 && slow.fps < 41.5); assert.ok(hung.fps > 40 && hung.fps < 50); assert.equal(free.fps, 60);
  assert.ok(GpuQueue.wants('ANGLE (Intel, Intel(R) HD Graphics 4600 Direct3D11 vs_5_0 ps_5_0, D3D11)') && !GpuQueue.wants('ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)') && !GpuQueue.wants(''));
}
console.log('dynres ok');
