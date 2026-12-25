// (네모 세상) 코스 모양 · 스테이지와 빛 · 물건 자리 · 동전·발판·문 · 부서지는 물건과 비키는 사람 · AI 한 바퀴 — node tests/block.test.mjs
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Obstacles } from '../js/obstacles.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { BLOCK, STAGES, PONDS, blockDef, blockKind, stageAt } from '../js/block.js';
import { AIRS, airAt } from '../js/block/air.js';
import { MODELS } from '../js/block/models.js';
import { PAL, meshVox } from '../js/block/vox.js';
import { planOf } from '../js/block/plan.js';
import { BlockPlay, PLAY } from '../js/block/play.js';
import { BREAK, Smash } from '../js/block/smash.js';

const def = blockDef(), tr = new Track(def), T = buildTerrain(tr, tr.terrainOpts), N = tr.count, L = tr.length, dt = 1 / 240;
tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const put = (c, s, d = 0) => { const i = ((Math.round(s / tr.seg) % N) + N) % N; c.reset(tr.x[i] - tr.ty[i] * d, tr.y[i] + tr.tx[i] * d, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.trackD = d; c.gear = 1; return c; }, mk = (k) => { const c = new Car(); c.kind = k; return c; };
{ // 1) 코스: 길이 · 굽이 · 비탈 · 다른 길과 안 겹침 · 갓길도 포장
  let mr = 1e9, g = 0, near = 1e9; for (let i = 0; i < N; i++) { const a = (i - 6 + N) % N, b = (i + 6) % N, q = Math.abs(Math.atan2(tr.tx[a] * tr.ty[b] - tr.ty[a] * tr.tx[b], tr.tx[a] * tr.tx[b] + tr.ty[a] * tr.ty[b])); if (q > 1e-6) mr = Math.min(mr, (12 * tr.seg) / q); g = Math.max(g, Math.abs(tr.z[b] - tr.z[a]) / (12 * tr.seg)); }
  for (let i = 0; i < N; i += 6) for (let j = 0; j < N; j += 6) { const d = Math.abs(tr.s[i] - tr.s[j]), u = Math.min(d, L - d); if (u > 90) near = Math.min(near, Math.hypot(tr.x[i] - tr.x[j], tr.y[i] - tr.y[j])); }
  assert.ok(L > 3000 && L < 3300 && mr > 21 && g < 0.13 && near > 30, `${L} ${mr} ${g} ${near}`); assert.equal(tr.surface(tr.wallHalf - 0.2, 0), 0); console.log(`네모 세상 ${L.toFixed(0)}m · 가장 급한 굽이 ${mr.toFixed(0)}m · 비탈 ${(g * 100).toFixed(0)}% · 옆길까지 ${near.toFixed(0)}m`);
}
{ // 2) 스테이지 차례 · 빛이 문에서만 바뀌고 안 튐 · 땅 종류
  assert.equal(BLOCK.gates.length, STAGES); assert.equal(stageAt(0, L), 0); for (let k = 0; k < STAGES; k++) { assert.equal(stageAt(BLOCK.gates[k] + 2, L), k); assert.equal(stageAt(BLOCK.gates[k] - 2, L), (k + STAGES - 1) % STAGES); }
  let was = null, j = 0; const o = {}; for (let s = 0; s < L; s += 1) { const a = airAt(s, L, o), v = [...a.sun, ...a.sky, ...a.gnd, a.car, a.env, a.em, a.lamp]; assert.ok(v.every(Number.isFinite)); if (was) j = Math.max(j, ...v.map((x, i) => Math.abs(x - was[i]))); was = v; } assert.ok(j < 0.12, `빛이 튐 ${j}`); assert.equal(AIRS.length, STAGES);
  const kind = (s, d) => { const i = Math.round(s / tr.seg) % N, x = tr.x[i] - tr.ty[i] * d, y = tr.y[i] + tr.tx[i] * d; return blockKind(x, y, T.heightAt(x, y)); }; assert.deepEqual([kind(150, 30), kind(700, -30), kind(1380, 40), kind(1800, 24), kind(2700, 26)], [1, 2, 3, 6, 0]);
}
const P = planOf(tr, (x, y) => Math.max(0, T.heightAt(x, y)));
{ // 3) 물건: 길 안에 없음 · 모양이 멀쩡함 · 색 수 · 부서지는 것은 딱딱하지 않음
  const q = {}; for (const s of P.solids) { tr.closest(s.x, s.y, -1, null, q); assert.ok(!(Math.abs(q.d) - s.r < tr.wallHalf + 0.05 && s.z < q.z + 2 && s.z + s.h > q.z), `길 안의 기둥 ${s.x.toFixed(0)}, ${s.y.toFixed(0)}`); assert.ok([s.x, s.y, s.z, s.r, s.h].every(Number.isFinite)); }
  for (const it of P.items) { assert.ok(MODELS[it.m] && [it.x, it.y, it.z, it.a, it.s].every(Number.isFinite), it.m); if (it.mov || /^(gate|arch|bunting|pylon|hoop|pier|duck|stand)/.test(it.m) || it.hop) continue; tr.closest(it.x, it.y, -1, null, q); assert.ok(Math.abs(q.d) > tr.wallHalf + 0.6 || Math.abs(it.z - q.z) > 7, `길 안의 ${it.m} ${q.s.toFixed(0)} ${q.d.toFixed(1)}`); }
  let tri = 0; for (const k of Object.keys(MODELS)) { const m = MODELS[k](), G = meshVox(m.v, { u: m.u, sun: [0.5, 0.7, 0.5], org: m.org || [0, 0, 0] }); assert.ok(m.u > 0 && Object.values(G).some((a) => a && a.length > 0), k); tri = Math.max(tri, m.v.v.length); if (BREAK[k]) assert.ok(!m.solid, `${k}은 부서지는 것`); } assert.ok(PAL.length < 200);
  for (const k of Object.keys(BREAK)) assert.ok(MODELS[k], k); for (const [x, y] of PONDS) assert.ok(T.heightAt(x, y) < 12); console.log(`물건 ${P.items.length} · 부딪히는 자리 ${P.solids.length} · 모양 ${Object.keys(MODELS).length} · 색 ${PAL.length}`);
}
{ // 4) 동전 · 발판 · 문: 길 위에 있음 · 먹으면 게이지가 차고 다시 생김 · 순간 이동은 안 셈 · 한 바퀴에 문 다섯
  const B = new BlockPlay(tr); for (const c of B.coins) assert.ok(Math.abs(c.d) < tr.roadHalf - 1.4, `동전 ${c.s}`); for (const p of B.pads) assert.ok(Math.abs(p.d) + PLAY.pad.half < tr.roadHalf + 0.6, `발판 ${p.s}`);
  for (const p of B.pads) for (const c of B.coins) assert.ok(Math.abs(p.s - c.s) > 3 || Math.abs(p.d - c.d) > 2, '발판 위 동전'); let gap = 0; for (let i = 0; i < B.coins.length; i++) gap = Math.max(gap, ((B.coins[(i + 1) % B.coins.length].s - B.coins[i].s) + L) % L); assert.ok(gap < 240, `동전 없는 데 ${gap}`);
  const c = put(mk('sport'), 0, 0), drive = (s0, s1, d) => { const ev = []; for (let s = s0; s < s1; s += 0.6) { const i = Math.round((((s % L) + L) % L) / tr.seg) % N; c.trackS = tr.s[i]; c.trackD = d(s); c.hint = i; c.z = tr.z[i]; c.u = 40; ev.push(...B.tick(0.015, [c]).splice(0)); } return ev; };
  const dOf = (s) => { let b = null; for (const k of B.coins) if (Math.abs(k.s - s) < 5 && (!b || Math.abs(k.s - s) < Math.abs(b.s - s))) b = k; return b ? b.d : 0; }; c.boost.g = 0; const ev = drive(4, L - 4, dOf), n = ev.filter((e) => e.t === 'coin').length; assert.ok(n > B.coins.length * 0.9, `동전 ${n}/${B.coins.length}`); assert.equal(ev.filter((e) => e.t === 'gate').map((e) => e.k).join(), '1,2,3,4,0'); assert.ok(Math.abs(c.boost.g - Math.min(1, n * PLAY.coin)) < 0.6);
  const i0 = ev.find((e) => e.t === 'coin').i; assert.ok(B.has(c, i0)); // (한 바퀴면 다시 생김)
  c.boost.g = 0; c.teleported = (c.teleported || 0) + 1; assert.equal(drive(B.coins[0].s + 1, B.coins[0].s + 1.5, () => B.coins[0].d).length, 0, '순간 이동'); const r = { ...c, remote: true, bk: null }; r.trackS = B.coins[0].s - 1; B.tick(0.01, [r]); assert.equal(r.bk, null, '남의 차는 안 셈');
  const e2 = drive(B.pads[0].s - 12, B.pads[0].s + 4, () => B.pads[0].d); assert.ok(e2.some((e) => e.t === 'pad') && c.launchT > 0.9 && c.padOn, '발판'); console.log(`동전 ${B.coins.length} (먹은 것 ${n}) · 발판 ${B.pads.length} · 동전 없는 데 가장 길게 ${gap.toFixed(0)}m`);
}
{ // 5) 부스트 발판: 진짜로 1초쯤 빨라지고 게이지는 안 씀
  const run = (pad) => { const B = new BlockPlay(tr), c = put(mk('sport'), 1640, 0); c.boost.g = 0.4; c.u = 38; let v = 0; for (let t = 0; t < 2.4; t += dt) { c.step(dt, { steer: 0, gas: 1, brake: 0, boost: false }, tr); if (pad) B.tick(dt, [c]); v = Math.max(v, c.u); } return [v, c.boost.g]; }; const [a, g1] = run(true), [b] = run(false); assert.ok(a > b + 3 && a < b + 16, `${a} ${b}`); assert.ok(g1 >= 0.4); console.log(`발판: 시속 ${(b * 3.6).toFixed(0)} → ${(a * 3.6).toFixed(0)}`);
}
{ // 6) 부서지는 물건 · 비키는 사람: 닿으면 사라지고 조금 느려짐, 사람은 차에 안 닿음, 나중에 제자리
  const S = new Smash(P.items, tr.wallHalf), hay = P.items.find((i) => i.m === 'hay'), c = mk('sport'); Object.assign(c, { x: hay.x - 8, y: hay.y, z: hay.z, heading: 0, u: 30, v: 0, trackD: 30 }); let hit = 0; for (let t = 0; t < 0.6; t += 1 / 60) { c.x += c.u / 60; hit += S.tick(1 / 60, [c]).filter((e) => e.it === hay).length; } assert.equal(hit, 1); assert.ok(hay.gone);
  const men = P.items.filter((i) => i.hop && !i.seats && Math.abs(i.z - T.heightAt(i.x, i.y)) < 1.2); let worst = 9, moved = 0; for (let k = 0; k < men.length; k += 9) { const m = men[k], a = m.a + Math.PI / 2; Object.assign(c, { x: m.x - Math.cos(a) * 30, y: m.y - Math.sin(a) * 30, z: m.z, heading: a, u: 45, v: 0 }); for (let t = 0; t < 1.3; t += 1 / 60) { c.x += (Math.cos(a) * 45) / 60; c.y += (Math.sin(a) * 45) / 60; S.tick(1 / 60, [c]); for (const p of S.act) { const dx = p.x + p.ox - c.x, dy = p.y + p.oy - c.y, f = dx * Math.cos(a) + dy * Math.sin(a), l = Math.abs(dy * Math.cos(a) - dx * Math.sin(a)); if (Math.abs(f) < c.p.halfLength && Math.abs(p.z - c.z) < 2) worst = Math.min(worst, l - c.p.halfWidth); } moved = Math.max(moved, S.act.length); } }
  assert.ok(worst > 0.2 && moved > 2, `사람까지 ${worst} (${moved})`); for (let t = 0; t < 30; t += 1 / 30) S.tick(1 / 30, []); assert.equal(S.act.length, 0); assert.ok(!hay.gone); for (const m of men) assert.ok(!m.ox && !m.oy && !m.oz); console.log(`부서지고 비키는 것 ${S.n} · 사람과 차 사이 ${worst.toFixed(1)}m`);
}
// 7) AI 한 바퀴 (탈것마다, 밖으로 잘 안 나감). 나무·집·문 기둥도 있는 그대로
tr.obstacles = new Obstacles(); for (const p of P.solids) tr.obstacles.add(p.x, p.y, p.r, p.z, p.h);
const line = racingLine(tr), plan = speedPlan(tr, line);
for (const k of ['sport', 'classic', 'horse', 'runner', 'rc', 'sled', 'bike', 'bit']) {
  const c = mk(k), dr = new Driver(c, tr, line, plan, { level: 'hard' }), B = new BlockPlay(tr); put(c, L - 20); let t = 0, ok = false, out = 0, coins = 0; for (; t < 200; t += dt) { c.step(dt, dr.control(0, []), tr); dr.watchdog(dt, t); coins += B.tick(dt, [c]).splice(0).filter((e) => e.t === 'coin').length; if (c.out) out += dt; if (t > 20 && c.trackS < 30) { ok = true; break; } }
  console.log(`AI ${k} 한 바퀴 ${t.toFixed(1)}초 · 밖 ${out.toFixed(1)}초 · 동전 ${coins}`); assert.ok(ok && out < 3, k);
}
console.log('네모 세상 ok');
