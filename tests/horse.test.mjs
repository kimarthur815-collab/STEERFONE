// 말 (v0.095): 점프(게이지 1/3 · 높이 · 가드레일 넘기) · 험지에서 안 느려짐 · 세게 부딪히면 쓰러졌다 일어남 · 떨어질 부품 없음 · AI 점프 · 온라인 표시
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { Car, HORSE, collideCars } from '../js/car.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { packCar, applyCar } from '../js/online.js';
import { gaitAt } from '../js/horse/motion.js';

const tr = new Track();
tr.rails = new Rails(tr);
const T = buildTerrain(tr);
tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 240;
// 가장 곧은 자리 (앞 120m)
let S0 = 0, best = 9;
for (let i = 0; i < tr.count; i += 3) { const m = (i + Math.round(120 / tr.seg)) % tr.count, d = 1 - (tr.tx[i] * tr.tx[m] + tr.ty[i] * tr.ty[m]); let ok = true; for (let k = 0; k < 150; k += 4) if (tr.inGap(tr.s[(i + Math.round(k / tr.seg)) % tr.count])) ok = false; if (ok && d < best && Math.abs(tr.z[i] - tr.z[m]) < 1) { best = d; S0 = i; } }
const put = (c, i, kmh, off = 0, yaw = 0) => { c.reset(tr.x[i] - tr.ty[i] * off, tr.y[i] + tr.tx[i] * off, Math.atan2(tr.ty[i], tr.tx[i]) + yaw, tr.z[i]); c.hint = i; c.u = kmh / 3.6; c.gear = 4; };
const horse = () => { const c = new Car(); c.kind = 'horse'; c.autoReturn = false; return c; };

