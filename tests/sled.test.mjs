// (v0.142) 루돌프 썰매: 하늘 날기(높이·시간·게이지·차 위로 지나감·가드레일에 안 부딪힘·끊긴 자리 건너기) · 온라인 · AI — node tests/sled.test.mjs
import assert from 'node:assert/strict';
import { Car, SLED, collideCars } from '../js/car.js';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { packCar, applyCar, proxyStep } from '../js/online.js';

const dt = 1 / 240, GO = { steer: 0, gas: 1, brake: 0 }, tr = new Track(), T = buildTerrain(tr);
tr.rails = new Rails(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), mk = (k) => { const c = new Car(); c.kind = k; return c; };
const put = (c, s, kmh, d = 0) => { const i = ((Math.round(s / tr.seg) % tr.count) + tr.count) % tr.count; c.reset(tr.x[i] - tr.ty[i] * d, tr.y[i] + tr.tx[i] * d, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.u = kmh / 3.6; c.gear = 4; };
{ // 1) 앞차 위로 날아 지나감 — 안 부딪히고, 게이지 절반, 정해진 시간 뒤 길에 내려앉음
  const c = mk('sled'), o = mk('sport'), dr = new Driver(c, tr, line, plan, { level: 'easy' }), S0 = 700; put(c, S0, 110); put(o, S0 + 24, 60); c.boost.g = 0.8; let top = 0, hit = 0, air = 0, u = 0;
  for (let t = 0; t < 6; t += dt) { const i = dr.control(0, []); c.step(dt, { ...i, boost: t < 0.2 }, tr); o.step(dt, { steer: 0, gas: 0.2, brake: 0 }, tr); hit = Math.max(hit, collideCars(c, o)); top = Math.max(top, c.z - tr.z[c.hint]); if (c.sky > 0) air += dt; if (t < 3) u = c.trackS - o.trackS; }
  assert.equal(hit, 0); assert.ok(top > SLED.h - 0.1 && top < SLED.h + 0.3, `높이 ${top}`); assert.ok(Math.abs(air - SLED.dur) < 0.05, `시간 ${air}`); assert.ok(u > 3, '앞지름'); assert.ok(Math.abs(c.z - tr.z[c.hint]) < 0.4 && !c.out); assert.equal(c.soars, 1); assert.ok(c.boost.g > 0.25 && c.boost.g < 0.5);
  console.log(`날기: 높이 ${top.toFixed(1)}m · ${air.toFixed(1)}초 · 앞차보다 ${u.toFixed(0)}m 앞`);
}
{ // 2) 나는 동안 길 밖으로 안 나가고 안 닳음
  const c = mk('sled'); put(c, 700, 120); c.boost.g = 1; c.step(dt, { ...GO, boost: true }, tr); for (let t = 0; t < 1; t += dt) c.step(dt, GO, tr); const hp = c.dmg.hp; let far = 0;
  for (let t = 0; t < 2; t += dt) { c.step(dt, { steer: 0.5, gas: 1, brake: 0 }, tr); far = Math.max(far, Math.abs(c.trackD)); assert.ok(!c.out); } assert.equal(c.dmg.hp, hp); assert.ok(far < tr.wallHalf + 0.6, `${far}`);
}
{ // 3) 점프대 끊긴 자리도 날아서 건넘 (느려도)
  const c = mk('sled'), dr = new Driver(c, tr, line, plan, { level: 'easy' }); put(c, tr.gap[0] - 30, 60); c.boost.g = 1; let fell = false;
  for (let t = 0; t < 6; t += dt) { const i = dr.control(0, []); c.step(dt, { steer: i.steer, gas: c.u < 17 ? 1 : 0, brake: 0, boost: t < 0.1 }, tr); if (c.out) fell = true; } assert.ok(!fell && c.trackS > tr.gap[1], `${fell} ${c.trackS}`);
}
{ // 4) 게이지가 모자라면 안 날고, 다른 탈것은 그대로 · 온라인
  const c = mk('sled'); put(c, 700, 90); c.boost.g = 0.3; c.step(dt, { ...GO, boost: true }, tr); assert.equal(c.sky, 0);
  c.boost.reqWas = false; c.boost.g = 1; c.step(dt, { ...GO, boost: true }, tr); for (let t = 0; t < 1.5; t += dt) c.step(dt, GO, tr); const n = mk('sled'); n.remote = true; applyCar(n, JSON.parse(JSON.stringify(packCar(c, null)))); for (let t = 0; t < 1; t += dt) proxyStep(n, dt, tr); assert.ok(n.sky > 0.9);
}
{ // 5) AI: 혼자 한 바퀴 + 앞이 막히면 날아감
  const c = mk('sled'), dr = new Driver(c, tr, line, plan); put(c, tr.length - 20, 0); let t = 0, ok = false, dn = 0; for (; t < 130; t += dt) { c.step(dt, dr.control(0, []), tr); dr.watchdog(dt, t); if (c.out) dn += dt; if (t > 20 && c.trackS < 30) { ok = true; break; } } assert.ok(ok && dn < 6, `${t} ${dn}`); console.log(`AI 한 바퀴 ${t.toFixed(1)}초`);
  const d = mk('sled'), o = mk('sport'), d2 = new Driver(d, tr, line, plan); put(d, 600, 100); put(o, 622, 50, line[Math.round(622 / tr.seg)]); d.boost.g = 0.9; for (let k = 0; k < 4; k += dt) { const q = [d, o]; d.step(dt, d2.control(0, q), tr); o.step(dt, { steer: 0, gas: 0.1, brake: 0 }, tr); collideCars(d, o); } assert.ok(d.soars >= 1, 'AI가 날아감');
}
console.log('썰매 테스트 통과');
