// (v0.207 사용자 "6.해") 지름길: AI가 가끔 가고(안 걸리고 도로로 돌아옴), 사막·도시 이득이 비슷함 — node tests/aicut.test.mjs
import './_seed.mjs';
import assert from 'node:assert/strict';
import { MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Car } from '../js/car.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { buildObstacles } from '../js/obstacles.js';
import { racingLine, speedPlan, Driver, AI, cutPaths } from '../js/ai.js';
import { desertProps, PROP_SIZE } from '../js/desert.js';
import { cityScene } from '../js/env/cityplan.js';

const dt = 1 / 240, KINDS = ['sport', 'classic', 'horse', 'rc', 'runner', 'sled', 'bike', 'bit'], W = { desert: [150, 680], city: [480, 1000] }, gain = {};
for (const id of ['desert', 'city']) {
  const tr = makeTrack(MAPS[id]), T = buildTerrain(tr, tr.terrainOpts || undefined); tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T); tr.obstacles = buildObstacles(tr, T, {});
  if (id === 'desert') for (const p of desertProps(tr, (x, y) => Math.abs(tr.closest(x, y).d), T.heightAt)) { const S = PROP_SIZE[p.kind]; if (S.solid) tr.obstacles.add(p.x, p.y, S.r * S.h * p.s, T.heightAt(p.x, p.y) - 0.5, S.h * p.s + 0.5); }
  else for (const p of cityScene(tr).solids) tr.obstacles.add(p.x, p.y, p.r, p.z, p.h);
  const line = racingLine(tr), plan = speedPlan(tr, line), [from, to] = W[id];
  const run = (kind, level, cut) => { // from → to: 걸린 초
    tr.rails.reset(); const c = new Car(), i = Math.round(from / tr.seg); c.kind = kind; c.abs = c.autoReturn = true; c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.step(0, { steer: 0, gas: 0, brake: 0 }, tr); c.u = plan[i] * 0.9; c.gear = 4;
    const d = new Driver(c, tr, line, plan); d.setLevel(level, { cut }); d.personal = 1; let was = false, off = 0;
    for (let t = 0; t < 45; t += dt) { c.step(dt, d.control(0, [c]), tr); d.watchdog(dt, t); was ||= !!d.cut; if (c.out) off += dt; if (Math.abs(c.trackS - to) < 4 && Math.abs(c.trackD) < 6 && !c.out) return { t, was, off, hp: c.dmg.hp, tp: c.teleported || 0, ar: c.autoReturn, cut: d.cut }; }
    return { t: 99, was, off, x: c.x, y: c.y };
  };
  gain[id] = [];
  for (const kind of KINDS) for (const level of ['easy', 'normal', 'hard']) {
    const road = run(kind, level, 0), r = run(kind, level, 1), g = road.t - r.t; gain[id].push(g);
    assert.ok(!road.was && road.off === 0 && r.was && r.off > 2, `${id} ${kind}: 지름길로 감`);
    assert.ok(r.t < 30 && r.hp > 99 && r.tp === 0, `${id} ${kind} ${level}: 안 부딪히고 안 걸림 (${r.t.toFixed(1)}초, 내구도 ${r.hp}, 복귀 ${r.tp})`);
    assert.ok(r.ar === true && r.cut === null, '도로로 오면 예전대로');
    assert.ok(g > 0.3 && g < 3.4, `${id} ${kind} ${level}: 이득 ${g.toFixed(1)}초`);
  }
  const G = gain[id], m = G.reduce((a, b) => a + b, 0) / G.length; gain[id] = m; console.log(`  ${id}: 지름길 이득 평균 ${m.toFixed(1)}초 (${Math.min(...G).toFixed(1)}~${Math.max(...G).toFixed(1)})`);
  // 가끔: 확률만큼만, 한 번 지날 때 한 번만 정함
  let n = 0; const c = new Car(); c.meta = { id: 'a0' }; const d = new Driver(c, tr, line, plan), p = cutPaths(tr)[0]; d.setLevel('normal', { cut: AI.cut });
  for (let k = 0; k < 3000; k++) { c.trackS = p.s0 - 30; d._short([], 30, 0.9, 0); c.trackS = p.s0 - 5; c.u = 30; for (let q = 0; q < 5; q++) { if (d._short([], 30, 0.9, 0)) { n++; break; } } d.cut = null; c.autoReturn = true; }
  assert.ok(Math.abs(n / 3000 - AI.cut) < 0.03, `가끔 ${n / 3000}`);
  d.setLevel('normal', { fit: true, cut: 1 }); for (const [gap, go] of [[-60, false], [-10, true], [200, true]]) { c.trackS = p.s0 - 30; d._short([], 30, 0.9, gap); c.trackS = p.s0 - 5; assert.equal(!!d._short([], 30, 0.9, gap), go, `맞춤: ${gap}m`); d.cut = null; c.autoReturn = true; } // 이미 멀리 앞선 AI는 안 감
}
assert.ok(Math.abs(gain.desert - gain.city) < 0.8, `두 지름길 이득이 비슷함 ${JSON.stringify(gain)}`);
for (const id of ['coast', 'winter']) assert.equal(makeTrack(MAPS[id]).cuts, null, '지름길 없는 맵은 그대로');
console.log('aicut ok');