// 1) 빠르기는 스포츠카보다 조금 느림 (v0.098 — 숫자는 vehicles.test.mjs), 종류를 바꿔도 값이 되돌아옴
{
  const run = (k) => { const c = new Car(); c.kind = k; c.reset(0, 0, 0); for (let t = 0; t < 20; t += dt) c.step(dt, { steer: 0, gas: 1, brake: 0 }); return c.kmh; };
  const d = run('sport') - run('horse'); assert.ok(d > 1 && d < 20, `조금 느림 ${d.toFixed(1)}`);
  const c = horse(); assert.equal(c.p.halfLength, 1.5); c.kind = 'sport'; assert.equal(c.p.halfLength, 2.25); assert.equal(c.dmg.simple, false);
}
// 2) 점프: 게이지 1/3, 높이 2~3m, 도로에 다시 내려앉음, 누르고 있어도 한 번, 공중에선 게이지가 안 참
{
  const c = horse(); put(c, S0, 90); c.boost.g = 1;
  let top = 0, air = 0, g1 = null;
  for (let t = 0; t < 2.5; t += dt) { c.step(dt, { steer: 0, gas: 1, brake: 0, boost: true }, tr); const q = tr.closest(c.x, c.y, c.hint, c.z); top = Math.max(top, c.z - q.z); if (c.air) air += dt; if (g1 === null) g1 = c.boost.g; }
  console.log(`말 점프: 높이 ${top.toFixed(2)}m · 공중 ${air.toFixed(2)}초 · 게이지 ${c.boost.g.toFixed(3)}`);
  assert.equal(c.hops, 1); assert.ok(top > 2 && top < 3.1, `높이 ${top}`); assert.ok(Math.abs(g1 - 2 / 3) < 0.01); assert.ok(c.boost.g < 0.72, '제 점프로 게이지가 안 참');
  assert.ok(!c.out, '도로로 돌아옴'); assert.ok(c.dmg.hp > 99); assert.ok(!c.down);
  c.boost.g = 0.3; c.step(dt, { steer: 0, gas: 1, boost: false }, tr); c.step(dt, { steer: 0, gas: 1, boost: true }, tr); assert.equal(c.hops, 1, '모자라면 못 뜀');
}
// 2-1) (v0.114 사용자 요청 "말 점프하면 이속 살짝 상승") 뛰는 순간 시속 약 12km 빨라지고, 내려앉아도 뛰기 전보다 빠름
{
  const c = horse(); put(c, S0, 140); c.boost.g = 1; c.gear = 5; let up = null, land = null, was = false;
  for (let t = 0; t < 2 && land === null; t += dt) { const k0 = c.kmh; c.step(dt, { steer: 0, gas: 1, brake: 0, boost: true }, tr); if (c.air && !was) up = c.kmh - k0; if (was && !c.air) land = c.kmh; was = !!c.air; }
  console.log(`말 점프: 뛰는 순간 +${up.toFixed(1)}km/h, 140 → 내려앉을 때 ${land.toFixed(0)}km/h`);
  assert.ok(up > 9 && up < 15 && land > 145 && land < 158);
}
// 3) 가드레일을 안 부수고 넘음 (비스듬히 달리다 점프)
{
  tr.rails.reset();
  const c = horse(); put(c, S0, 80, 3, 0.35); c.boost.g = 1;
  let out = false, brk = false;
  for (let t = 0; t < 1.6; t += dt) { c.step(dt, { steer: 0, gas: 1, brake: 0, boost: true }, tr); if (c.railHit) brk = true; if (Math.abs(c.trackD) > tr.wallHalf + 1) out = true; }
  assert.ok(out && !brk, `가드레일을 넘음 (${c.trackD.toFixed(1)}m)`); assert.equal(c.dmg.hp, 100);
}
// 4) 험지 질주: 모래밭에서도 도로처럼 빨라짐 (스포츠카는 느림), 안 뒤집힘
{
  const sand = { wallHalf: 6, groundAt: () => 0, ground: { near: (x, y) => ({ d: 100, px: x, py: y, nx: 0, ny: 1, tx: 1, ty: 0, z: 0, gz: 0, s: 0, i: 0 }), at: (x, y, q, out) => { out.h = 0; out.kind = KIND.sand; out.d = Infinity; out.rz = 0; return out; } } };
  const run = (k) => { const c = new Car(); c.kind = k; c.autoReturn = false; c.reset(0, 0, 0, 0); c.goOut(0, sand, false); for (let t = 0; t < 8; t += dt) c.step(dt, { steer: t > 6 ? 1 : 0, gas: 1, brake: 0 }, sand); return c; };
  const h = run('horse'), s = run('sport'), r = new Car(); r.reset(0, 0, 0); for (let t = 0; t < 8; t += dt) r.step(dt, { steer: 0, gas: 1, brake: 0 });
  console.log(`모래 8초: 말 ${h.kmh.toFixed(0)} · 스포츠카 ${s.kmh.toFixed(0)} · 도로 ${r.kmh.toFixed(0)}km/h`);
  assert.ok(h.kmh > s.kmh + 25); assert.ok(Math.abs(h.roll) < 0.25 && h.out.upright, '바로 섬');
}
// 5) 세게 부딪힘 → 쓰러짐 → 2.6초 뒤 다시 달림, 부품은 안 떨어짐, 약하게 부딪히면 안 쓰러짐
{
  const a = horse(), b = new Car(); put(a, S0, 80); put(b, S0, 0); b.x += tr.tx[S0] * 3; b.y += tr.ty[S0] * 3;
  for (let t = 0; t < 0.3; t += dt) { a.step(dt, { steer: 0, gas: 1, brake: 0 }, tr); b.step(dt, { steer: 0, gas: 0, brake: 1, hold: true }, tr); collideCars(a, b); }
  assert.ok(a.down, '쓰러짐'); assert.ok(a.dmg.hp < 100); assert.ok(a.dmg.parts.every((x) => x === 0) && !a.dmg.dents.length);
  let t = 0; for (; t < 5 && a.downT > 0; t += dt) a.step(dt, { steer: 0, gas: 1, brake: 0 }, tr);
  assert.ok(t > 1.8 && t < 2.7, `${t.toFixed(2)}초`); const dr = new Driver(a, tr, line, plan, {}); for (let k = 0; k < 480; k++) a.step(dt, dr.control(0, [a]), tr);
  assert.ok(a.kmh > 25, '다시 달림');
  const c = horse(), d = new Car(); put(c, S0, 20); put(d, S0, 0); d.x += tr.tx[S0] * 3.9; d.y += tr.ty[S0] * 3.9;
  for (let k = 0; k < 120; k++) { c.step(dt, { steer: 0, gas: 0, brake: 0 }, tr); collideCars(c, d); } assert.ok(!c.falls, '약하면 안 쓰러짐');
}
// 6) 리타이어: 누워 있음
{ const c = horse(); put(c, S0, 100); c.dmg.hp = 0.5; c.dmg.hit(40, 1.5, 0, 1, 0); assert.ok(c.dmg.dead); for (let k = 0; k < 1500; k++) c.step(dt, { steer: 0, gas: 1, brake: 0 }, tr); assert.ok(c.down && c.kmh < 1); }
// 7) AI: 코스를 잘 돌고, 앞을 막은 멈춘 차를 뛰어넘음
{
  tr.rails.reset();
  const c = new Car(); c.kind = 'horse'; put(c, S0, 100); c.boost.g = 1;
  const b = new Car(); const i = (S0 + Math.round(45 / tr.seg)) % tr.count; put(b, i, 0, line[i]); b.trackS = tr.s[i]; b.trackD = line[i]; b.dmg.dead = true;
  const drv = new Driver(c, tr, line, plan, { level: 'hard' });
  for (let t = 0; t < 4; t += dt) { c.step(dt, drv.control(0, [c, b]), tr); collideCars(c, b); }
  assert.equal(c.hops, 1, 'AI 점프'); assert.equal(c.dmg.hp, 100);
  const d = new Car(); d.kind = 'horse'; put(d, S0, 60); const dr = new Driver(d, tr, line, plan, { level: 'hard' }); let far = 0;
  for (let t = 0; t < 60; t += dt) { d.step(dt, dr.control(0, [d]), tr); far += Math.max(0, d.u) * dt; } assert.ok(far > tr.length && !d.falls && !d.teleported, `AI 한 바퀴 ${far.toFixed(0)}m`);
}
// 8) 온라인 표시, 걸음새
{ const c = horse(); put(c, S0, 50); c.downT = 2; const r = { remote: true }; const p = new Car(); p.remote = true; p.kind = 'horse'; applyCar(p, packCar(c, null)); assert.ok(p.down && !p.air); c.downT = 0; applyCar(p, packCar(c, null)); assert.ok(!p.down); }
{ assert.ok(gaitAt(1.6).duty > 0.5 && gaitAt(30).duty < 0.3); }
console.log('horse ok');
