// (v0.143) 겨울 산장: 코스 모양 · 땅 · 얼음길(접지·넓이·가드레일 없음) · 얼음에서 살살/세게 꺾기 · 썰매 기본 효과 · AI 한 바퀴 · 눈사람 — node tests/winter.test.mjs
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { WINTER, winterDef, winterBase, lakeDist } from '../js/winter.js';

const def = winterDef(), tr = new Track(def), T = buildTerrain(tr, tr.terrainOpts), N = tr.count, dt = 1 / 240;
tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), mk = (k) => { const c = new Car(); c.kind = k; return c; };
const put = (c, s, kmh, d = 0) => { const i = ((Math.round(s / tr.seg) % N) + N) % N; c.reset(tr.x[i] - tr.ty[i] * d, tr.y[i] + tr.tx[i] * d, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.u = kmh / 3.6; c.gear = 4; };
{ // 1) 코스
  assert.ok(tr.winter && tr.length > 2000 && tr.length < 2400); let mr = 1e9, g = 0, w = -9;
  for (let i = 0; i < N; i++) { const a = (i - 6 + N) % N, b = (i + 6) % N, q = Math.abs(Math.atan2(tr.tx[a] * tr.ty[b] - tr.ty[a] * tr.tx[b], tr.tx[a] * tr.tx[b] + tr.ty[a] * tr.ty[b])); if (q > 1e-6) mr = Math.min(mr, (12 * tr.seg) / q); g = Math.max(g, Math.abs(tr.gz[i])); w = Math.max(w, T.heightAt(tr.x[i], tr.y[i]) - tr.z[i]); assert.equal(tr.bridge[i], 0); }
  assert.ok(mr > 24 && g < 0.14 && w < 0, `${mr} ${g} ${w}`); console.log(`겨울 산장 ${tr.length.toFixed(0)}m · 가장 급한 굽이 ${mr.toFixed(0)}m · 비탈 ${(g * 100).toFixed(0)}%`);
  // 트리를 빙 돎: 트리에서 본 길의 각이 180° 넘게 이어짐
  let turn = 0, last = null; for (let i = 0; i < N; i++) { const dx = tr.x[i] - WINTER.tree.x, dy = tr.y[i] - WINTER.tree.y; if (Math.hypot(dx, dy) > 48 || tr.s[i] > 600) { last = null; continue; } const a = Math.atan2(dy, dx); if (last !== null) turn += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; } assert.ok(turn > 3.6, `${turn}`);
}
{ // 2) 얼음길: 호수 위 250m 넘게, 넓고 가드레일 없음, 옆은 얼음
  const I = def.ice, m = Math.round((I.s0 + I.s1) / 2 / tr.seg); assert.ok(I.s1 - I.s0 > 250); assert.ok(tr.wide[m] > 5 && tr.gripAt(m) === WINTER.ice.grip && tr.gripAt(0) === 1);
  assert.equal(tr.surface(9, m), 0); assert.equal(tr.surface(9, 5), 1); assert.ok(tr.railGone(0, tr.s[m]) && tr.railGone(1, tr.s[m]));
  assert.equal(tr.ground.kindOf(WINTER.lake.x, WINTER.lake.y, 4), KIND.ice); assert.equal(tr.ground.kindOf(0, 60, 12), KIND.snow); assert.ok(Math.abs(winterBase(WINTER.lake.x, WINTER.lake.y) - WINTER.lake.z) < 0.01); assert.ok(lakeDist(0, 0) > 100);
}
{ // 3) 얼음에서: 살짝 꺾으면 버티고, 끝까지 꺾으면 미끄러지고, 브레이크는 두 배쯤 길게 · 썰매는 그대로
  const I = def.ice, go = (kind, steer, brake, ice) => { const c = mk(kind); c.abs = false; const s0 = ice ? I.s0 + 40 : 700; put(c, s0, 90); const x0 = c.x, y0 = c.y; let slip = 0, t = 0; for (; t < (brake ? 12 : 1.6); t += dt) { c.step(dt, { steer, gas: brake ? 0 : 0.6, brake }, tr); if (brake && c.u < 0.3) break; slip = Math.max(slip, Math.abs(Math.atan2(c.v, c.u))); } return { slip: slip * 57.3, d: Math.hypot(c.x - x0, c.y - y0) }; };
  const a = go('sport', 0.3, 0, true), b = go('sport', 1, 0, true), s = go('sled', 1, 0, true), B = go('sport', 0, 1, true), B0 = go('sport', 0, 1, false), S = go('sled', 0, 1, true);
  console.log(`얼음 90km/h: 살짝 ${a.slip.toFixed(1)}° · 끝까지 ${b.slip.toFixed(1)}° · 썰매 ${s.slip.toFixed(1)}° · 서는 거리 ${B.d.toFixed(0)}m (맨길 ${B0.d.toFixed(0)}m, 썰매 ${S.d.toFixed(0)}m)`);
  assert.ok(a.slip < 7 && b.slip > a.slip * 1.5 && B.d > B0.d * 1.5 && B.d < B0.d * 2.6 && S.d < B.d * 0.75);
}
// 4) AI 한 바퀴 (탈것마다, 밖으로 잘 안 나감)
for (const k of ['sport', 'horse', 'runner', 'rc', 'sled', 'classic']) {
  const c = mk(k), dr = new Driver(c, tr, line, plan, { level: 'hard' }); put(c, tr.length - 20, 0); c.gear = 1; let t = 0, ok = false, out = 0; for (; t < 150; t += dt) { c.step(dt, dr.control(0, []), tr); dr.watchdog(dt, t); if (c.out) out += dt; if (t > 20 && c.trackS < 30) { ok = true; break; } }
  console.log(`AI ${k} 한 바퀴 ${t.toFixed(1)}초 · 밖 ${out.toFixed(1)}초`); assert.ok(ok && out < 3, k);
}
console.log('겨울 산장 테스트 통과');
