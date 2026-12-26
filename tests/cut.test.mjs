// 필살기 컷신 시험 (v0.248, js/ult/cut.js): 표 · 느린 시간 · 대신 몰기 · 카메라가 벽 안쪽에 있고 끊김 없이 돌아오는지 · 누가 켜면 모두 같이 느려지는지
import assert from 'node:assert';
import { MAPS, PLAY_MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Car } from '../js/car.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { buildObstacles } from '../js/obstacles.js';
import { buildOver } from '../js/over.js';
import { VEHICLES } from '../js/vehicles.js';
import { ULT, ultAll, ultReset, ultOn, ultStart } from '../js/ult/ult.js';
import { along } from '../js/ult/classic.js';
import { CUTS, MOMENT, Cuts, Cut, cutDrive, cutLen, cutSide, cutTime, fitFov, flow } from '../js/ult/cut.js';

const kinds = Object.keys(VEHICLES), STEP = 1 / 240, wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
// ---------- 표 ----------
for (const k of kinds) assert.ok(CUTS[k], `컷신 ${k}`);
for (const [k, D] of Object.entries(CUTS)) {
  assert.ok(D.T > 0.5 && cutLen(D) <= 2.3, `${k} 길이 ${cutLen(D)}`); assert.equal(D.shots[0].at, 0); let at = -1; for (const h of D.shots) { assert.ok(h.at > at && h.at < D.T, `${k} 차례`); at = h.at; assert.ok(h.p.length === 3 && h.q.length === 3 && h.look.length === 3 && h.f.every((f) => f > 5 && f < 90), `${k} 값`); }
  let t0 = -1; for (const [t, v] of D.time) { assert.ok(t > t0 && v > 0.05 && v <= 1, `${k} 시간`); t0 = t; } assert.equal(D.time[D.time.length - 1][1], 1); assert.ok(t0 >= D.T && t0 <= cutLen(D) + 0.2, `${k} 시간이 다 돌아온 뒤에 조종을 돌려받음 ${t0}`);
  for (let t = 0; t < 3; t += 0.01) assert.ok(Math.abs(cutTime(D, t + 0.01) - cutTime(D, t)) < 0.2); assert.ok(Math.abs(flow(D, 0, t0) - [...Array(400)].reduce((g, _, i) => g + cutTime(D, ((i + 0.5) * t0) / 400) * (t0 / 400), 0)) < 0.01);
}
for (const [k, M] of Object.entries(MOMENT)) assert.ok(CUTS[M.cut] && ULT[k], k);
assert.equal(fitFov(40, 2.16), 40); assert.ok(fitFov(40, 0.9) > 55 && fitFov(80, 0.6) <= 88);

