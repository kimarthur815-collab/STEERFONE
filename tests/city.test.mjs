// (도시) 코스 모양 · 고가·터널 · 지름길(가드레일 구멍·길이·안 느려짐) · AI 한 바퀴 — node tests/city.test.mjs
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { buildObstacles } from '../js/obstacles.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { CITY, cityDef, cityAir, alleyAt } from '../js/city.js';
import { cityScene, packCity, unpackCity, PROPS } from '../js/env/cityplan.js';
import { run } from '../js/steps.js';
import { readFileSync } from 'node:fs';
import { ZONES, LAP, zoneAt, airAt } from '../js/env/cityzone.js';
import { SHAPES, shapeGeo } from '../js/env/cityshape.js';
import { reach, push, around, crashAngle } from '../js/env/citycam.js';
import { CityVis, packVis } from '../js/env/cityvis.js';
import { visKey } from '../tools/build.mjs';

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
// 5) 나는 썰매 (건물 없이 길만): 터널 안에서는 옆 벽을 못 넘고 천장에 안 닿음
for (const [s, st] of [[1960, 0.6], [2000, -0.7], [2080, -0.8], [2040, 0.9]]) {
  const c = mk('sled'); c.autoReturn = false; put(c, s); c.u = 40; c.boost.g = 1; let far = 0, up = 0; for (let t = 0; t < 3 && c.trackS < tr.tunnel[1]; t += dt) { c.step(dt, { steer: t > 0.6 ? st : 0, gas: 1, brake: 0, boost: true }, tr); if (c.sky > 0.05) far = Math.max(far, Math.abs(c.trackD)); up = Math.max(up, c.z); }
  assert.ok(far > 2 && far < tr.wallHalf + 0.6, `썰매 ${s} 옆 ${far.toFixed(1)}`); assert.ok(up <= CITY.roof - 2.9, `썰매 터널 ${up.toFixed(1)}`); console.log(`나는 썰매 ${s}m 터널에서 꺾음: 가장 옆 ${far.toFixed(1)}m`);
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
{ // 8) 길 밖 (v0.196): 고가 밑을 지나가도 위로 안 튀어 오름 · 터널 위는 땅 · 고가에서 떨어지고 복귀하면 떨어진 자리로 · 골목에서 뜬 썰매는 낮게 · 갓길도 포장
  const D = cityScene(tr); tr.obstacles = buildObstacles(tr, T, {}); for (const p of D.solids) tr.obstacles.add(p.x, p.y, p.r, p.z, p.h).it = p.it; tr.rails.reset();
  assert.equal(tr.obstacles.list.length - D.solids.length, 2, '고가 밑에 안 보이는 기둥이 없음 (출발 문 기둥 둘만)');
  const of = new Map(); for (const o of D.solids) if (o.it) of.set(o.it, (of.get(o.it) || []).concat(o)); // 부딪히는 기둥: 건물마다 있고, 건물 둘레 밖으로 안 나감
  for (const b of D.list) if (!b.geo && !b.still && !b.prop && b.k !== 'lamp' && b.z < CITY.street + 1) { assert.ok(of.has(b), `그냥 통과되는 건물 ${b.k}`); for (const o of of.get(b)) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) - o.r < Math.hypot(b.w, b.d) / 2 + 3, `안 보이는 벽 ${b.k}`); }
  const across = (k, s, d, at = 0) => { const i = Math.round(s / tr.seg), nx = -tr.ty[i], ny = tr.tx[i], x = tr.x[i] + nx * d + tr.tx[i] * at, y = tr.y[i] + ny * d + tr.ty[i] * at, h = Math.atan2(-ny, -nx), c = mk(k); c.autoReturn = false; c.reset(x, y, h, T.heightAt(x, y)); c.hint = i; c.goOut(tr.s[i], tr, false); c.tumble.v = [Math.cos(h) * 15, Math.sin(h) * 15, 0]; let hi = 0, lo = 99, end = d; for (let t = 0; t < 2.2; t += dt) { c.step(dt, { steer: 0, gas: 0.5, brake: 0 }, tr); hi = Math.max(hi, c.z); lo = Math.min(lo, c.z); end = (c.x - tr.x[i]) * nx + (c.y - tr.y[i]) * ny; } return { hi, lo, end }; };
  for (const k of ['sport', 'horse', 'sled']) for (const s of [1380, 1422]) { const r = across(k, s, 25, -10); assert.ok(r.hi < CITY.street + 1 && r.end < 0, `고가 밑 ${k} ${s} ${JSON.stringify(r)}`); }
  for (const k of ['sport', 'horse', 'sled']) { const r = across(k, 2040, 22); assert.ok(r.lo > CITY.street - 1 && r.hi < CITY.street + 1 && r.end < 0, `터널 위 ${k} ${JSON.stringify(r)}`); }
  const fall = (k, at, e) => { tr.rails.reset(); const c = mk(k); c.autoReturn = false; put(c, at, e * 2); c.heading += e * 0.75; c.u = 45; for (let t = 0; t < 6; t += dt) c.step(dt, { steer: t < 0.6 ? -e * 0.3 : 0, gas: t < 1.2 ? 1 : 0, brake: 0 }, tr); return c; };
  for (const k of ['sport', 'horse', 'sled']) for (const [at, e] of [[1500, 1], [1300, 1], [1100, -1]]) { const c = fall(k, at, e); assert.ok((c.out || c.fell) && c.z < CITY.street + 2, `고가에서 떨어짐 ${k} ${at}`); c.resetToTrack(tr); assert.ok(Math.abs(c.trackS - at - 7) < 20 && c.z > 20 && !c.out && !c.fell, `복귀 ${k} ${c.trackS}`); }
  for (const wait of [1, 13]) { tr.rails.reset(); const c = mk('sport'), i = Math.round(200 / tr.seg); c.autoReturn = false; c.reset(tr.x[i], tr.y[i], Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i] + 1.5); c.hint = i; c.goOut(1506, tr, false); for (let t = 0; t < 1.6; t += dt) c.step(dt, { steer: 0, gas: 0, brake: 1 }, tr); assert.ok(!c.out && c.fell, '밑의 큰길에 떨어져 그대로 달림'); for (let t = 0; t < wait; t += dt) c.step(dt, { steer: 0, gas: 0, brake: 0 }, tr); c.resetToTrack(tr); assert.ok(wait < 12 ? c.z > 30 && Math.abs(c.trackS - 1506) < 5 : c.z < 12 && c.trackS < 260, `밑의 길에서 복귀 ${wait} ${c.trackS}`); }
  { const P = CITY.alley.path, c = mk('sled'); c.autoReturn = false; tr.rails.reset(); c.reset(P[0][0], P[0][1] - 4, Math.PI / 2, 10); c.hint = tr.closest(P[0][0], P[0][1], -1, 10, {}).i; c.u = 26; c.boost.g = 1; let hi = 0, air = 0;
    for (let t = 0; t < 7 && c.y < 262; t += dt) { const a = alleyAt(c.x, c.y), k = P.findIndex((p, i) => i && p[1] > c.y + 10), q = P[k < 0 ? P.length - 1 : k], g = P[(k < 0 ? P.length - 1 : k) - 1], m = Math.min(1, (c.y + 14 - g[1]) / (q[1] - g[1])), h = Math.atan2(14, g[0] + (q[0] - g[0]) * m - c.x), e = Math.atan2(Math.sin(h - c.heading), Math.cos(h - c.heading)); c.step(dt, { steer: Math.max(-1, Math.min(1, -2.4 * e)) + 0.25 * Math.sin(t * 3), gas: 1, brake: 0, boost: a.s > 26 && a.s < 66 }, tr); hi = Math.max(hi, c.z); if (c.sky > 0) air += dt; }
    assert.ok(air > 1 && hi < CITY.street + 4.6, `골목 썰매 ${hi} ${air}`); console.log(`골목에서 뜬 썰매: 가장 높이 ${(hi - CITY.street).toFixed(1)}m`); }
  { // (v0.235 사용자 "루돌프 날기로 도시 가드레일 못넘는 거 고쳐줘") 난간을 넘어감: 큰길·고가 양쪽. 난간은 멀쩡, 건물 속으로 안 들어감, 안 튀고 안 닳음. 고가에서 날아 내려가면 R은 고가로, 땅에서는 고가 위로 안 올려놓음
    const nb = () => [...tr.rails.broken[0], ...tr.rails.broken[1]].filter(Boolean).length; let over = 0, n = 0, wild = 0, down = 0; tr.rails.reset(); tr.air = cityAir(D.air); assert.ok(D.air.length > 3000 && D.air.length < 12000 && D.air.every(Number.isFinite)); const nb0 = nb(); // (골목 두 끝은 처음부터 트여 있음)
    for (const [s, e] of [[60, 1], [60, -1], [250, 1], [330, -1], [440, 1], [620, -1], [780, -1], [900, 1], [1050, 1], [1050, -1], [1400, 1], [1500, 1], [1480, -1], [1740, 1], [1800, 1], [2300, 1], [2330, -1], [2420, 1]]) {
      tr.rails.reset(); const c = mk('sled'); c.autoReturn = false; put(c, s); c.u = 30; c.gear = 4; c.boost.g = 1; let far = 0, t = 0, in_ = 0, hp = 100, pz = c.z, px = c.x, py = c.y; const high = tr.z[c.hint] > 20;
      for (; t < 9 && (t < 3 || c.skyT > 0); t += dt) { const j = Math.max(0, c.hint), an = Math.max(-0.45, Math.min(0.45, ((t < 0.6 ? 0 : e * (tr.wallHalf + 5)) - c.trackD) * 0.06)), dh = Math.atan2(tr.ty[j], tr.tx[j]) + an - c.heading; c.step(dt, { steer: Math.max(-1, Math.min(1, -3 * Math.atan2(Math.sin(dh), Math.cos(dh)))), gas: 0.6, brake: 0, boost: t < 2.6 }, tr); if (!(c.skyT > 0)) break; hp = c.dmg.hp; far = Math.max(far, e * c.trackD); wild = Math.max(wild, Math.abs(c.z - pz), Math.hypot(c.x - px, c.y - py) - c.speed * dt); pz = c.z; px = c.x; py = c.y; for (const o of [...tr.obstacles.near(c.x, c.y, 0.3), ...tr.air.near(c.x, c.y, 0.3)]) if (o.r > 0.3 && o.z < c.z && o.z + o.h > c.z) in_++; }
      n++; if (far > tr.wallHalf + 1.5) over++; else console.log('못 넘음', s, e, far.toFixed(1)); assert.equal(in_, 0, `건물 속 ${s} ${e}`); assert.equal(hp, 100, `나는 동안 닳음 ${s}`); assert.equal(nb(), nb0, `난간 부서짐 ${s}`); assert.ok(t < 8.8, `안 내려옴 ${s}`);
      if (high) { for (let k = 0; k < 1; k += dt) c.step(dt, { steer: 0, gas: 0, brake: 1 }, tr); if (c.z > CITY.street + 2) { assert.ok(!c.out, `고가 옆에 걸림 ${s}`); continue; } down++; c.resetToTrack(tr); assert.ok(c.z > 20 && Math.abs(c.trackS - s) < 160, `복귀 ${s} → ${c.trackS} ${c.z}`); }
    }
    assert.equal(over, n); assert.ok(down >= 2, `고가에서 내려감 ${down}`); assert.ok(wild < 0.35, `튐 ${wild}`); console.log(`나는 썰매 난간 넘기 ${over}/${n} · 한 스텝에 가장 크게 움직임 ${wild.toFixed(2)}m`);
    // (v0.236) 끌려오는 썰매: 고가 밑을 지나가도 고가 위로 안 올라붙고, 벽에 박아도 벽을 뚫고 나갔다가 옮겨지지 않음 (줄이 하늘로 서던 것)
    let tz = 0, tj = 0; for (const [s, e, back] of [[1500, 1, 2.4], [1466, 1, 2.4], [1622, 1, 2], [1388, -1, 9], [250, 1, 9], [1960, -1, 2.4], [2064, 1, 2.4]]) {
      tr.rails.reset(); const c = mk('sled'); c.autoReturn = false; put(c, s); c.u = 30; c.gear = 4; c.boost.g = 1; let P = null;
      for (let t = 0; t < 7; t += dt) { const i = Math.max(0, c.hint), h = Math.atan2(tr.ty[i], tr.tx[i]), want = t < 0.6 ? 0 : t < back ? e * (tr.wallHalf + 5) : 0, an = Math.max(-0.45, Math.min(0.45, (want - c.trackD) * 0.06)), dh = Math.atan2(Math.sin(h + an - c.heading), Math.cos(h + an - c.heading)); c.step(dt, { steer: Math.max(-1, Math.min(1, -3 * dh)), gas: 1, brake: 0, boost: t < 3.4 }, tr); const w = c.tow; if (P) tj = Math.max(tj, Math.hypot(w.x - P[0], w.y - P[1], w.z - P[2])); P = [w.x, w.y, w.z]; tz = Math.max(tz, Math.abs(w.z - c.z)); }
    } assert.ok(tz < 4 && tj < 0.7, `끌려오는 썰매 높이 차 ${tz} · 튐 ${tj}`); console.log(`끌려오는 썰매: 루돌프와 높이 차 ${tz.toFixed(1)}m까지 · 한 스텝에 ${tj.toFixed(2)}m까지`);
    for (const k of ['sport', 'sled']) { const i = Math.round(60 / tr.seg), c = mk(k); c.autoReturn = false; c.reset(-118, 60, 0, T.heightAt(-118, 60)); c.hint = i; c.goOut(60, tr, false); for (let t = 0; t < 0.5; t += dt) c.step(dt, { steer: 0, gas: 0, brake: 1 }, tr); c.resetToTrack(tr); assert.ok(c.z < CITY.street + 3, `땅에서 R: 고가로 안 올라감 ${k} ${c.z}`); }
  }
  assert.equal(tr.surface(5.4, 0), 0);
  // 카메라 (v0.197): 길 위에선 안 당겨짐 · 빌딩 쪽으로는 벽 앞에서 막힘 · 빌딩에 박으면 사고 카메라가 빌딩 밖
  for (let i = 0; i < N; i += 3) assert.equal(reach(tr.obstacles, [tr.x[i], tr.y[i], tr.z[i] + 1], [tr.x[i] - tr.tx[i] * 6.4, tr.y[i] - tr.ty[i] * 6.4, tr.z[i] + 3]), 1, `길 위 카메라 ${i}`);
  let hit = 0, out = 0, turn = 0; const W0 = D.solids.filter((o) => o.it && o.it.k !== 'lamp' && o.it.k !== 'pier' && o.z < CITY.street + 1); for (let k = 0; k < W0.length; k += 97) { const o = W0[k], h = Math.atan2(o.y - o.it.y, o.x - o.it.x), c = [o.x + Math.cos(h) * (o.r + 2.4), o.y + Math.sin(h) * (o.r + 2.4), 10.7], see = (a) => reach(tr.obstacles, c, [c[0] + Math.cos(h + a) * 7.2, c[1] + Math.sin(h + a) * 7.2, 11.7]), A = crashAngle(see, 1, 1.9, 0.75, 0); hit++; if (see(Math.PI) < 0.6 && see(A.from) > 0.5 && see(A.from + A.turn) > 0.5) out++;
    const w = around(tr.obstacles, c, -Math.cos(h) * 4, -Math.sin(h) * 4, 12, 0); if (Math.abs(w) > 0.5) turn++; }
  { const O = new tr.obstacles.constructor(); O.add(0, 0, 3, 0, 10).it = { k: 'x' }; assert.ok(push(O, [2.6, 0, 5])[0] > 3.2 && push(O, [1, 0, 5])[0] === 1 && push(O, [2.6, 0, 12])[0] === 2.6, '살짝 묻힌 카메라만 옆으로 밀려남'); assert.ok(reach(O, [6, 0, 5], [0, 0, 5]) < 0.5 && reach(O, [6, 0, 5], [6, 6, 5]) === 1); } // (차는 벽을 보고 섬: 각 0 = 차 뒤 = 벽 반대쪽)
  assert.ok(hit > 100 && out / hit > 0.85, `사고 카메라 ${out}/${hit}`); assert.ok(turn / hit > 0.97, `사람 보는 카메라가 벽을 돌아감 ${turn}/${hit}`); // (둥근 관이 모인 건물의 좁은 틈에선 사방이 막힘)
}
{ // 12) 자리마다 보이는 것 표 (v0.212): 지금 건물 자리로 만든 것 · 풀면 그대로 · 길가 가까이 있는 건 빠짐없이 · 표가 없는 자리면 다 그림
  const V = JSON.parse(readFileSync(new URL('../tools/city-vis.json', import.meta.url), 'utf8')), D = cityScene(tr); assert.equal(V.key, visKey(D.list), '건물 자리가 바뀌었으면 python3 tools/city-vis.py 로 표를 다시 만들 것');
  const vis = new CityVis(packVis(V), tr), raw = V.see.map((s) => Buffer.from(s, 'base64')), has = (b, i) => !!((b[i >> 3] >> (i & 7)) & 1), n = D.list.length, C = V.cells; assert.equal(V.n, n); assert.equal(C, Math.ceil(tr.length / V.cell));
  for (const c of [0, 1, 77, C - 1]) for (let i = 0; i < n; i++) assert.equal(has(vis.low[c], i), [c - 1, c, c + 1].some((k) => has(raw[(k + C) % C], i)), `${c} ${i}`);
  let sum = 0, miss = []; for (let s = 4; s < tr.length; s += 8) { const i = Math.round(s / tr.seg) % N, B = vis.at(tr.x[i], tr.y[i], tr.z[i] + 2.4); assert.ok(B, `${s}m에 표가 없음`); for (let k = 0; k < n; k++) if (has(B, k)) sum++;
    D.list.forEach((b, k) => { if (!['lamp', 'cone', 'barrel', 'crate'].includes(b.k)) return; const dx = b.x - tr.x[i], dy = b.y - tr.y[i], f = dx * tr.tx[i] + dy * tr.ty[i], l = Math.abs(-dx * tr.ty[i] + dy * tr.tx[i]); if (f > 0 && f < 24 && l < tr.wallHalf + 1 && Math.abs(b.z - tr.z[i]) < 1.5 && !has(B, k)) miss.push([s, b.k, k]); }); }
  assert.deepEqual(miss, []); const mean = sum / Math.ceil((tr.length - 4) / 8); assert.ok(mean > 60 && mean < 420, `${mean}`);
  assert.equal(vis.at(tr.x[0], tr.y[0], tr.z[0] + 30), null); assert.equal(vis.at(tr.x[0] + 60 * tr.ty[0], tr.y[0] - 60 * tr.tx[0], tr.z[0] + 2), null); const A = CITY.alley.path[2]; assert.ok(vis.at(A[0], A[1], CITY.street + 2));
  console.log(`보이는 것 표: ${C}칸 + 골목 ${V.alley}칸 · 자리마다 ${n}개 가운데 ${mean.toFixed(0)}개`);
}
{ // 13) 가게가 있는 모양은 가게 면을 따로 떼어 그림 (v0.212, js/env/cityglass.js only) → 자세함마다 가게 면과 나머지가 다 있어야 함. 부서지는 물건에는 가게 면이 없어야 함 (움직이는 건 한 조각만)
  let n = 0; for (const k of Object.keys(SHAPES)) { const S = [2, 1, 0].map((q) => { const G = shapeGeo(k, q); let shop = 0, rest = 0; for (let i = 0; i < G.I.length; i += 3) if (G.A[G.I[i] * 4 + 3] === 8) shop++; else rest++; return [shop, rest]; }); if (!S.some(([a]) => a)) continue; n++; assert.ok(!PROPS[k], k); for (const [a, b] of S) assert.ok(a && b, `${k} ${S}`); } assert.ok(n > 2);
}
// 미리 셈해 둔 파일(dist/city*.json)을 풀면 그 자리에서 셈한 것과 같나 (v0.204)
for (const top of [1, 2]) {
  const A = cityScene(tr, top), J = readFileSync(new URL(`../dist/city${top}.json`, import.meta.url), 'utf8'); { const { vis, ...rest } = JSON.parse(J); assert.ok(vis, '보이는 것 표가 없음'); assert.equal(JSON.stringify(rest), JSON.stringify(packCity(A)), `dist/city${top}.json이 옛것 → python3 tools/stamp.py`); }
  const B = run(unpackCity(JSON.parse(J), tr, top)); assert.equal(A.list.length, B.list.length); assert.equal(A.solids.length, B.solids.length);
  A.list.forEach((a, i) => { const b = B.list[i], { geo: ga, ...pa } = a, { geo: gb, ...pb } = b; assert.deepEqual(JSON.parse(JSON.stringify(pa)), pb); if (ga) ga.forEach((G, q) => (2 - q > top ? assert.equal(gb[q], null) : assert.deepEqual([G.P, G.N, G.A, G.I], [gb[q].P, gb[q].N, gb[q].A, gb[q].I]))); });
  A.solids.forEach((a, i) => { const b = B.solids[i]; for (const k of 'xyzrh') assert.ok(Math.abs(a[k] - b[k]) < 0.0006); assert.equal(a.it ? A.list.indexOf(a.it) : -1, b.it ? B.list.indexOf(b.it) : -1); });
  A.props.forEach((a, i) => assert.equal(A.list.indexOf(a), B.list.indexOf(B.props[i])));
}
console.log('도시 테스트 통과');
