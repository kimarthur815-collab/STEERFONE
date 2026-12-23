// 8비트 (v0.163): 네모 모양 · 글리치(게이지 절반, 코스를 따라 앞으로, 앞차 통과, 점프대 앞·길 밖에선 안 됨) · 컨티뉴(한 판에 한 번) · 온라인 표시 · 손상에 따라 떨어질 네모 · AI
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Car, BIT, collideCars } from '../js/car.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { packCar, applyCar } from '../js/online.js';
import { CarStats } from '../js/score.js';
import { Recorder } from '../js/replay.js';
import { S, NI, NJ, NK, idx, buildShape, buildDriver, buildWheel, palette, WHEEL } from '../js/bit/shape.js';

const tr = new Track(); tr.rails = new Rails(tr); const T = buildTerrain(tr); tr.groundAt = T.heightAt; tr.ground = makeGround(tr, T);
const line = racingLine(tr), plan = speedPlan(tr, line), dt = 1 / 240, GO = { steer: 0, gas: 1, brake: 0 };
let S0 = 0, best = 9; for (let i = 0; i < tr.count; i += 3) { let d = 0, ok = true; for (let k = 0; k < 250; k += 10) { const m = (i + Math.round(k / tr.seg)) % tr.count; d = Math.max(d, 1 - (tr.tx[i] * tr.tx[m] + tr.ty[i] * tr.ty[m])); } const a = (((tr.gap[0] - tr.s[i]) % tr.length) + tr.length) % tr.length; if (a < 400 || tr.inGap(tr.s[i])) ok = false; if (ok && d < best) { best = d; S0 = i; } }
const at = (m) => (S0 + Math.round(m / tr.seg) + tr.count) % tr.count, mk = (k) => { const c = new Car(); c.kind = k; c.autoReturn = false; return c; };
const put = (c, i, kmh, off = 0) => { c.reset(tr.x[i] - tr.ty[i] * off, tr.y[i] + tr.tx[i] * off, Math.atan2(tr.ty[i], tr.tx[i]), tr.z[i]); c.hint = i; c.trackS = tr.s[i]; c.trackD = off; c.u = kmh / 3.6; c.gear = 4; };
const hold = (c, off) => { const q = tr.closest(c.x, c.y, c.hint, c.z), h = Math.atan2(q.ty, q.tx); let e = h - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); return Math.max(-1, Math.min(1, -(e * 3 + (off - q.d) * 0.12))); };
const run = (c, secs, boost = false, o = null) => { for (let t = 0; t < secs; t += dt) { c.step(dt, { ...GO, steer: hold(c, c._off || 0), boost: typeof boost === 'function' ? boost(t) : boost }, tr); if (o) o.step(dt, { steer: hold(o, o._off || 0), gas: 0.4, brake: 0 }, tr); } };

