// (도시) 코스 모양 · 고가·터널 · 지름길(가드레일 구멍·길이·안 느려짐) · AI 한 바퀴 — node tests/city.test.mjs
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { CITY, cityDef, alleyAt } from '../js/city.js';
import { cityScene, PROPS } from '../js/env/cityplan.js';
import { ZONES, LAP, zoneAt, airAt } from '../js/env/cityzone.js';
import { SHAPES, shapeGeo } from '../js/env/cityshape.js';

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
// 5) 나는 썰매는 빌딩 쪽으로 못 나가고(길 위에서만) 터널 천장에 안 닿음
for (const [s, st] of [[300, 0.5], [1100, -0.6], [1700, 0.6], [2000, 0.4]]) {
  const c = mk('sled'); put(c, s); c.u = 40; c.boost.g = 1; let far = 0, up = 0; for (let t = 0; t < 4; t += dt) { c.step(dt, { steer: t > 0.6 ? st : 0, gas: 1, brake: 0, boost: true }, tr); if (c.sky > 0.05) far = Math.max(far, Math.abs(c.trackD)); if (c.trackS > tr.tunnel[0] && c.trackS < tr.tunnel[1]) up = Math.max(up, c.z); }
  assert.ok(far < tr.wallHalf + 0.6, `썰매 ${s} 옆 ${far.toFixed(1)}`); assert.ok(up <= CITY.roof - 2.9, `썰매 터널 ${up.toFixed(1)}`); console.log(`나는 썰매 ${s}m에서 꺾음: 가장 옆 ${far.toFixed(1)}m`);
}
{ // 6) 구역: 코스 길이·고가·터널과 맞음, 이어짐
  assert.ok(Math.abs(LAP - tr.length) < 1); const Z = (id) => ZONES.find((z) => z.id === id); assert.ok(Math.abs(Z('tunnel').s - tr.tunnel[0]) < 6 && Math.abs(Z('exit').s - tr.tunnel[1]) < 6); assert.ok(ZONES.every((z, i) => !i || z.s > ZONES[i - 1].s)); for (const z of ZONES) assert.equal(ZONES[zoneAt(z.cap[0])].id, z.id, '비침 찍는 자리'); assert.ok(ZONES.every((z) => z.art.every((k) => SHAPES[k])));
  let j = 0, was = null; for (let s = 0; s <= LAP; s += 1) { const a = airAt(s).flat().slice(); if (was) j = Math.max(j, ...a.map((x, i) => Math.abs(x - was[i]))); was = a; } assert.ok(j < 0.006, `공기 색 튐 ${j}`);
}
{ // 7) 자리 계획: 부딪히는 자리가 길 안에 없음 · 물건은 제자리 · 모양 수치가 멀쩡함
  const D = cityScene(tr); for (const o of D.solids) for (let i = 0; i < N; i += 2) if (tr.z[i] + 1 > o.z && tr.z[i] < o.z + o.h) assert.ok(Math.hypot(tr.x[i] - o.x, tr.y[i] - o.y) > tr.wallHalf + o.r - 0.05, `길 안의 ${o.it && o.it.k} ${o.x.toFixed(0)}, ${o.y.toFixed(0)}`);
  const P = CITY.alley.path; for (const o of D.solids) if (o.z < CITY.street + 3) for (let k = 0; k < P.length - 1; k++) for (let t = 0; t <= 1; t += 0.02) assert.ok(Math.hypot(P[k][0] + (P[k + 1][0] - P[k][0]) * t - o.x, P[k][1] + (P[k + 1][1] - P[k][1]) * t - o.y) > o.r + 2.2, '골목 막힘');
  for (const p of D.props) assert.ok(PROPS[p.k] && Number.isFinite(p.x + p.y + p.z), p.k); for (const b of D.list) if (!b.geo) assert.ok(SHAPES[b.k] && b.w > 0 && b.h > 0 && b.hue >= 0 && Number.isFinite(b.x + b.y + b.z + b.a), b.k);
  for (const k of Object.keys(SHAPES)) for (const q of [2, 1, 0]) { const G = shapeGeo(k, q); assert.ok(G.tris > 0 && G.P.every(Number.isFinite) && G.N.every(Number.isFinite) && G.A.every(Number.isFinite), `${k} ${q}`); }
  console.log(`건물·네온 ${D.list.length} · 부딪히는 자리 ${D.solids.length} · 간판 ${D.signs.length} · 부서지는 물건 ${D.props.length} · 전광판 ${D.ads.length}`);
}
console.log('도시 테스트 통과');
