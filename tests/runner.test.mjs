// 마라토너 (v0.133): 러너스 하이(안 부딪히면 점점 빨라짐) · (v0.150) 자리 뺏기 · 부딪히면 나뒹굴다 일어남 · 온라인 표시 · AI
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Car, STEAL, collideCars, rideAll, swapAll, swapStart, swapEnd } from '../js/car.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { armAll } from '../js/classic/arm.js';

const tr = new Track(); tr.rails = new Rails(tr);
const T = buildTerrain(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 240, GO = { steer: 0, gas: 1, brake: 0 };
let S0 = 0, best = 9;
for (let i = 0; i < tr.count; i += 3) { const m = (i + Math.round(120 / tr.seg)) % tr.count, d = 1 - (tr.tx[i] * tr.tx[m] + tr.ty[i] * tr.ty[m]); let ok = true; for (let k = 0; k < 250; k += 4) if (tr.inGap(tr.s[(i + Math.round(k / tr.seg)) % tr.count])) ok = false; if (ok && d < best && Math.abs(tr.z[i] - tr.z[m]) < 1) { best = d; S0 = i; } }
const put = (c, i, kmh, off = 0) => { c.reset(tr.x[i] - tr.ty[i] * off, tr.y[i] + tr.tx[i] * off, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.u = kmh / 3.6; c.gear = 4; };
const mk = (k) => { const c = new Car(); c.kind = k; c.autoReturn = false; return c; }, at = (m) => (S0 + Math.round(m / tr.seg) + tr.count) % tr.count;

// 1) 러너스 하이: 안 부딪히고 달리면 차고 더 빨라짐, 세게 부딪히면 0부터
{
  const c = mk('runner'); c.reset(0, 0, 0); let v0 = 0; for (let t = 0; t < 70; t += dt) { c.step(dt, GO); if (t < 14) v0 = c.kmh; }
  assert.equal(c.high, 1); assert.ok(c.kmh > v0 + 12, `${v0} → ${c.kmh}`); c.slam = 3; c.step(dt, GO); assert.ok(c.high < 0.01 && !(c.downT > 0), '살짝 부딪히면 하이만 사라짐');
  const h = mk('horse'); h.reset(0, 0, 0); for (let t = 0; t < 5; t += dt) h.step(dt, GO); assert.equal(h.high || 0, 0);
}
// 2) (v0.150) 자리 뺏기: 앞 탈것의 레이서를 끌어내리고 6초 동안 그 탈것을 몲. 끌려난 레이서는 마라토너로 옆에 넘어졌다 달림.
//    (v0.176) 게이지를 꽉 채워야 한 번. 끝나면 뺏긴 사람은 자리를 옮기지 않고, STEAL.come초 뒤 뛰던 그 자리에서 새 탈것(내구도 100%)에 탐
//    (v0.155) 타는 동안 또 누르면 내리지 않고 그 탈것 능력 (게이지도 탈것을 따라감) — 공중·나는 중이면 내려앉은 뒤에 내림
for (const kind of ['sport', 'classic', 'horse', 'rc', 'sled']) for (const skill of [false, true]) {
  const c = mk('runner'), o = mk(kind), dr = new Driver(o, tr, line, plan, { level: 'easy' }); put(c, S0, 100, 0); put(o, at(18), 100, 0.5); c.boost.g = 1; c.high = 0.5; o.boost.g = 0.5; o.dmg.hp = 60;
  const cd = c.dmg, od = o.dmg, cb = c.boost, ob = o.boost, ev = [];
  let on = 0, t0 = null, t1 = null, sOld = 0, run = 0, last = 0, down = 0, px = 0, py = 0, qx = 0, qy = 0, jump = 0, door = 0, n0 = 0, used = false, t2 = null, gap = 0, u1 = 0;
  for (let t = 0; t < 12; t += dt) {
    const hold = kind === 'sport' || kind === 'sled', press = t < 0.1 || (skill && t > 1.5 && t < (hold ? 2.5 : 1.6));
    const s0 = o.trackS;
    c.step(dt, { ...GO, boost: press }, tr); o.step(dt, c.swap ? GO : dr.control(0, [c, o]), tr); collideCars(c, o); swapAll([c, o], tr, dt, null, ev); armAll([c, o], tr, dt);
    if (c.swap && t0 === null) {
      t0 = t; sOld = s0; n0 = ob.n; ob.g = 1; // (뺏은 탈것 게이지가 가득 — 로봇·거대화도 쓸 수 있게)
      assert.equal(c.kind, kind); assert.equal(o.kind, 'runner'); assert.ok(c.dmg === od && o.dmg === cd, '부서짐은 탈것을 따라감'); assert.ok(c.boost === ob && o.boost === cb && cb.g < 0.01, '게이지도 탈것을 따라감 · 꽉 찬 게이지를 다 씀');
      let ds = c.trackS - sOld; ds -= Math.round(ds / tr.length) * tr.length; assert.ok(Math.abs(ds) < 1.5, `탈것 자리 그대로 ${ds}`);
      assert.ok(Math.abs(Math.abs(o.trackD - c.trackD) - STEAL.side) < 0.6 && o.downT > 0, '옆에 끌려 나와 넘어짐');
      last = o.trackS;
    }
    if (c.swap) { px = c.x; py = c.y; on += dt; let d = o.trackS - last; d -= Math.round(d / tr.length) * tr.length; run += d; last = o.trackS; if (o.down) down += dt; assert.ok(!o.boost.on, '뺏긴 쪽은 능력 없음'); if (ob.n > n0 || c.arm || c.big || c.sky > 0 || c.hopReq || (c.boost.on && t > 1)) used = true; }
    else if (t0 !== null && t1 === null) { t1 = t; jump = Math.hypot(o.x - qx, o.y - qy); door = Math.hypot(c.x - px, c.y - py); gap = Math.hypot(c.x - o.x, c.y - o.y); assert.ok(o.swap && o.swap.come && o.kind === 'runner' && o.dmg === od && od.hp === 100 && !od.dead, '새 탈것을 기다림'); }
    else if (t1 !== null && t2 === null) { if (!o.swap) { t2 = t; jump = Math.max(jump, Math.hypot(o.x - qx, o.y - qy)); u1 = o.u; } }
    qx = o.x; qy = o.y;
  }
  console.log(`자리 뺏기 ${kind}${skill ? ' (능력 씀)' : ''}: 몬 시간 ${on.toFixed(1)}초 · 끌려난 레이서 ${run.toFixed(0)}m 달림 (쓰러짐 ${down.toFixed(1)}초) · 새 탈것까지 ${(t2 - t1).toFixed(1)}초 더, 한 스텝에 ${jump.toFixed(2)}m, 시속 ${(u1 * 3.6).toFixed(0)}km로 이어 달림 · 마라토너는 ${gap.toFixed(0)}m 앞에서 ${door.toFixed(1)}m 옆으로`);
  assert.ok(jump < 0.6, '(v0.176) 뺏긴 사람은 순간 이동하지 않음'); assert.ok(door > 0.6 && door < 2.5, '마라토너는 운전석 옆으로'); assert.ok(t2 - t1 > STEAL.come - 0.05 && t2 - t1 < STEAL.come + 2.5, `${t2 - t1}`); assert.ok(u1 > 15, `${u1}`);
  assert.ok(on > STEAL.dur - 0.1 && on < STEAL.dur + STEAL.wait + 0.1, `${on}`); assert.equal(used, skill, '두 번 누르면 그 탈것 능력 (내리지 않음)');
  assert.ok(t1 !== null && c.kind === 'runner' && o.kind === kind && c.dmg === cd && o.dmg === od && c.boost === cb && o.boost === ob, '끝나면 원래대로'); assert.ok(o.dmg.hp > 95, '새 탈것');
  assert.ok(!c.arm && !o.arm && !c.robotOn && !(c.skyT > 0) && !(c.bigT > 0), '능력은 내릴 때 끝남');
  assert.ok(down > 1 && down < 2.6 && run > 25, `달림 ${run}`); assert.equal(c.steals, 1); assert.equal(ev.length, 2); assert.ok(ev[0].on && !ev[1].on && ev[0].a === c && ev[0].b === o);
  assert.ok(o.rpm <= o.p.redline + 1 && !o.dmg.dead, '돌아온 탈것');
}
// 3) 뺏을 탈것이 없거나(멀거나·사람·로봇) 이미 바뀐 차면 게이지를 안 씀. 뺏은 탈것이 부서지면 바로 내림. 온라인 남의 마라토너
{
  const c = mk('runner'), m = mk('runner'), r = mk('classic'), f = mk('sport'); put(c, S0, 90); put(m, at(10), 90); put(r, at(15), 90); put(f, at(STEAL.ahead + 8), 90); r.robotOn = true; c.boost.g = 1;
  c.step(dt, { ...GO, boost: true }, tr); swapAll([c, m, r, f], tr); assert.ok(!c.swap && c.boost.g > 0.99 && c.rideMiss === 1);
  const o = mk('sport'); put(o, at(-8), 90); c.step(dt, GO, tr); c.step(dt, { ...GO, boost: true }, tr); swapAll([c, o], tr); assert.ok(c.swap && o.swap && c.kind === 'sport', '뒤 차도 뺏음');
  m.boost.g = 1; put(m, at(-2), 90); m.step(dt, { ...GO, boost: true }, tr); swapAll([c, m, o], tr); assert.ok(!m.swap && m.boost.g > 0.99, '이미 바뀐 차는 안 뺏음');
  for (let t = 0; t < 1; t += dt) { c.step(dt, GO, tr); o.step(dt, GO, tr); swapAll([c, o], tr, dt); }
  const od = c.dmg; od.hp = 0; od.dead = true; c.step(dt, GO, tr); swapAll([c, o], tr, dt); assert.ok(!c.swap && c.kind === 'runner' && c.downT > 0 && o.swap && o.swap.come && o.dmg === od && !od.dead && od.hp === 100, '부서지면 바로 내림 → 뺏긴 사람에게는 새 탈것이 옴');
  // 온라인: 남의 기기 마라토너 a가 이 기기 차 b를 뺏음 (소식으로 시작) → 이 기기 차만 옆으로 끌려남, 끝 소식이 안 오면 1.5초 더 기다렸다 풂
  const a = mk('runner'), b = mk('classic'); put(a, S0, 90); put(b, at(5), 90, 1); a.remote = true; const ax = a.x;
  swapStart(a, b); assert.ok(a.kind === 'classic' && b.kind === 'runner' && a.x === ax && b.downT > 0);
  let t = 0; for (; t < 16 && a.swap; t += dt) { b.step(dt, GO, tr); swapAll([a, b], tr, dt); } assert.ok(Math.abs(t - STEAL.dur - STEAL.wait - 1.5) < 0.05 && b.swap.come && a.kind === 'runner', `${t}`);
  for (t = 0; t < 6 && b.swap; t += dt) { b.step(dt, GO, tr); swapAll([a, b], tr, dt); } assert.ok(b.kind === 'classic' && !b.swap, '새 탈것에 탐');
  const n = mk('runner'); put(n, S0, 90); const x = mk('horse'); put(x, at(6), 90); swapStart(n, x); swapEnd(x, tr); assert.ok(!n.swap && n.kind === 'runner' && x.swap.come, '뺏긴 쪽으로도 풂'); swapEnd(x); assert.ok(!x.swap && x.kind === 'horse');
  n.boost.g = 1; swapStart(n, x); swapEnd(n, null, false, true); assert.ok(!n.swap && !x.swap && x.kind === 'horse', '새 판·탈락: 기다리지 않고 바로');
  n.boost.g = 0.9; n.step(dt, GO, tr); n.step(dt, { ...GO, boost: true }, tr); assert.ok(!n.swapReq, '게이지가 꽉 차야 뺏음');
}
// 4) 차에 치이면 날아가 나뒹굴다 1.7초 뒤 일어나 다시 달림, 상대는 거의 그대로
{
  const c = mk('runner'), o = mk('sport'); put(c, S0, 40); put(o, at(-6), 130); const dr = new Driver(c, tr, line, plan, { level: 'easy' }); let top = 0, dn = 0, u0 = 0, du = 0;
  for (let t = 0; t < 6; t += dt) { c.step(dt, dr.control(0, [c]), tr); o.step(dt, { steer: 0, gas: 0.3, brake: 0 }, tr); u0 = o.u; if (collideCars(c, o)) du = Math.max(du, u0 - o.u); rideAll([c, o], tr); if (c.down) dn += dt; top = Math.max(top, c.z - tr.closest(c.x, c.y, c.hint, c.z).z); }
  console.log(`치임: 높이 ${top.toFixed(1)}m · 쓰러짐 ${dn.toFixed(1)}초 · 내구도 ${c.dmg.hp.toFixed(0)} · 상대 −${(du * 3.6).toFixed(1)}km/h · 지금 ${c.kmh.toFixed(0)}km/h`);
  assert.ok(c.falls >= 1 && dn > 0.9 && dn < 2.6 && top > 0.2 && du < 3 && c.kmh > 30);
}
// 5) AI 마라토너와 다른 넷이 2분
{
  const ks = ['runner', 'sport', 'classic', 'horse'], cs = ks.map((k) => { const c = new Car(); c.kind = k; return c; }); cs.forEach((c, i) => put(c, at(i * 8 - 16), 0, i % 2 ? 1.8 : -1.8));
  const ds = cs.map((c, i) => new Driver(c, tr, line, plan, { level: 'hard', seed: i })); const dist = [0, 0, 0, 0], last = cs.map((c) => c.trackS); let hi = 0;
  for (let t = 0; t < 120; t += dt) { cs.forEach((c, i) => { c.step(dt, ds[i].control(0, cs), tr); ds[i].watchdog(dt, t); }); for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) collideCars(cs[a], cs[b]); swapAll(cs, tr, dt); hi = Math.max(hi, cs[0].high); cs.forEach((c, i) => { let d = c.trackS - last[i]; d -= Math.round(d / tr.length) * tr.length; dist[i] += d; last[i] = c.trackS; }); }
  console.log(`AI 2분: ${ks.map((k, i) => `${k} ${(dist[i] / tr.length).toFixed(2)}`).join(' · ')}바퀴 · 자리 뺏기 ${cs[0].steals || 0}번 · 하이 ${hi.toFixed(2)}`);
  assert.ok(dist[0] > tr.length * 1.2); assert.ok(cs[0].steals >= 1);
  assert.equal(cs.filter((c) => c.kind === 'runner').length, 1, '마라토너 몸은 늘 한 명'); assert.deepEqual(cs.filter((c) => !c.swap).map((c) => c.kind), cs.filter((c) => !c.swap).map((c) => ks[cs.indexOf(c)]));
}
// 6) (v0.176) 온라인 두 기기: A가 모는 마라토너가 B가 모는 탈것을 뺏음 → 소식 두 번(시작·끝)만으로 두 기기에서 똑같이 끝나고, B는 제 자리에서 새 탈것에 탐
{
  const A = { c: mk('runner'), o: mk('sport') }, B = { c: mk('runner'), o: mk('sport') }; A.o.remote = true; B.c.remote = true; A.c.boost.g = 1; for (const D of [A, B]) { put(D.c, S0, 100, 1); put(D.o, at(8), 100, -1); }
  const ev = [], KS = ['x', 'y', 'z', 'heading', 'u', 'v', 'trackS', 'trackD', 'hint'], lag = []; let moved = 0, px = null, tOn = null, tEnd = null, hp = null;
  for (let t = 0; t < 12; t += dt) {
    A.c.step(dt, { ...GO, boost: t < 0.1 }, tr); B.o.step(dt, GO, tr); for (const k of KS) { A.o[k] = B.o[k]; B.c[k] = A.c[k]; } // (남의 차는 받은 자리대로)
    swapAll([A.c, A.o], tr, dt, null, ev); swapAll([B.c, B.o], tr, dt, null, []);
    for (const e of ev.splice(0)) lag.push({ at: t + 0.12, on: e.on }); while (lag.length && lag[0].at <= t) { const m = lag.shift(); if (m.on) { swapStart(B.c, B.o); tOn = t; } else { assert.ok(B.c.swap && B.c.swap.mate === B.o); swapEnd(B.c, tr); tEnd = t; } }
    if (px) moved = Math.max(moved, Math.hypot(B.o.x - px[0], B.o.y - px[1])); px = [B.o.x, B.o.y]; if (hp === null && tEnd !== null && !B.o.swap) hp = B.o.dmg.hp;
  }
  assert.ok(tOn !== null && tEnd - tOn > STEAL.dur - 0.1, `${tOn} ${tEnd}`); for (const D of [A, B]) assert.ok(D.c.kind === 'runner' && D.o.kind === 'sport' && !D.c.swap && !D.o.swap, '두 기기에서 똑같이 끝남'); assert.ok(hp === 100, `새 탈것 ${hp}`);
  assert.ok(moved < 2.6, `뺏긴 쪽 순간 이동 ${moved.toFixed(2)}m (끌려 나올 때 ${STEAL.side}m 말고는 없음)`); console.log(`온라인 자리 뺏기: ${(tEnd - tOn).toFixed(1)}초 뒤 끝 소식, 뺏긴 쪽이 한 번에 움직인 거리 최대 ${moved.toFixed(1)}m`);
}
console.log('마라토너 테스트 통과');
