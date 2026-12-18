// (v0.145) 드리프트 자세 셈: 왼쪽으로 돌면 +, 오른쪽이면 −, 그냥 돌거나 공중이면 0 — node tests/driftpose.test.mjs
import assert from 'node:assert/strict';
import { DriftPose } from '../js/driftpose.js';
import { Car } from '../js/car.js';
const run = (kind, inp, off = false, n = 300) => { const c = new Car(), d = new DriftPose(); c.kind = kind; c.reset(0, 0, 0, 0); c.u = 25; c.gear = 3; let k = 0; for (let i = 0; i < n; i++) { c.step(1 / 240, inp, null); if (i % 4 === 0) { const q = d.update(c, 1 / 60, off); assert.ok(Number.isFinite(q) && Math.abs(q) <= 1); if (Math.abs(q) > Math.abs(k)) k = q; } } return k; };
for (const k of ['horse', 'runner', 'classic', 'sled']) {
  const L = run(k, { steer: -0.8, gas: 1, brake: 1 }), R = run(k, { steer: 0.8, gas: 1, brake: 1 }), T = run(k, { steer: 0.6, gas: 0.6, brake: 0 });
  assert.ok(L > 0.8 && R < -0.8 && Math.abs(L + R) < 0.05, `${k} ${L} ${R}`); assert.ok(Math.abs(T) < 0.1, `${k} 그냥 돌기 ${T}`); assert.equal(run(k, { steer: 0.8, gas: 1, brake: 1 }, true), 0);
}
console.log('드리프트 자세 테스트 통과');
