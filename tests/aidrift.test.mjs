// (v0.215 사용자가 고른 7번) AI가 코너에서 가끔 드리프트: 늘 하게 해 두고 혼자 한 바퀴 — 여러 번 미끄러지고, 난간에 안 박고, 한 바퀴가 많이 안 느려짐. 옆에 차가 있으면 안 함
import assert from 'node:assert/strict';
import { MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Car } from '../js/car.js';
import { racingLine, speedPlan, Driver, AI } from '../js/ai.js';

const tr = makeTrack(MAPS.winter), T = buildTerrain(tr, tr.terrainOpts || undefined); tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 240, s0 = AI.drift.p;
function lap(p, kind, mate = false) {
  AI.drift.p = p; const c = new Car(), q = tr.start ? tr.start() : { x: tr.x[0], y: tr.y[0], z: tr.z[0], heading: 0 }; c.kind = kind; c.reset(q.x, q.y, q.heading, q.z); c.step(0, { steer: 0, gas: 0, brake: 0 }, tr); c.autoReturn = c.abs = true;
  const o = new Car(); o.gone = !mate; const d = new Driver(c, tr, line, plan, { seed: 1 }); d.setLevel('normal'); let n = 0, on = false, touch = 0, deg = 0, t = 0, dist = 0;
  for (; t < 160 && dist < tr.length; t += dt) {
    if (mate) { o.trackS = c.trackS - 5; o.trackD = -c.trackD; o.x = c.x - 5; o.y = c.y; o.z = c.z; o.u = c.u; }
    const a = c.trackS; c.step(dt, d.control(0, mate ? [c, o] : [c]), tr); let m = c.trackS - a; m -= Math.round(m / tr.length) * tr.length; dist += m;
    if (c.hb && !on) n++; on = c.hb; if (c.hb) deg = Math.max(deg, Math.abs(Math.atan2(c.v, c.u)) * 57.3); if (c.touched) touch++;
  }
  return { n, t, touch, deg };
}
for (const kind of ['sport', 'classic', 'horse', 'runner', 'sled', 'rc', 'bike', 'bit']) {
  const a = lap(0, kind), b = lap(1, kind); console.log(kind, `드리프트 ${b.n}번 · ${b.deg.toFixed(0)}° · 닿음 ${b.touch} · 한 바퀴 ${a.t.toFixed(1)} → ${b.t.toFixed(1)}초`);
  assert.equal(a.n, 0); assert.ok(b.n >= 4 && b.deg > 15 && b.deg < 45, `${kind} 드리프트`); assert.equal(b.touch, 0, `${kind} 난간에 안 닿음`); assert.ok(b.t < a.t * 1.06, `${kind} 많이 안 느려짐`);
}
assert.equal(lap(1, 'sport', true).n, 0, '옆에 차가 있으면 안 함');
AI.drift.p = s0; console.log('aidrift ok');
