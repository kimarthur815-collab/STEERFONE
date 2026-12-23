// 출발 (v0.051): 불 꺼지는 때·출발 부스트 시간·AI 반응, 차: 부정 출발(엔진 힘 절반)·출발 부스트가 실제로 느리게·빠르게
import assert from 'node:assert/strict';
import { START, lightsOutAt, launchFor, aiReact, reactWord, startCam } from '../js/start.js';
import { Car } from '../js/car.js';

// 불: 다섯째 불(4초) 뒤 0.5~3초 무작위
assert.equal(lightsOutAt(() => 0), 4.5); assert.equal(lightsOutAt(() => 1), 7);
for (let i = 0; i < 200; i++) { const t = lightsOutAt(); assert.ok(t >= 4.5 && t <= 7, `불 꺼짐 ${t}`); }
// (v0.210) 출발 카메라: 첫 불이 켜질 때까지 신호등 앞(0), 봐주는 시간이 끝나기 전에 차 뒤(1), 그사이엔 뒤로만
assert.equal(startCam(-START.cam.hold), 0); assert.equal(startCam(0.1), 0); assert.equal(startCam(START.grace), 1);
for (let t = 0; t < 2; t += 0.05) assert.ok(startCam(t + 0.05) >= startCam(t));
assert.ok(START.grace < lightsOutAt(() => 0) - 2, '차 뒤로 온 뒤에도 불을 볼 시간이 있음');
// 출발 부스트: 0.15초 안 2초 → 0.5초 0초 (사용자 결정 '공짜 부스트')
assert.equal(launchFor(0.1), 2); assert.equal(launchFor(0.15), 2); assert.ok(Math.abs(launchFor(0.325) - 1) < 1e-9);
assert.equal(launchFor(0.5), 0); assert.equal(launchFor(0.9), 0); assert.equal(launchFor(-0.1), 0); assert.equal(launchFor(null), 0);
// AI 반응: 실력마다 범위 안, 어려울수록 빠름
for (const lv of ['easy', 'normal', 'hard']) for (let i = 0; i < 50; i++) { const r = aiReact(lv), [a, b] = START.ai[lv]; assert.ok(r >= a && r <= b, `${lv} ${r}`); }
assert.ok(START.ai.hard[1] <= START.ai.normal[1] && START.ai.normal[1] <= START.ai.easy[1]);
assert.equal(reactWord(0.12), '완벽'); assert.equal(reactWord(0.6), '늦음');

// 차: 평지에서 5초 — 부정 출발(엔진 힘 절반 5초)은 느리고, 출발 부스트(2초)는 빠르고, 게이지는 안 씀
const flat = { open: true, closest: (x, y, h, z, q) => { q = q || {}; q.i = 0; q.d = 0; q.s = x; q.z = 0; q.gz = 0; q.tx = 1; q.ty = 0; q.nx = 0; q.ny = 1; return q; }, surface: () => 0, wallHalf: 99, roadHalf: 6 };
const run = (set) => {
  const c = new Car(); c.reset(0, 0, 0, 0); c.abs = false; set(c);
  const g0 = c.boost.g;
  let on = 0;
  for (let t = 0; t < 5; t += 1 / 240) { c.step(1 / 240, { steer: 0, gas: 1, brake: 0, boost: false }, flat); if (c.boost.on) on += 1 / 240; }
  return { x: c.x, kmh: c.kmh, used: g0 - c.boost.g, on, pen: c.penT, launch: c.launchT };
};
const base = run(() => {}), pen = run((c) => { c.penT = START.jump.t; }), fast = run((c) => { c.launchT = launchFor(0.1); });
assert.ok(base.x - pen.x > 8, `부정 출발 5초 뒤 ${(base.x - pen.x).toFixed(1)}m 뒤짐`);
assert.ok(pen.pen === 0, '엔진 고장은 5초 뒤 끝');
assert.ok(fast.x - base.x > 8, `출발 부스트 5초 뒤 ${(fast.x - base.x).toFixed(1)}m 앞섬`);
assert.ok(Math.abs(fast.on - 2) < 0.05 && fast.launch === 0, `출발 부스트 ${fast.on.toFixed(2)}초`);
assert.ok(fast.used <= 0.001, '출발 부스트는 게이지를 안 씀');
// 새 판(boostReset): 출발 부스트·엔진 고장 없앰
const c = new Car(); c.penT = 3; c.launchT = 1; c.boostReset();
assert.ok(c.penT === 0 && c.launchT === 0);
console.log(`start ok: 5초 뒤 보통 ${base.x.toFixed(1)}m · 부정 출발 ${pen.x.toFixed(1)}m · 출발 부스트 ${fast.x.toFixed(1)}m`);
// (v0.134) 출발 부스트 중에도 능력이 먹힘 + 출발 부스트는 그대로 이어짐
for (const [kind, hit] of [['horse', (c) => c.hopReq || c.hops > 0 || c.air], ['rc', (c) => c.big], ['runner', (c) => c.swapReq], ['classic', (c) => c.robotOn]]) {
  const c = new Car(); c.kind = kind; c.boostReset(1); c.launchT = 1.5; c.u = 20;
  let got = false; const n0 = c.boost.n;
  for (let i = 0; i < 120; i++) { c._boost(1 / 240, i > 20, true, 20); got = got || !!hit(c); }
  assert.ok(got, kind + ' 출발 부스트 중 능력'); assert.ok(c.boost.on && c.launchT > 0.9, kind + ' 출발 부스트 유지'); assert.ok(c.boost.n - n0 <= 2, kind + ' 횟수');
}
console.log('출발 부스트 중 능력 ok');