const build = (id) => { const tr = makeTrack(MAPS[id]), T = buildTerrain(tr, tr.terrainOpts || undefined); tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T); tr.over = buildOver(tr); tr.obstacles = buildObstacles(tr, T, {}); return tr; };
const put = (c, tr, s, d, v) => { const p = along(tr, s, {}); c.reset(p.x - p.ty * d, p.y + p.tx * d, p.h, p.z); c.hint = p.i; c.trackS = ((s % tr.length) + tr.length) % tr.length; c.trackD = d; c.dmg.reset(); if (c.boostReset) c.boostReset(0); ultReset(c, 1); c.gone = c.remote = c.p2 = false; c.autoReturn = false; c.u = v; c.gear = 3; c.step(0, { steer: 0, gas: 0.5, brake: 0 }, tr); c.u = v; };
const view = (c) => ({ x: c.x, y: c.y, z: c.z, heading: c.heading });
const chase = (c) => ({ x: c.x - 6.5 * Math.cos(c.heading), y: c.y - 6.5 * Math.sin(c.heading), z: c.z + 2.4, yaw: c.heading, pitch: -0.12, f: 66, roll: 0, view: 0 });
{ // 넓은 쪽 옆 · 차가 붙어 있으면 그 반대쪽
  const tr = build('desert'), a = new Car(), b = new Car(); a.kind = b.kind = 'sport'; put(a, tr, 400, -3, 30); put(b, tr, 404, 1, 30); assert.equal(cutSide(a, [a], tr), 1); a.trackD = 3; assert.equal(cutSide(a, [a], tr), -1); a.trackD = 0; b.trackD = 2.6; assert.equal(cutSide(a, [a, b], tr), -1); b.trackD = -2.6; assert.equal(cutSide(a, [a, b], tr), 1);
}
// ---------- 맵마다 · 탈것마다 · 여러 자리에서 켬 ----------
let runs = 0, worst = { yaw: 0, move: 0 }; const outs = [];
for (const id of [...PLAY_MAPS, 'circuit']) {
  const tr = build(id), L = tr.length, W = tr.wallHalf; let off = 0;
  for (const kind of kinds) for (let n = 0; n < 9; n++) {
    const s0 = ((n + 0.37) / 9) * L; if (tr.gap && Math.abs(wrap(((s0 - tr.gap[0]) / L) * 2 * Math.PI)) * L / (2 * Math.PI) < 240) continue; // (점프대 앞은 뺌)
    const me = new Car(), foe = new Car(); me.kind = kind; foe.kind = 'sport'; me.meta = { id: 'me' }; foe.meta = { id: 'a0' }; const p = along(tr, s0, {}), q = along(tr, s0 + 30, {}), k = Math.abs(wrap(q.h - p.h)) / 30, v = Math.min(44, Math.sqrt(9 / Math.max(k, 1e-4)));
    put(me, tr, s0, ((n % 3) - 1) * 2.4, v); put(foe, tr, s0 + 34, 1.5, v * 0.95); const cars = [me, foe], I = { steer: 0, gas: 1, brake: 0, boost: false }, J = { steer: 0, gas: 0.5, brake: 0, boost: false }, U = new Cuts(), O = { human: (c) => c === me, show: () => true }, X = { on: true, now: 0, t: 0, ev: [], rank: null, prog: null, ok: null, ai: null, fill: () => 0, grab: null, eject: null }, M1 = {}, M2 = {};
    U.tick(1 / 60, cars, [me, null], tr, O); assert.ok(!U.slot[0]); me.ult.g = 1; if (!ultStart(me, cars, tr, X)) continue; runs++; let acc = 0, seen = 0, last = null, cut = 0, wall = 0, end = 0; const wall0 = me.out;
    for (let f = 0; f < 200; f++) {
      const ks = U.tick(1 / 60, cars, [me, null], tr, O), C = U.slot[0]; assert.ok(ks > 0.05 && ks <= 1); if (!C && seen) { end = f; break; }
      acc += ks / 60; while (acc >= STEP) { acc -= STEP; const a = cutDrive(me, cars, tr, M1), b = cutDrive(foe, [foe], tr, M2); assert.ok([a.steer, a.gas, a.brake].every(Number.isFinite)); const h = U.hands(0); assert.ok(h >= 0 && h <= 1); I.steer = a.steer; I.gas = a.gas; I.brake = a.brake; J.steer = b.steer; J.gas = b.gas * 0.8; J.brake = b.brake; me.step(STEP, I, tr); foe.step(STEP, J, tr); X.now = X.t += STEP; ultAll(cars, tr, STEP, X); X.ev.length = 0; if (me.out && !wall0) wall += STEP; }
      if (!C) continue; seen++; const vw = view(me), ch = chase(me), o = C.cam(vw, null, ch, 1.78); for (const x of ['x', 'y', 'z', 'yaw', 'pitch', 'f', 'roll']) assert.ok(Number.isFinite(o[x]), `${id} ${kind} ${x}`); assert.ok(o.f > 5 && o.f <= 95, `${id} ${kind} 시야 ${o.f}`);
      const g = along(tr, me.trackS, {}), at = tr.closest(o.x, o.y, -1, o.z), lim = W + (tr.wide ? tr.wide[at.i] : 0); if (C.back < 0.75) assert.ok(Math.abs(at.d) < lim + 0.4, `${id} ${kind} 카메라가 벽 안쪽 ${at.d.toFixed(1)}`); if (C.back < 0.8) assert.ok(o.z > tr.z[at.i] - 0.05, `${id} ${kind} 카메라가 길 위 ${(o.z - tr.z[at.i]).toFixed(2)} (${C.t.toFixed(2)}초)`); void g;
      // 돌아오는 동안: 탈것에 대해 끊김 없이
      const r = { x: o.x - me.x, y: o.y - me.y, yaw: o.yaw, c: C.cut }; if (last && last.c === r.c && C.back > 0) { const dy = Math.abs(wrap(r.yaw - last.yaw)), dm = Math.hypot(r.x - last.x, r.y - last.y); worst.yaw = Math.max(worst.yaw, dy); worst.move = Math.max(worst.move, dm); assert.ok(dy < 0.75, `${id} ${kind} 휙 ${dy.toFixed(2)} (${C.t.toFixed(2)}초)`); assert.ok(dm < 3.2, `${id} ${kind} 순간 이동 ${dm.toFixed(1)}m (${C.t.toFixed(2)}초)`); } last = r; if (r.c !== cut) cut = r.c;
      if (C.back > 0.9995) { assert.ok(Math.hypot(o.x - ch.x, o.y - ch.y, o.z - ch.z) < 0.1 && Math.abs(wrap(o.yaw - ch.yaw)) < 0.02 && Math.abs(o.f - ch.f) < 0.2, `${id} ${kind} 평소 자리로`); }
    }
    assert.ok(end > 0 && Math.abs(end / 60 - cutLen(CUTS[kind])) < 0.1, `${id} ${kind} 제때 끝남 ${end}`); if (wall > 0.02) { off++; outs.push(`${id} ${kind} ${n} ${Math.round(v * 3.6)}km/h`); }
  }
  assert.ok(off <= 2, `${id} 컷신 동안 길을 벗어남 ${off}: ${outs.join(', ')}`);
}
console.log(`컷신 ${runs}번: 길 벗어남 ${outs.length}번, 돌아올 때 한 장에 가장 크게 ${(worst.yaw * 57.3).toFixed(0)}° ${worst.move.toFixed(1)}m`);

