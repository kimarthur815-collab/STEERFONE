// RC카 (v0.131): 큰 차와 부딪히면 날아갔다 저절로 바로 서서 다시 달림 (상대는 거의 안 흔들림) · 잘 부서짐 · 가드레일을 안 뚫음 · 맵 밖에서도 달림 · 거대화 방해
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround, KIND } from '../js/terrain.js';
import { Car, RC, collideCars } from '../js/car.js';
import { AI, racingLine, speedPlan, Driver } from '../js/ai.js';
import { packCar, applyCar } from '../js/online.js';

const tr = new Track(); tr.rails = new Rails(tr);
const T = buildTerrain(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 240;
let S0 = 0, best = 9;
for (let i = 0; i < tr.count; i += 3) { const m = (i + Math.round(120 / tr.seg)) % tr.count, d = 1 - (tr.tx[i] * tr.tx[m] + tr.ty[i] * tr.ty[m]); let ok = true; for (let k = 0; k < 250; k += 4) if (tr.inGap(tr.s[(i + Math.round(k / tr.seg)) % tr.count])) ok = false; if (ok && d < best && Math.abs(tr.z[i] - tr.z[m]) < 1) { best = d; S0 = i; } }
const put = (c, i, kmh, off = 0, yaw = 0) => { c.reset(tr.x[i] - tr.ty[i] * off, tr.y[i] + tr.tx[i] * off, Math.atan2(tr.ty[i], tr.tx[i]) + yaw, tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.u = kmh / 3.6; c.gear = 4; };
const mk = (k) => { const c = new Car(); c.kind = k; c.autoReturn = false; return c; };
const GO = { steer: 0, gas: 1, brake: 0 };

// 1) 뒤에서 차가 들이받음 → 날아가 구르다 저절로 바로 섬
for (const [vb, off, yaw] of [[120, 0, 0], [160, 0.7, 0], [95, -0.5, 0], [200, 0, 0], [140, -0.8, 0]]) {
  const a = mk('rc'), b = mk('sport'); put(a, S0, 60, 0); put(b, (S0 - Math.round(6 / tr.seg) + tr.count) % tr.count, vb, off, yaw);
  let top = 0, flips = 0, back = null, was = true, hit = 0, hb = 0;
  for (let t = 0; t < 7; t += dt) {
    a.step(dt, GO, tr); b.step(dt, { steer: 0, gas: 0.3, brake: 0 }, tr);
    const ub = b.u, h = collideCars(a, b); if (h && !hit) { hit = h; hb = b.dmg.hp; assert.ok(Math.abs(b.u - ub) < 3, `상대는 거의 그대로 ${b.u - ub}`); }
    if (a.out) { const q = tr.closest(a.x, a.y, a.hint, a.z); top = Math.max(top, a.z - q.z); const up = a.tumble.upDot > 0; if (!up && was) flips++; was = up; back = null; assert.ok([a.x, a.y, a.z, a.u, a.r].every(Number.isFinite)); } else if (hit && back === null) back = t;
  }
  console.log(`뒤차 시속 ${vb}km (옆 ${off}m): 세기 ${hit.toFixed(1)} → 높이 ${top.toFixed(1)}m · 뒤집힘 ${flips}번 · 다시 달림 ${back === null ? '-' : back.toFixed(1) + '초'} · 내구도 ${a.dmg.hp.toFixed(0)} / 상대 ${hb.toFixed(1)}`);
  assert.ok(hit > RC.fly && a.flings >= 1 && top > 0.5 && top < 6, '날아감'); assert.ok(back !== null && back < 5.5 || a.dmg.dead || (a.out && a.tumble.upDot > 0.8 && a.speed > 5), '다시 달림'); assert.ok(hb > 97, '상대는 거의 안 닳음');
}
// 2) 가드레일: 세게 박아도 안 뚫림 + 멀쩡할 때 도로에서 얌전함
{
  tr.rails = new Rails(tr); const nb = () => [0, 1].reduce((a, k) => a + tr.rails.broken[k].reduce((x, y) => x + (y ? 1 : 0), 0), 0), b0 = nb(); // (점프대 틈은 처음부터 뚫려 있음)
  const a = mk('rc'); put(a, S0, 160, 3, 0.5); for (let t = 0; t < 3; t += dt) a.step(dt, GO, tr);
  assert.equal(nb(), b0, '안 뚫림'); assert.ok(Math.abs(a.trackD) < tr.wallHalf + 0.1 && a.dmg.hp < 95);
}
// 3) 맵 밖 (평평한 모래): 바로 서서 달리고, 핸들도 도로처럼 먹음
{
  const sand = { wallHalf: 6, groundAt: () => 0, ground: { near: (x, y) => ({ d: 100, px: x, py: y, nx: 0, ny: 1, tx: 1, ty: 0, z: 0, gz: 0, s: 0, i: 0 }), at: (x, y, q, out) => { out.h = 0; out.kind = KIND.sand; out.d = Infinity; out.rz = 0; return out; } } };
  const turn = (k) => { const c = mk(k); c.reset(0, 0, 0, 0); c.u = 15; c.goOut(0, sand, false); let z = 0; for (let t = 0; t < 2; t += dt) { c.step(dt, { steer: -0.3, gas: 0.5, brake: 0 }, sand); z = Math.max(z, Math.abs(c.roll) + Math.abs(c.pitch)); } assert.ok(c.out.upright, k); return [c.heading, z]; };
  const [h1, z1] = turn('rc'), [h2] = turn('sport'); console.log(`모래에서 2초 돌기: RC ${(h1 * 57.3).toFixed(0)}° · 스포츠카 ${(h2 * 57.3).toFixed(0)}° · RC 기울기 ${(z1 * 57.3).toFixed(0)}°`);
  assert.ok(Math.abs(h1 - h2) < 0.5 * Math.abs(h2), '비슷하게 돎'); assert.ok(z1 < 0.5);
}
// 4) (v0.135) 거대화: 가득 차야 씀 · 1m → 6m · 8초 · 무적 · 부딪힌 차는 옆으로 튕겨 느려지지만 계속 달림 · 다시 작아짐 · 온라인
{
  const no = mk('rc'); put(no, S0, 80); no.boost.g = 0.95; no.step(dt, { ...GO, boost: true }, tr); assert.equal(no.bigT, 0, '가득 차야');
  for (const [kind, off, yaw] of [['sport', 0, 0], ['sport', 1.2, 0], ['classic', -1, 0], ['horse', 0.3, 0], ['runner', 0, 0], ['rc', 0, 0], ['sport', 0.5, Math.PI]]) {
    const g = mk('rc'), f = mk(kind), n = (m) => (S0 + Math.round(m / tr.seg) + tr.count) % tr.count;
    put(g, S0, 130); put(f, n(10), yaw ? 60 : 90, off, yaw); g.boost.g = 1; g.step(dt, { ...GO, boost: true }, tr); assert.ok(g.big);
    let t = 0, big = 0, side = 0, low = 1e9, hit = 0, rail = 0; const hp = f.dmg.hp;
    for (; t < 9; t += dt) { g.step(dt, { gas: 0.7, brake: 0, steer: 0 }, tr); f.step(dt, GO, tr); const h = collideCars(g, f); if (h && !hit) hit = t; if (g.big) big += dt; side = Math.max(side, Math.abs(f.trackD - off)); if (hit && t < hit + 2) low = Math.min(low, f.kmh); if (t > 1 && t < 5) assert.ok(Math.abs(g.p.halfLength - 3) < 1e-6, '6m'); if (f.out && !f.flings) rail = 1; }
    console.log(`거대화 → ${kind}${yaw ? ' (정면)' : ''}: 부딪힘 ${hit.toFixed(1)}초 · 옆으로 ${side.toFixed(1)}m · 상대 최저 ${low.toFixed(0)}km/h · 내구도 ${hp.toFixed(0)}→${f.dmg.hp.toFixed(0)} · RC ${g.dmg.hp.toFixed(0)} · 거대 ${big.toFixed(2)}초 · 튕김 ${g.bashes}${rail ? ' · 맵 밖' : ''}`);
    assert.ok(hit > 0 && g.bashes >= 1, '부딪힘'); assert.ok(Math.abs(big - RC.dur) < 0.05 && g.p.halfLength === 0.5 && g.bigK === 0, `${RC.dur}초 뒤 1m`); assert.ok(!g.dmg.dead && !f.dmg.dead, kind);
    if (kind === 'sport' || kind === 'classic') assert.ok(side > 0.8, '옆으로');
  }
  const g = mk('rc'); put(g, S0, 80); g.bigT = 3; const r2 = mk('rc'); r2.remote = true; applyCar(r2, JSON.parse(JSON.stringify(packCar(g, null)))); assert.ok(r2.big); put(r2, S0, 80); collideCars(r2, mk('sport')); assert.equal(r2.p.halfLength, 3);
}
// (v0.161 사용자 요청 "RC카 좀 좋게 만들자") 스포츠카보다 빨리 치고 나가고, 게이지가 fill배 빨리 참
{
  const go = (k) => { const c = new Car(); c.kind = k; c.reset(0, 0, 0, 0); c.boost.g = 0; let z = 0; for (let t = 0; t < 20; t += dt) { c.step(dt, { steer: 0, gas: 1, brake: 0 }); if (!z && c.kmh >= 100) z = t; } return [z, c.boost.g]; };
  const [a, ga] = go('rc'), [b, gb] = go('sport'); console.log(`0→100km/h: RC ${a.toFixed(2)}초 · 스포츠카 ${b.toFixed(2)}초 · 20초 게이지 ${(ga * 100).toFixed(0)}% · ${(gb * 100).toFixed(0)}%`);
  assert.ok(a < b - 0.4); assert.ok(Math.abs(ga / gb - RC.fill) < 0.05);
}
// (v0.161 고침) 해안 점프대: 빠르게 날아도 내려앉으며 구르지 않고 곧 도로로 돌아옴 (예전엔 시속 250km에서 늘 굴렀음)
{
  let g = 1; while (!(tr.inGap(tr.s[g]) && !tr.inGap(tr.s[g - 1]))) g++;
  for (const v of [160, 220, 250, 265]) for (const off of [-2, 0, 2]) {
    const c = mk('rc'); c.abs = true; put(c, (g - Math.round(60 / tr.seg) + tr.count) % tr.count, v, off); const d = new Driver(c, tr, line, plan, { seed: 1 }); let roll = 0, back = 0, flew = false;
    for (let t = 0; t < 6; t += dt) { const k = d.control(0, []); if (t < 1.2) { k.gas = 1; k.brake = 0; } c.step(dt, k, tr); roll = Math.max(roll, Math.abs(c.roll)); if (c.out) flew = true; else if (flew && !back) back = t; }
    assert.ok(flew && roll < 0.5 && back > 0 && back < 4 && c.dmg.hp > 70, `점프 ${v}km/h ${off}m: 기울기 ${(roll * 57.3).toFixed(0)}° · 도로로 ${back.toFixed(1)}초 · 내구도 ${c.dmg.hp.toFixed(0)}`);
  }
  console.log('점프대: 안 구름');
}
// 5) AI: RC카 하나와 다른 차 셋이 2분 동안 달림 — 거대화를 쓰고, 한 바퀴 넘게 감
{
  for (const k in AI.pace) AI.pace[k] = 1; // (v0.251 탈것마다 AI 빠르기 맞춤은 빼고: 앞차를 따라잡아야 거대화를 씀)
  const ks = ['rc', 'sport', 'classic', 'horse'], cs = ks.map((k) => { const c = new Car(); c.kind = k; return c; });
  cs.forEach((c, i) => put(c, (S0 + Math.round((24 - i * 8) / tr.seg)) % tr.count, 0, i % 2 ? 1.8 : -1.8)); put(cs[0], (S0 - Math.round(16 / tr.seg) + tr.count) % tr.count, 0, -1.8);
  const ds = cs.map((c, i) => new Driver(c, tr, line, plan, { level: 'hard', seed: i })); let dist = 0, jam = 0, last = cs[0].trackS;
  for (let t = 0; t < 120; t += dt) {
    cs.forEach((c, i) => { c.step(dt, ds[i].control(0, cs), tr); ds[i].watchdog(dt, t); });
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) collideCars(cs[a], cs[b]);
    let d = cs[0].trackS - last; d -= Math.round(d / tr.length) * tr.length; dist += d; last = cs[0].trackS;
  }
  jam = cs[0].bigs || 0; console.log(`AI 2분: RC ${(dist / tr.length).toFixed(2)}바퀴 · 거대화 ${jam}번(튕긴 차 ${cs[0].bashes}) · 날아감 ${cs[0].flings || 0}번 · 내구도 ${cs.map((c) => c.dmg.hp.toFixed(0)).join('/')}`);
  assert.ok(dist > tr.length * 0.9 || cs[0].dmg.dead); assert.ok(jam >= 1);
}
console.log('RC카 테스트 통과');
