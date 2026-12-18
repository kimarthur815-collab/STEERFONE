// 마라토너 (v0.133): 러너스 하이(안 부딪히면 점점 빨라짐) · 얻어 타기 · 부딪히면 나뒹굴다 일어남 · 온라인 표시 · AI
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Car, RUNNER, collideCars, rideAll, jamAll } from '../js/car.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { packCar, applyCar } from '../js/online.js';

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
// 2) 얻어 타기: 앞차 위로 뛰어올라 같이 가다가, 4초 뒤 더 빠르게 앞으로 뛰어내림. 타는 동안 안 부딪히고, 또 누르면 바로 내림
for (const kind of ['sport', 'classic', 'horse', 'rc']) for (const early of [false, true]) {
  const c = mk('runner'), o = mk(kind), dr = new Driver(o, tr, line, plan, { level: 'easy' }); put(c, S0, 110, 0); put(o, at(22), 110, 0.5); c.boost.g = 0.8; c.high = 0.5;
  let on = 0, top = 0, hp = o.dmg.hp, t0 = null, t1 = null, d1 = 0, up = 0, hi = 0;
  for (let t = 0; t < 8; t += dt) {
    const press = t < 0.1 || (early && t > 1.5 && t < 1.6);
    c.step(dt, { ...GO, boost: press }, tr); o.step(dt, dr.control(0, [c, o]), tr); collideCars(c, o); rideAll([c, o], tr);
    if (c.ride) { if (t0 === null) t0 = t; if (c.ride.t > RUNNER.jump + 0.05) { on += dt; const H = Math.hypot(c.x - o.x, c.y - o.y); assert.ok(H < 1.2 && c.z > o.z + 0.1, `위에 있음 ${H}`); } } else if (t0 !== null && t1 === null) { t1 = t; up = c.u - o.u; hi = c.high; }
    if (t1 !== null && t < t1 + 1) d1 = Math.max(d1, ((c.trackS - o.trackS + tr.length * 1.5) % tr.length) - tr.length / 2);
    top = Math.max(top, c.z - tr.closest(c.x, c.y, c.hint, c.z).z);
  }
  console.log(`얻어 타기 ${kind}${early ? ' (일찍 내림)' : ''}: 탄 시간 ${on.toFixed(1)}초 · 내릴 때 +${(up * 3.6).toFixed(0)}km/h · 1초 안에 ${d1.toFixed(0)}m 앞 · 하이 ${hi.toFixed(2)}`);
  assert.ok(hi > 0.5, '하이가 이어짐'); assert.equal(c.rides, 1); assert.ok(early ? on < 1.3 : on > 3.7 && on < 4.1); assert.ok(up > 5 && d1 > 3); assert.equal(o.dmg.hp, hp); assert.ok(!c.ride && Math.abs(c.boost.g - 0.3) < 0.2);
}
// 3) 탈 차가 없거나 사람·로봇이면 게이지를 안 씀, 타고 있던 차가 부서지면 튕겨 내림, 한 차에 한 명
{
  const c = mk('runner'), m = mk('runner'), r = mk('classic'); put(c, S0, 90); put(m, at(10), 90); put(r, at(15), 90); r.robotOn = true; c.boost.g = 1; c.step(dt, { ...GO, boost: true }, tr); rideAll([c, m, r], tr); assert.ok(!c.ride && c.boost.g > 0.99 && c.rideMiss === 1);
  const o = mk('sport'); put(o, at(12), 90); c.step(dt, GO, tr); c.step(dt, { ...GO, boost: true }, tr); rideAll([c, o], tr); assert.ok(c.ride); m.boost.g = 1; put(m, at(2), 90); m.step(dt, { ...GO, boost: true }, tr); rideAll([c, m, o], tr); assert.ok(!m.ride, '한 차에 한 명');
  const a = JSON.parse(JSON.stringify(packCar(c, null))), n = mk('runner'); n.remote = true; applyCar(n, a); assert.ok(n.riding);
  for (let t = 0; t < 1; t += dt) { c.step(dt, GO, tr); o.step(dt, GO, tr); rideAll([c, o], tr); } o.dmg.hp = 0; o.dmg.dead = true; c.step(dt, GO, tr); rideAll([c, o], tr); assert.ok(!c.ride && c.out);
  for (let t = 0; t < 4 && c.out; t += dt) c.step(dt, GO, tr); assert.ok(!c.out, '도로에 내려섬');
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
  for (let t = 0; t < 120; t += dt) { cs.forEach((c, i) => { c.step(dt, ds[i].control(0, cs), tr); ds[i].watchdog(dt, t); }); for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) collideCars(cs[a], cs[b]); jamAll(cs, tr.length); rideAll(cs, tr); hi = Math.max(hi, cs[0].high); cs.forEach((c, i) => { let d = c.trackS - last[i]; d -= Math.round(d / tr.length) * tr.length; dist[i] += d; last[i] = c.trackS; }); }
  console.log(`AI 2분: ${ks.map((k, i) => `${k} ${(dist[i] / tr.length).toFixed(2)}`).join(' · ')}바퀴 · 얻어 타기 ${cs[0].rides || 0}번 · 하이 ${hi.toFixed(2)}`);
  assert.ok(dist[0] > tr.length * 1.2); assert.ok(cs[0].rides >= 1);
}
console.log('마라토너 테스트 통과');