// 1) 모양: 왼쪽·오른쪽이 같고(계기판 불빛·유리 반짝임·운전석만 다름), 몸통이 한 덩어리로 이어짐, 바퀴 자리는 비어 있음, 색 단계가 차례대로 어두워짐
{
  const { V, keep } = buildShape(); let n = 0, odd = 0; for (let k = 0; k < NK; k++) for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const a = !!V[idx(i, j, k)]; if (a) n++; if (a !== !!V[idx(NI - 1 - i, j, k)]) odd++; }
  const seen = new Uint8Array(V.length), q = [V.findIndex((v) => v)]; seen[q[0]] = 1; let got = 0; while (q.length) { const c = q.pop(); got++; const i = c % NI, j = Math.floor(c / NI) % NJ, k = Math.floor(c / (NI * NJ)); for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const x = i + a, y = j + b, z = k + d; if (x < 0 || y < 0 || z < 0 || x >= NI || y >= NJ || z >= NK) continue; const m = idx(x, y, z); if (V[m] && !seen[m]) { seen[m] = 1; q.push(m); } } }
  console.log(`네모 ${n}개 (한 변 ${S * 100}cm) · 이어진 것 ${got} · 길이 ${(NK * S).toFixed(1)}m`); assert.ok(n > 1800 && odd <= 4 && got === n);
  for (const kc of WHEEL.k) for (let a = -2; a <= 2; a++) for (let b = 0; b < 4; b++) assert.ok(!V[idx(0, b, kc + a)], '바퀴 자리'); assert.ok(keep.some((v, i) => v && V[i]) && buildDriver().head.length > 20 && buildWheel(0).length === 42);
  for (const c of [[0.39, 0.006, 0.012], [0.014, 0.08, 0.38], [0.87, 0.45, 0.004], [0.83, 0.83, 0.79], [0.008, 0.009, 0.011], [0.005, 0.105, 0.048]]) { const P = palette(c), L = (p) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]; assert.ok(L(P[1]) > L(P[2]) && L(P[2]) > L(P[3]) && L(P[3]) > L(P[4]) && P.slice === undefined); }
}
// 2) 글리치: 게이지 절반으로 약 22m 더 앞으로, 차선·빠르기는 그대로, 앞차를 안 부딪히고 지나감. 누르고 있어도 한 번
{
  const a = mk('bit'), b = mk('bit'); a._off = b._off = 2; put(a, S0, 150, 2); put(b, S0, 150, 2); a.boostReset(1); run(a, 1.2, true); run(b, 1.2);
  const d = a.trackS - b.trackS; console.log(`글리치: ${d.toFixed(1)}m 앞 · 게이지 ${a.boost.g.toFixed(2)} · 차선 ${a.trackD.toFixed(2)}m · ${a.kmh.toFixed(0)} / ${b.kmh.toFixed(0)}km/h`);
  assert.ok(a.glitches === 1 && Math.abs(d - BIT.dist) < 1.5 && a.boost.g > 0.49 && a.boost.g < 0.56 && Math.abs(a.trackD - b.trackD) < 0.5 && Math.abs(a.kmh - b.kmh) < 4 && !a.glitch);
  const c = mk('bit'), o = mk('sport'); put(c, S0, 130); put(o, at(11), 90); c.boostReset(1); let hit = 0, god = false; for (let t = 0; t < 1.5; t += dt) { c.step(dt, { ...GO, steer: hold(c, 0), boost: t > 0.05 }, tr); o.step(dt, { steer: hold(o, 0), gas: 0.4, brake: 0 }, tr); hit = Math.max(hit, collideCars(c, o)); if (c.glitch) god = c.dmg.god; }
  console.log(`앞차 통과: ${(c.trackS - o.trackS).toFixed(1)}m 앞섬 · 부딪힘 ${hit}`); assert.ok(hit === 0 && c.trackS - o.trackS > 8 && god && o.dmg.hp === 100 && c.dmg.hp === 100);
  const e = mk('bit'); put(e, S0, 150); e.boostReset(0.3); run(e, 0.5, true); assert.ok(!e.glitches && e.boost.g > 0.29, '게이지 부족');
  const g = mk('bit'), gi = Math.round(((tr.gap[0] - 60 + tr.length) % tr.length) / tr.seg) % tr.count; put(g, gi, 150); g.boostReset(1); run(g, 0.1, true); assert.ok(!g.glitches && g.glNo === 1 && g.boost.g > 0.99, '점프대 앞에선 안 됨');
  const s = mk('bit'); put(s, S0, 15); s.boostReset(1); run(s, 0.2, true); assert.ok(!s.glitches, '느리면 안 됨');
}
// 3) 컨티뉴: 한 판에 한 번, 그 자리에서 · 부서진 걸로 안 셈 → 두 번째는 보통처럼
{
  const a = mk('bit'); a.stats = new CarStats(); put(a, S0, 120); a.boostReset(); a.dmg.hit(90, 2, 0, 1, 0); a.dmg.hit(90, 2, 0, 1, 0); assert.ok(a.dmg.dead && a.canContinue); const s = a.trackS; a.continueHere(tr);
  console.log(`컨티뉴: 내구도 ${a.dmg.hp} · ${a.kmh.toFixed(0)}km/h · 안전 ${a.safeT}초`); assert.ok(!a.dmg.dead && a.dmg.hp === BIT.hp && a.trackS === s && !a.canContinue && a.safeT > 1 && a.kmh > 20);
  a.safeT = 0; a.dmg.god = false; a.dmg.hit(90, 2, 0, 1, 0); assert.ok(a.dmg.dead && !a.canContinue); a.boostReset(); assert.ok(a.canContinue, '새 판이면 다시'); assert.ok(!mk('sport').canContinue);
}
// 4) 온라인·리플레이: 글리치 중인 것이 전해짐
{
  const a = mk('bit'), r = mk('bit'); r.remote = true; put(a, S0, 150); a.boostReset(1); run(a, 0.1, true); assert.ok(a.glitch); applyCar(r, JSON.parse(JSON.stringify(packCar(a, null)))); assert.ok(r.glitch); const o = mk('sport'); put(o, S0, 100); put(r, S0, 100); assert.equal(collideCars(r, o), 0); run(a, 0.6); applyCar(r, packCar(a, null)); assert.ok(!r.glitch);
  const R = new Recorder(); R.reset(1); for (let i = 0; i < 10; i++) R.sample(i / 10, [{ x: i, gl: i > 3 && i < 7, dmg: { hp: 100 } }]); assert.ok(R.pose(0, 0.5, {}).gl && !R.pose(0, 0.9, {}).gl);
}
// 5) AI: 앞을 막은 느린 차를 글리치로 지나가고, 혼자서도 끝까지 안 부딪히고 돎
{
  const a = mk('bit'); a.autoReturn = true; put(a, S0, 60); const d = new Driver(a, tr, line, plan, { level: 'hard' }); let dist = 0; for (let t = 0; t < 75; t += dt) { a.step(dt, d.control(0, [a]), tr); d.watchdog(dt, t); dist += Math.max(0, a.vAlong) * dt; }
  console.log(`AI 75초 ${dist.toFixed(0)}m · 글리치 ${a.glitches || 0}번 · 내구도 ${a.dmg.hp.toFixed(0)}`); assert.ok(dist > 2500 && a.dmg.hp > 90 && a.glitches >= 1);
  const b = mk('bit'), o = mk('sport'); put(b, S0, 110, line[S0]); put(o, at(24), 60, line[at(24)]); b.boost.g = 0.8; const e = new Driver(b, tr, line, plan); for (let t = 0; t < 4; t += dt) { b.step(dt, e.control(0, [b, o]), tr); o.step(dt, { steer: hold(o, line[o.hint]), gas: 0.15, brake: 0 }, tr); collideCars(b, o); }
  console.log(`AI 넘기: 글리치 ${b.glitches || 0} · 내구도 ${b.dmg.hp.toFixed(0)} · ${(b.trackS - o.trackS).toFixed(0)}m 앞`); assert.ok(b.glitches >= 1 && b.trackS > o.trackS);
}
console.log('8비트 테스트 통과');
