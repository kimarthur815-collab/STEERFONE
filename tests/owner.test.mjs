// RC카를 조종하는 사람 치기 (v0.160): 서는 자리 · 탈것마다 칠 수 있음 · 5초 동안 조종이 안 됨 · 또 안 치이는 시간 · 온라인 전하기 · 리플레이
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Car, swapStart, swapEnd } from '../js/car.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { gridSpot } from '../js/race.js';
import { MAPS, PLAY_MAPS } from '../js/maps.js';
import { OWNER, ownerAll, ownerHit, ownerSafe, ownerSlots, ownerSpot } from '../js/rc/owner.js';
import { Online } from '../js/online.js';
import { Recorder } from '../js/replay.js';

const dt = 1 / 240, KINDS = ['sport', 'classic', 'horse', 'runner', 'sled', 'rc', 'bike', 'bit'];
const mk = (id, kind) => { const c = new Car(); c.meta = { id }; c.kind = kind; c.autoReturn = false; return c; };

// 1) 자리: 사람 먼저 → AI, 차례가 달라도(온라인 기기마다 내 차가 맨 앞) 같은 자리
{
  const ids = ['p0', 'a1', 'p2', 'a0'], A = ids.map((i) => mk(i, 'rc')), B = [...ids].reverse().map((i) => mk(i, 'rc')); ownerSlots(A); ownerSlots(B);
  assert.deepEqual(Object.fromEntries(A.map((c) => [c.meta.id, c.ownS])), { p0: 0, p2: 1, a0: 2, a1: 3 });
  for (const c of B) assert.equal(c.ownS, A.find((k) => k.meta.id === c.meta.id).ownS);
}
// 2) 모든 맵: 가드레일 안쪽 길가(도로 밖), 출발선 앞 30m 안, 서로 3m 넘게, AI가 달리는 쪽의 반대쪽
for (const id of PLAY_MAPS) {
  const tr = new Track(MAPS[id].def()); tr.ownSide = MAPS[id].ownSide; const line = racingLine(tr), P = [0, 1, 2, 3].map((s) => ({ ...ownerSpot(tr, s) }));
  P.forEach((p, k) => {
    assert.ok(Math.abs(p.d) > tr.roadHalf + OWNER.r && Math.abs(p.d) < tr.wallHalf - OWNER.r, `${id} 길가 ${p.d}`); assert.ok(tr.s[p.i] > 5 && tr.s[p.i] < 30);
    assert.ok(Math.sign(line[p.i]) === -p.side, `${id} AI 반대쪽`); if (k) assert.ok(Math.hypot(p.x - P[k - 1].x, p.y - P[k - 1].y) > 2.95);
  });
}
const tr = new Track(MAPS.desert.def()); tr.ownSide = MAPS.desert.ownSide; tr.rails = new Rails(tr); const T = buildTerrain(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const put = (c, s, kmh, d = 0) => { const i = (Math.round(s / tr.seg) + tr.count) % tr.count; c.reset(tr.x[i] - tr.ty[i] * d, tr.y[i] + tr.tx[i] * d, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 3; };
const GO = { steer: 0, gas: 1, brake: 0 };
// 3) 탈것마다 치면: 넘어짐 · 친 쪽은 빠르기·내구도 그대로 · RC카는 5초 동안 조종이 안 되고 스스로 섬 → 다시 조종 · 그 뒤 3초는 또 안 치임
for (const kind of KINDS) {
  const rc = mk('p0', 'rc'), hit = mk('p1', kind), cars = [hit, rc], ev = []; // (치는 쪽도 RC카면 그 사람은 더 뒤에 섬)
  ownerSlots(cars); const p = { ...ownerSpot(tr, rc.ownS) };
  put(rc, 400, 100); put(hit, tr.s[p.i] - 12, 90, p.d - p.side * hit.p.halfWidth * 0.95); const hp = hit.dmg.hp; let at = null, before = 0, u = 0, stop = null, back = null;
  for (let t = 0; t < 9; t += dt) {
    if (at === null) before = hit.speed; hit.step(dt, at === null ? { steer: 0, gas: 0.3, brake: 0 } : { steer: 0, gas: 0, brake: 1, hold: true }, tr); rc.step(dt, GO, tr);
    ownerAll(cars, tr, dt, ev);
    if (at === null && ev.length) { at = t; u = hit.speed; assert.ok(ev[0].a === hit && ev[0].b === rc); assert.ok(Math.hypot(...ev[0].v) > 15); }
    if (at !== null && stop === null && rc.kmh < 1) stop = t - at; if (stop !== null && back === null && rc.kmh > 5) back = t - at;
  }
  assert.ok(at !== null && Math.abs(u - before) < 0.1 && hit.dmg.hp === hp, `${kind} 침 ${at} ${before.toFixed(2)}→${u.toFixed(2)}`);
  assert.ok(stop !== null && stop < OWNER.t && back > OWNER.t && back < OWNER.t + 1.2, `${kind} 섬 ${stop} 다시 ${back}`); assert.equal(rc.ownN, 1);
}
// 4) 안 치이는 때: 천천히 닿음 · 하늘을 나는 썰매 · 남의 기기 차(그 기기가 정함) · 부서진 차 · 넘어졌다 막 일어남
{
  const rc = mk('a0', 'rc'), c = mk('p0', 'sport'), cars = [c, rc]; ownerSlots(cars); const p = { ...ownerSpot(tr, rc.ownS) }, on = (kmh) => { put(rc, 400, 0); put(c, tr.s[p.i], kmh, p.d); };
  on(6); ownerAll(cars, tr, dt); assert.ok(!ownerSafe(rc), '천천히'); on(60); c.z += 3; ownerAll(cars, tr, dt); assert.ok(!ownerSafe(rc), '하늘');
  on(60); c.remote = true; ownerAll(cars, tr, dt); assert.ok(!ownerSafe(rc), '남의 기기'); c.remote = false; c.dmg.dead = true; ownerAll(cars, tr, dt); assert.ok(!ownerSafe(rc), '부서진 차'); c.dmg.dead = false;
  on(60); ownerAll(cars, tr, dt); assert.ok(rc.ownT > 4.9 && rc.ownN === 1); for (let t = 0; t < OWNER.t + OWNER.grace - 0.1; t += dt) ownerAll(cars, tr, dt); assert.equal(rc.ownN, 1, '일어난 뒤 잠깐');
  for (let t = 0; t < 0.3; t += dt) ownerAll(cars, tr, dt); assert.equal(rc.ownN, 2, '그 뒤엔 또 치임'); assert.ok(!ownerHit(c, 9, 0), 'RC카가 아니면 없음');
}
// 5) 마라토너가 RC카를 뺏으면 뺏은 쪽이 조종함 → 돌려주면 풀림
{
  const a = mk('p0', 'runner'), b = mk('p1', 'rc'), cars = [a, b]; ownerSlots(cars); put(a, 300, 40); put(b, 306, 40); swapStart(a, b); assert.equal(a.kind, 'rc');
  assert.ok(ownerHit(a, 20, 0) && !ownerHit(b, 20, 0)); swapEnd(a, tr); ownerAll(cars, tr, dt); assert.ok(!(a.ownT > 0) && a.kind === 'runner');
}
// 6) AI끼리 달리면 실수로는 안 침 (출발·두 바퀴)
{
  const line = racingLine(tr), plan = speedPlan(tr, line), cars = ['rc', 'sport', 'horse', 'bike'].map((k, n) => { const c = mk(`a${n}`, k), g = gridSpot(tr, n); c.autoReturn = true; c.abs = true; c.reset(g.x, g.y, g.heading, g.z); c.hint = g.hint; return c; }); ownerSlots(cars);
  const ds = cars.map((c, k) => new Driver(c, tr, line, plan, { seed: k + 3 })); for (let t = 0; t < 130; t += dt) { cars.forEach((c, k) => c.step(dt, ds[k].control(0, cars), tr)); ownerAll(cars, tr, dt); } assert.equal(cars[0].ownN, 0);
}
// 7) 온라인: 친구가 친 것을 방장이 받고 다른 친구에게 전함 · 남의 이름으로 보낸 것은 버림 · 값은 다듬음
{
  const fakeConn = (peer, meta) => { const h = {}, sent = []; return { peer, metadata: meta, open: true, sent, on(e, f) { (h[e] ||= []).push(f); }, send(m) { sent.push(m); }, close() {}, fire(e, ...a) { for (const f of h[e] || []) f(...a); } }; };
  const h = {}, net = { code: 'HOST1', on(e, f) { h[e] = f; } }, on = new Online(net, '9', 'desert'), got = []; on.create(); on.on('ctl', (m) => got.push(m));
  const join = (peer) => { const c = fakeConn(peer, { role: 'racer', ch: 'ctl', ver: '9', map: 'desert', car: 'rc', color: 0 }); h.racer(c); c.fire('open'); return c; }, a = join('steerfone-AAA'), b = join('steerfone-BBB');
  a.fire('data', { t: 'own', a: 'p1', b: 'p2', v: [12.345, 1e9] }); a.fire('data', { t: 'own', a: 'p2', b: 'p0', v: [1, 1] }); a.fire('data', { t: 'own', a: 'p1', b: 'p2', v: 'x' });
  const M = { t: 'own', a: 'p1', b: 'p2', v: [12.3, 99] }; assert.deepEqual(got, [M]); assert.deepEqual(b.sent.filter((m) => m.t === 'own'), [M]); assert.equal(a.sent.filter((m) => m.t === 'own').length, 0);
  on.sendOwn({ a: 'a0', b: 'p1', v: [3, -4] }); assert.deepEqual(a.sent.at(-1), { t: 'own', a: 'a0', b: 'p1', v: [3, -4] });
  for (const L of on.links.values()) clearInterval(L.timer);
}
// 8) 리플레이에 넘어진 것도 적힘
{ const R = new Recorder(); R.reset(1); for (let t = 0; t < 2; t += 1 / 30) R.sample(t, [{ x: 0, y: 0, z: 0, own: t > 1 }]); assert.equal(R.pose(0, 0.5, {}).own, false); assert.equal(R.pose(0, 1.5, {}).own, true); }
console.log('RC카 조종하는 사람 치기 ok');
