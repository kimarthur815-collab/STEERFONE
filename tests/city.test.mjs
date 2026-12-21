// (도시) 코스 모양 · 고가·터널 · 지름길(가드레일 구멍·길이·안 느려짐) · AI 한 바퀴 — node tests/city.test.mjs
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { CITY, cityDef, alleyAt } from '../js/city.js';

const def = cityDef(), tr = new Track(def), T = buildTerrain(tr, tr.terrainOpts), N = tr.count, dt = 1 / 240;
tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), mk = (k) => { const c = new Car(); c.kind = k; return c; };
const put = (c, s, d = 0) => { const i = ((Math.round(s / tr.seg) % N) + N) % N; c.reset(tr.x[i] - tr.ty[i] * d, tr.y[i] + tr.tx[i] * d, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.gear = 1; };
{ // 1) 코스: 길이 · 굽이 · 비탈 · 도로가 땅에 안 묻힘
  assert.ok(tr.city && tr.length > 2300 && tr.length < 2700); let mr = 1e9, g = 0, w = -9;
  for (let i = 0; i < N; i++) { const a = (i - 6 + N) % N, b = (i + 6) % N, q = Math.abs(Math.atan2(tr.tx[a] * tr.ty[b] - tr.ty[a] * tr.tx[b], tr.tx[a] * tr.tx[b] + tr.ty[a] * tr.ty[b])); if (q > 1e-6) mr = Math.min(mr, (12 * tr.seg) / q); g = Math.max(g, Math.abs(tr.gz[i])); if (!tr.bridge[i]) w = Math.max(w, T.heightAt(tr.x[i], tr.y[i]) - tr.z[i]); }
  assert.ok(mr > 30 && g < 0.11 && w < 0, `${mr} ${g} ${w}`); console.log(`도시 ${tr.length.toFixed(0)}m · 가장 급한 굽이 ${mr.toFixed(0)}m · 비탈 ${(g * 100).toFixed(0)}%`);
}
{ // 2) 고가는 큰길 위를 20m 넘게 떠서 건너고, 큰길 자체는 다리가 아님 · 터널은 땅속
  let cross = 0; for (let i = 0; i < N; i++) if (tr.bridge[i]) for (let j = 0; j < N; j += 2) if (!tr.bridge[j] && Math.hypot(tr.x[i] - tr.x[j], tr.y[i] - tr.y[j]) < 3) cross = Math.max(cross, tr.z[i] - tr.z[j]);
  assert.ok(cross > 18, `${cross}`); assert.equal(tr.bridge[0], 0); const [a, b] = tr.tunnel; assert.ok(b - a > 200);
  for (let i = 0; i < N; i++) if (tr.s[i] > a && tr.s[i] < b) assert.ok(CITY.roof - tr.z[i] > 5.5); console.log(`고가 ${(def.decks[0][1] - def.decks[0][0]).toFixed(0)}m · 큰길 위 ${cross.toFixed(0)}m · 터널 ${(b - a).toFixed(0)}m`);
}
{ // 3) 지름길: 왼쪽 가드레일만 끊김, 짧음, 맨길과 같은 땅
  assert.equal(tr.railGaps.length, 2); const [A, B] = tr.railGaps, L = CITY.alley.path, len = L.reduce((q, p, i) => (i ? q + Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0), 0);
  for (const g of tr.railGaps) assert.ok(tr.railGone(0, (g.s0 + g.s1) / 2) && !tr.railGone(1, (g.s0 + g.s1) / 2)); const road = (B.s0 + B.s1 - A.s0 - A.s1) / 2; assert.ok(len < road * 0.8, `${len} ${road}`); assert.equal(tr.ground.kindOf(349, 160, 10), KIND.road); assert.ok(alleyAt(349, 200).d < 1);
  console.log(`지름길 ${len.toFixed(0)}m (길로는 ${road.toFixed(0)}m)`);
}
// 4) AI 한 바퀴 (탈것마다, 밖으로 잘 안 나감)
for (const k of ['sport', 'classic', 'horse', 'runner', 'rc', 'sled', 'bike', 'bit']) {
  const c = mk(k), dr = new Driver(c, tr, line, plan, { level: 'hard' }); put(c, tr.length - 20); let t = 0, ok = false, out = 0; for (; t < 170; t += dt) { c.step(dt, dr.control(0, []), tr); dr.watchdog(dt, t); if (c.out) out += dt; if (t > 20 && c.trackS < 30) { ok = true; break; } }
  console.log(`AI ${k} 한 바퀴 ${t.toFixed(1)}초 · 밖 ${out.toFixed(1)}초`); assert.ok(ok && out < 3, k);
}
console.log('도시 테스트 통과');
