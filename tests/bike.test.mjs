// 오토바이: 윌리(가속 두 번 꾹 · 급가속 · 앞차를 밟고 넘음) · 발차기(3초 옆에 있으면 저절로) · 사고(레이서가 튕겨 나갔다 다시 탐) · 다른 탈것과 부딪힘 · AI · 온라인 표시
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Car, BIKE, collideCars, kickAll, kickHit, besideBike } from '../js/car.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { packCar, applyCar } from '../js/online.js';
import { desertDef } from '../js/desert.js';

const tr = new Track(); tr.rails = new Rails(tr);
const T = buildTerrain(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 240, GO = { steer: 0, gas: 1, brake: 0 };
let S0 = 0, best = 9; // 가장 곧은 자리 (앞 250m)
for (let i = 0; i < tr.count; i += 3) { let d = 0, ok = true; for (let k = 0; k < 250; k += 10) { const m = (i + Math.round(k / tr.seg)) % tr.count; d = Math.max(d, 1 - (tr.tx[i] * tr.tx[m] + tr.ty[i] * tr.ty[m])); if (tr.inGap(tr.s[m])) ok = false; } if (ok && d < best) { best = d; S0 = i; } }
const at = (m) => (S0 + Math.round(m / tr.seg) + tr.count) % tr.count;
const put = (c, i, kmh, off = 0, yaw = 0) => { c.reset(tr.x[i] - tr.ty[i] * off, tr.y[i] + tr.tx[i] * off, Math.atan2(tr.ty[i], tr.tx[i]) + yaw, tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.trackD = off; c.u = kmh / 3.6; c.gear = 4; };
const mk = (k) => { const c = new Car(); c.kind = k; c.autoReturn = false; return c; };
const hold = (c, off) => { const q = tr.closest(c.x, c.y, c.hint, c.z), h = Math.atan2(q.ty, q.tx); let e = h - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); return Math.max(-1, Math.min(1, -(e * 3 + (off - q.d) * 0.12))); }; // 차선 지키기

// 1) 윌리: 꾹 누르는 동안만, 게이지가 다 닳으면 끝, 그냥 달릴 때보다 빨라짐
{
  const a = mk('bike'), b = mk('bike'); put(a, S0, 100); put(b, S0, 100); a.boost.g = 1; let on = 0, wh = 0;
  for (let t = 0; t < 3.5; t += dt) { a.step(dt, { ...GO, steer: hold(a, 0), boost: true }, tr); b.step(dt, { ...GO, steer: hold(b, 0) }, tr); if (a.wheelie) on += dt; wh = Math.max(wh, a.whK); }
  console.log(`윌리 ${on.toFixed(2)}초 · ${a.kmh.toFixed(0)} vs ${b.kmh.toFixed(0)}km/h`);
  assert.ok(Math.abs(on - BIKE.dur) < 0.1 && wh === 1 && a.whK < 1 && a.kmh > b.kmh + 12);
  put(a, S0, 100); a.boostReset(1); for (let t = 0; t < 0.5; t += dt) a.step(dt, { ...GO, boost: true }, tr); for (let t = 0; t < 0.4; t += dt) a.step(dt, GO, tr); assert.ok(!a.wheelie && a.whK === 0 && a.boost.g > 0.8, '떼면 내려옴');
}
// 2) 앞차를 밟고 넘어감: 모든 탈것, 손상 없이 앞지르고 도로에 바로 내려앉음. 윌리가 아니면 그냥 부딪힘
for (const k of ['sport', 'classic', 'horse', 'rc', 'runner', 'sled', 'bike', 'bit']) {
  const a = mk('bike'), o = mk(k); put(a, S0, 110); put(o, at(9), 80); a.boost.g = 1; let hit = 0, top = 0;
  for (let t = 0; t < 2.6; t += dt) { a.step(dt, { ...GO, steer: a.out ? 0 : hold(a, 0), boost: true }, tr); o.step(dt, { steer: hold(o, 0), gas: 0.4, brake: 0 }, tr); hit = Math.max(hit, collideCars(a, o)); if (a.out) top = Math.max(top, a.z - tr.closest(a.x, a.y, a.hint, a.z).z); }
  const d = a.trackS - o.trackS;
  console.log(`${k} 넘기: 높이 ${top.toFixed(2)}m · 앞선 거리 ${d.toFixed(0)}m · 내구도 ${a.dmg.hp.toFixed(0)}/${o.dmg.hp.toFixed(0)}`);
  assert.ok(a.climbs === 1 && hit === 0 && d > 5 && !a.out && !a.falls && a.dmg.hp > 99 && o.dmg.hp > 99, k);
}
{ const a = mk('bike'), o = mk('sport'); put(a, S0, 110); put(o, at(9), 80); let hit = 0; for (let t = 0; t < 1.5; t += dt) { a.step(dt, GO, tr); o.step(dt, { steer: 0, gas: 0.4, brake: 0 }, tr); hit = Math.max(hit, collideCars(a, o)); } assert.ok(hit > 3 && !a.climbs); }
{ const a = mk('bike'), o = mk('classic'); put(a, S0, 110); put(o, at(3), 100); o.robotOn = true; a.boost.on = true; assert.ok(a.wheelie); collideCars(a, o); assert.ok(!a.climb, '로봇은 못 넘음'); }
// 2-1) 밟힌 차는 잠깐만 느려짐 (손상 없음) · 윌리 중엔 핸들이 조금 덜 꺾임
{
  const a = mk('bike'), o = mk('sport'); put(a, S0, 110); put(o, at(9), 90); a.boost.g = 1; let low = 999, t1 = 0;
  for (let t = 0; t < 3; t += dt) { a.step(dt, { ...GO, steer: a.out ? 0 : hold(a, 0), boost: true }, tr); o.step(dt, { steer: hold(o, 0), gas: 0.5, brake: 0 }, tr); collideCars(a, o); if (o.kmh < low) { low = o.kmh; t1 = t; } }
  console.log(`밟힌 차: 90 → ${low.toFixed(0)} → ${o.kmh.toFixed(0)}km/h`); assert.ok(low < 85 && low > 55 && o.kmh > low + 5 && o.dmg.hp === 100);
  const turn = (b) => { const c = mk('bike'); c.reset(0, 0, 0); c.u = 30; c.gear = 4; c.boost.g = 1; for (let t = 0; t < 0.8; t += dt) c.step(dt, { steer: 0.5, gas: 1, brake: 0, boost: b }); return Math.abs(c.delta) / c.maxSteerAngle(); };
  const n = turn(false), w = turn(true); assert.ok(w < n * 0.75 && w > n * 0.6, `${n} ${w}`);
}
// 3) 발차기: 3초 옆에 있으면 저절로, 옆으로 밀리고 휘청거림. 멀거나 앞뒤면 안 참
for (const k of ['sport', 'horse', 'rc', 'runner']) for (const sd of [1, -1]) {
  const a = mk('bike'), o = mk(k), ev = []; put(a, S0, 100, -sd * 0.9); put(o, S0, 100, sd * 0.9); let when = 0, d0 = 0, far = 0, wob = 0;
  for (let t = 0; t < 4.2; t += dt) {
    a.step(dt, { steer: hold(a, -sd * 0.9), gas: a.kmh < 100 ? 1 : 0.2, brake: 0 }, tr); o.step(dt, { steer: hold(o, sd * 0.9), gas: o.kmh < 100 ? 1 : 0.2, brake: 0 }, tr); collideCars(a, o);
    const L = Math.hypot(a.x - o.x, a.y - o.y); kickAll([a, o], dt, null, ev); if (ev.length && !when) { when = t; d0 = L; } if (when && t < when + 0.8) { far = Math.max(far, L); wob = Math.max(wob, o.wobT); }
  }
  console.log(`${k} ${sd > 0 ? '왼쪽' : '오른쪽'} 발차기 ${when.toFixed(2)}초 · ${d0.toFixed(1)} → ${far.toFixed(1)}m`);
  assert.ok(when > 2.9 && when < 3.3 && ev.length === 1 && ev[0].s === sd && ev[0].b === o && far > d0 + 0.8 && wob > 1, k);
}
{ const a = mk('bike'), o = mk('sport'); put(a, S0, 100, 3); put(o, S0, 100, -3); assert.equal(besideBike(a, o), 0, '너무 멂'); put(o, at(8), 100, 3); assert.equal(besideBike(a, o), 0, '앞'); put(o, S0, 100, 1); assert.equal(besideBike(a, o), -1); o.robotOn = true; assert.equal(besideBike(a, o), 0, '무적 로봇'); }
// 4) 사고: 벽에 세게 → 레이서가 튕겨 나가고(부딪히기 전 빠르기), 오토바이는 안 구르고, 다시 타고 달림
{
  tr.rails.reset(); const a = mk('bike'); put(a, S0, 120, 3, 0.6); let ej = null, down = 0, roll = 0;
  for (let t = 0; t < 6; t += dt) { a.step(dt, GO, tr); if (a.ej && !ej) ej = { ...a.ej }; if (a.down) down += dt; roll = Math.max(roll, Math.abs(a.roll || 0)); }
  console.log(`사고: 레이서 ${(Math.hypot(ej.vx, ej.vy) * 3.6).toFixed(0)}km/h로 튕김 · ${down.toFixed(2)}초 누움 · 내구도 ${a.dmg.hp.toFixed(0)} · 지금 ${a.kmh.toFixed(0)}km/h`);
  assert.ok(Math.hypot(ej.vx, ej.vy) * 3.6 > 90 && Math.abs(down - (BIKE.down - BIKE.upT)) < 0.1 && a.falls >= 1 && !a.ej && a.dmg.hp < 95 && roll < 0.7);
  const b = mk('bike'); b.dmg.dead = true; put(b, S0, 60); for (let t = 0; t < 4; t += dt) b.step(dt, GO, tr); assert.ok(b.down && b.ej, '부서지면 누워 있음'); b.dmg.revive(); b.resetToTrack(tr); assert.ok(!b.down && !b.ej);
}
// 5) 온라인: 윌리·쓰러짐이 전해지고, 남의 오토바이가 넘는 동안 내 차는 안 부딪힘. 차인 탈것은 그 기기가 밀림
{
  const a = mk('bike'); put(a, S0, 100); a.boost.on = true; const r = mk('bike'); r.remote = true; applyCar(r, JSON.parse(JSON.stringify(packCar(a, null)))); assert.ok(r.wheelie);
  const o = mk('sport'); put(o, at(2.5), 80); r.hint = S0; assert.equal(collideCars(r, o), 0); assert.ok(!r.climb); a.downT = 2; applyCar(r, packCar(a, null)); assert.ok(r.down && !r.wheelie);
  const b = mk('bike'), f = mk('sport'), ev = []; f.remote = true; put(b, S0, 100, 1); put(f, S0, 100, -1); b.kkO = f; b.kkT = 2.999; const v0 = f.v; kickAll([b, f], dt, null, ev); assert.ok(ev.length === 1 && f.v === v0); f.remote = false; assert.ok(kickHit(f, b, ev[0].s) && Math.abs(f.v) > 5);
}
// 6) AI: 혼자 끝까지 돌고(넘어지지 않음), 느린 앞차를 윌리로 넘음
{
  const a = mk('bike'); a.autoReturn = true; put(a, S0, 60); const d = new Driver(a, tr, line, plan, { level: 'hard' }); let dist = 0; for (let t = 0; t < 75; t += dt) { a.step(dt, d.control(0, [a]), tr); d.watchdog(dt, t); dist += Math.max(0, a.vAlong) * dt; }
  console.log(`AI 75초 ${dist.toFixed(0)}m · 넘어짐 ${a.falls || 0} · 내구도 ${a.dmg.hp.toFixed(0)}`); assert.ok(dist > 2500 && !a.falls);
  const b = mk('bike'), o = mk('sport'); put(b, S0, 110, line[S0]); put(o, at(28), 60, line[at(28)]); b.boost.g = 1; const e = new Driver(b, tr, line, plan); for (let t = 0; t < 4; t += dt) { b.step(dt, e.control(0, [b, o]), tr); o.step(dt, { steer: hold(o, line[o.hint]), gas: 0.15, brake: 0 }, tr); collideCars(b, o); }
  assert.ok(b.climbs === 1 && !b.falls, `AI 넘기 ${b.climbs}`);
}
// 7) (v0.162) 공중 윌리 = 뒤로 한 바퀴: 점프대에서 누르고 있으면 · 앞차를 밟고 넘으면 저절로. 다 돌고 내리면 게이지 보상, 안 넘어짐, 한 번 뜬 동안 한 바퀴. 안 누르면 안 돎
const track2 = (def) => { const t = new Track(def); t.rails = new Rails(t); const g = buildTerrain(t, t.terrainOpts); t.groundAt = g.heightAt; t.ground = makeGround(t, g); return t; };
for (const [name, T2] of [['해안', tr], ['사막', track2(desertDef())]]) for (const [kmh, press] of [[150, 0.05], [190, 0.05], [230, 0.05], [190, 1.1], [190, null]]) {
  const a = mk('bike'), i = Math.round((T2.gap[0] - 55) / T2.seg); T2.rails.reset(); a.reset(T2.x[i], T2.y[i], Math.atan2(T2.ty[i], T2.tx[i]), T2.z[i]); a.hint = i; a.trackS = T2.s[i]; a.u = kmh / 3.6; a.gear = 5; a.boostReset(0.6);
  const ln = (c) => { const q = T2.closest(c.x, c.y, c.hint, c.z), h = Math.atan2(q.ty, q.tx); let e = h - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); return Math.max(-1, Math.min(1, -(e * 3 - q.d * 0.08))); };
  let air = 0, turn = 0, top = 0, g0 = 0, first = 0, last = 0, done = 0; const n0 = a.flipN || 0;
  for (let t = 0; t < 4.5; t += dt) {
    const on = press !== null && a.air && air > press; if (a.air) { air += dt; last = t; first = first || t; }
    const f0 = a.flips || 0, g = a.boost.g; a.step(dt, { steer: a.out ? 0 : ln(a), gas: a.kmh < kmh ? 1 : 0, brake: 0, boost: on }, T2);
    if (a.flip > 0) { turn += dt; top = Math.max(top, a.flip); done = t; } if ((a.flips || 0) > f0) g0 = a.boost.g - g;
  }
  console.log(`${name} ${kmh}km/h ${press === null ? '안 누름' : `${press}초 뒤 누름`}: 공중 ${air.toFixed(2)}초 · 도는 시간 ${turn.toFixed(2)}초 (${(top * 57.3).toFixed(0)}°) · 다 돌고 ${(last - done).toFixed(2)}초 뒤 내려앉음 · 보상 +${g0.toFixed(2)}`);
  assert.ok(!a.falls && a.dmg.hp > 95 && a.flip === 0, '안 넘어짐');
  if (press === null || press > 1) assert.ok((a.flipN || 0) === n0 && !a.flips, '안 누르거나 너무 늦으면 안 돎');
  else assert.ok(a.flipN === n0 + 1 && a.flips === 1 && top > 6.2 && g0 > 0.3 && last - done > 0.05, `${name} ${kmh}`);
}
for (const k of ['sport', 'rc', 'horse', 'sled']) {
  const a = mk('bike'), o = mk(k); tr.rails.reset(); put(a, S0, 110); put(o, at(9), 80); a.boost.g = 1; let turn = 0, air = 0, low = 9, hit = 0;
  for (let t = 0; t < 2.6; t += dt) { a.step(dt, { ...GO, steer: a.out ? 0 : hold(a, 0), boost: true }, tr); o.step(dt, { steer: hold(o, 0), gas: 0.4, brake: 0 }, tr); hit = Math.max(hit, collideCars(a, o)); if (a.air) air += dt; if (a.flip > 0) turn += dt; }
  console.log(`${k} 넘으며 회전: 공중 ${air.toFixed(2)}초 · 도는 시간 ${turn.toFixed(2)}초 · 다 돎 ${a.flips || 0}`); assert.ok(a.climbs === 1 && a.flipN === 1 && a.flips === 1 && !a.falls && hit === 0 && a.dmg.hp > 99, k);
}
{ // 덜 돌고 내려앉음: 보상 없이 바로 섬 · 온라인으로 도는 중인 것도 전해짐
  const a = mk('bike'); put(a, S0, 100); a.boostReset(0.5); a.goOut(a.trackS, tr, false); a.tumble.v[2] = 5.4; a.out.hop = true; a.flipReq = true; let seen = 0; const r = mk('bike'); r.remote = true;
  for (let t = 0; t < 2.5; t += dt) { a.step(dt, GO, tr); if (a.flip > 1 && !seen) { seen = 1; applyCar(r, JSON.parse(JSON.stringify(packCar(a, null)))); assert.ok(r.flipOn, '도는 중'); a.tumble.v[2] = -9; } }
  console.log(`덜 돌고 내려앉음: 다 돎 ${a.flips || 0} · 넘어짐 ${a.falls || 0} · ${a.kmh.toFixed(0)}km/h`); assert.ok(seen && !a.flips && !a.falls && a.flip === 0 && a.dmg.hp > 95);
  applyCar(r, packCar(a, null)); assert.ok(!r.flipOn);
}
// 8) (v0.163 사용자 "잘 하면 더 돌기도 가능하게") 공중에서 가속을 뗐다 다시 누를 때마다 한 바퀴 더 (세 바퀴까지): 보상 80·100%, 너무 늦게 욕심내면 덜 돌아서 보상 없음 (안 넘어짐)
{
  const T2 = track2(desertDef()), run = (kmh, taps, T = T2) => {
    const a = mk('bike'), i = Math.round((T.gap[0] - 55) / T.seg); T.rails.reset(); a.reset(T.x[i], T.y[i], Math.atan2(T.ty[i], T.tx[i]), T.z[i]); a.hint = i; a.trackS = T.s[i]; a.u = kmh / 3.6; a.gear = 5; a.boostReset(0); const g = [0];
    let air = 0, w = 0, n = 0, top = 0, fast = 0; const r = mk('bike'); r.remote = true;
    for (let t = 0; t < 4.5; t += dt) {
      if (a.air) air += dt; const up = n < taps.length && air > taps[n] && w < 0.06; if (up) w += dt; else if (w) { w = 0; n++; } // (0.06초 뗐다 다시 누름)
      if (a.air && !a.flipUsed) a.flipReq = true; if (air > 0.5 && !a.air) { air += 1; if (air > 60) break; } a.step(dt, { steer: 0, gas: up || (air > 0.5 && !a.air) ? 0 : 1, brake: 0 }, T); top = Math.max(top, a.flip); if (a.flipG > 1 && a.flip > 0 && !fast) { fast = 1; applyCar(r, JSON.parse(JSON.stringify(packCar(a, null)))); assert.ok(r.flipOn && r.flipFast); } if (a.flips && !g[0]) g[0] = a.boost.g;
    }
    return { a, air: air % 1 + (air % 1 < 0.7 ? 1 : 0), top: top / 6.2832, g: g[0] };
  };
  for (const [name, T] of [['사막', T2], ['해안', tr]]) for (const kmh of [150, 200, 250]) for (const [taps, want] of [[[], 1], [[0.12], 2], [[0.08, 0.2], 3], [[0.75], 2], [[kmh === 150 ? 1.24 : kmh === 200 ? 1.06 : name === '사막' ? 0.9 : 0.93], 0]]) {
    const { a, air, top, g } = run(kmh, taps, T); console.log(`${name} ${kmh}km/h 다시 누름 ${taps.length}번(${taps.join('·')}): 공중 ${air.toFixed(2)}초 · ${top.toFixed(2)}바퀴 · 성공 ${a.flips || 0}(${a.flipLast || 0}바퀴) · 덜 돎 ${a.flipMiss || 0} · 게이지 ${g.toFixed(2)} · 넘어짐 ${a.falls || 0}`);
    assert.ok(!a.falls && a.dmg.hp > 95 && a.flip === 0 && (want ? a.flips === 1 && a.flipLast === want && top > want - 0.02 && g >= [0.4, 0.8, 1][want - 1] - 1e-6 && !a.flipMiss : !a.flips && a.flipMiss === 1 && g === 0), `${name} ${kmh} ${taps}`);
  }
}
console.log('오토바이 테스트 통과');