{ // 누가 켜면 모두 같이 느려지고, 카메라는 쓴 사람만. AI가 켜면 그대로
  const tr = build('desert'), me = new Car(), pal = new Car(), bot = new Car(); [me, pal, bot].forEach((c, i) => { c.kind = ['sport', 'horse', 'classic'][i]; c.meta = { id: ['me', 'p1', 'a0'][i] }; put(c, tr, 300 + i * 20, 0, 30); }); pal.remote = true; const cars = [me, pal, bot], U = new Cuts(), O = { human: (c) => c !== bot, show: () => true };
  const slow = (c, m) => { for (const e of cars) ultReset(e, 1); U.clear(); assert.equal(U.tick(1 / 60, cars, m, tr, O), 1); ultStart(c, cars, tr, {}); U.tick(1 / 60, cars, m, tr, O); let k = 1; for (let i = 0; i < 30; i++) k = Math.min(k, U.tick(1 / 60, cars, m, tr, O)); return k; };
  assert.ok(slow(me, [me, null]) < 0.4 && U.slot[0] && U.slot[0].c === me && !U.slot[1]); assert.ok(slow(pal, [me, null]) < 0.6 && !U.slot[0], '남이 켜면 느려지기만'); assert.equal(slow(bot, [me, null]), 1); assert.ok(!U.slot[0]);
  assert.ok(slow(pal, [me, pal]) < 0.6 && !U.slot[0] && U.slot[1] && U.slot[1].c === pal, '2인용: 켠 사람 반쪽에만'); assert.equal(U.hands(1), 1); assert.equal(U.hands(0), 0);
  // 들려 가면 바로 돌아감
  U.slot[1].c.held = { by: me }; for (let i = 0; i < 40; i++) U.tick(1 / 60, cars, [me, pal], tr, O); assert.ok(!U.slot[1], '붙잡히면 그만'); pal.held = null;
  let t = 0; U.clear(); for (const e of cars) ultReset(e, 1); U.tick(1 / 60, cars, [me, null], tr, O); ultStart(me, cars, tr, {}); const D = CUTS.sport; let g = 0; for (; t < 3; t += 1 / 60) g += U.tick(1 / 60, cars, [me, null], tr, O) / 60; const lost = 3 - g, want = D.time[D.time.length - 1][0] - flow(D, 0, D.time[D.time.length - 1][0]); assert.ok(Math.abs(lost - want) < 0.05, `모든 기기가 같은 만큼 느려짐 ${lost.toFixed(2)} ${want.toFixed(2)}`);
}
console.log('cut ok');
void Cut; void ultOn;
