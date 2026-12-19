// 마라토너 (v0.133): 러너스 하이(안 부딪히면 점점 빨라짐) · (v0.150) 자리 뺏기 · 부딪히면 나뒹굴다 일어남 · 온라인 표시 · AI
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { Car, STEAL, collideCars, rideAll, swapAll, swapStart, swapEnd } from '../js/car.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';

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
// 2) (v0.150) 자리 뺏기: 앞 탈것의 레이서를 끌어내리고 6초 동안 그 탈것을 몲. 끌려난 레이서는 마라토너로 옆에 넘어졌다 달림. 끝나면 제자리로
//    (v0.155) 타는 동안 또 누르면 내리지 않고 그 탈것 능력 (게이지도 탈것을 따라감) — 공중·나는 중이면 내려앉은 뒤에 내림
for (const kind of ['sport', 'classic', 'horse', 'rc', 'sled']) for (const skill of [false, true]) {
  const c = mk('runner'), o = mk(kind), dr = new Driver(o, tr, line, plan, { level: 'easy' }); put(c, S0, 100, 0); put(o, at(18), 100, 0.5); c.boost.g = 0.8; c.high = 0.5; o.boost.g = 0.5;
  const cd = c.dmg, od = o.dmg, cb = c.boost, ob = o.boost, ev = [];
  let on = 0, t0 = null, t1 = null, sOld = 0, run = 0, last = 0, down = 0, px = 0, py = 0, jump = 0, door = 0, n0 = 0, used = false;
  for (let t = 0; t < 12; t += dt) {
    const hold = kind === 'sport' || kind === 'sled', press = t < 0.1 || (skill && t > 1.5 && t < (hold ? 2.5 : 1.6));
    const s0 = o.trackS;
    c.step(dt, { ...GO, boost: press }, tr); o.step(dt, c.swap ? GO : dr.control(0, [c, o]), tr); collideCars(c, o); swapAll([c, o], tr, dt, null, ev);
    if (c.swap && t0 === null) {
      t0 = t; sOld = s0; n0 = ob.n; ob.g = 1; // (뺏은 탈것 게이지가 가득 — 로봇·거대화도 쓸 수 있게)
      assert.equal(c.kind, kind); assert.equal(o.kind, 'runner'); assert.ok(c.dmg === od && o.dmg === cd, '부서짐은 탈것을 따라감'); assert.ok(c.boost === ob && o.boost === cb && Math.abs(cb.g - 0.3) < 0.01, '게이지도 탈것을 따라감');
      let ds = c.trackS - sOld; ds -= Math.round(ds / tr.length) * tr.length; assert.ok(Math.abs(ds) < 1.5, `탈것 자리 그대로 ${ds}`);
      assert.ok(Math.abs(Math.abs(o.trackD - c.trackD) - STEAL.side) < 0.6 && o.downT > 0, '옆에 끌려 나와 넘어짐');
      last = o.trackS;
    }
    if (c.swap) { px = c.x; py = c.y; on += dt; let d = o.trackS - last; d -= Math.round(d / tr.length) * tr.length; run += d; last = o.trackS; if (o.down) down += dt; assert.ok(!o.boost.on, '뺏긴 쪽은 능력 없음'); if (ob.n > n0 || c.robotOn || c.big || c.sky > 0 || c.hopReq || (c.boost.on && t > 1)) used = true; }
    else if (t0 !== null && t1 === null) { t1 = t; jump = Math.hypot(o.x - px, o.y - py); door = Math.hypot(c.x - o.x, c.y - o.y); }
  }
  console.log(`자리 뺏기 ${kind}${skill ? ' (능력 씀)' : ''}: 몬 시간 ${on.toFixed(1)}초 · 끌려난 레이서 ${run.toFixed(0)}m 달림 (쓰러짐 ${down.toFixed(1)}초) · 끝날 때 탈것 ${jump.toFixed(2)}m 움직임, 마라토너는 ${door.toFixed(1)}m 옆`);
  assert.ok(jump < 1.2 && door > 0.6 && door < 2.5, '(v0.154) 탈것은 그 자리에서 돌려줌, 마라토너는 운전석 옆으로');
  assert.ok(on > STEAL.dur - 0.1 && on < STEAL.dur + STEAL.wait + 0.1, `${on}`); assert.equal(used, skill, '두 번 누르면 그 탈것 능력 (내리지 않음)');
  assert.ok(t1 !== null && c.kind === 'runner' && o.kind === kind && c.dmg === cd && o.dmg === od && c.boost === cb && o.boost === ob, '끝나면 원래대로');
  assert.ok(!c.robotOn && !o.robotOn && !(c.skyT > 0) && !(c.bigT > 0), '능력은 내릴 때 끝남');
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
  const od = c.dmg; od.hp = 0; od.dead = true; c.step(dt, GO, tr); swapAll([c, o], tr, dt); assert.ok(!c.swap && !o.swap && c.kind === 'runner' && c.downT > 0 && o.dmg === od && o.dmg.dead, '부서지면 바로 내림 → 탈것은 부서진 채 원래 레이서에게');
  // 온라인: 남의 기기 마라토너 a가 이 기기 차 b를 뺏음 (소식으로 시작) → 이 기기 차만 옆으로 끌려남, 끝 소식이 안 오면 1.5초 더 기다렸다 풂
  const a = mk('runner'), b = mk('classic'); put(a, S0, 90); put(b, at(5), 90, 1); a.remote = true; const ax = a.x;
  swapStart(a, b); assert.ok(a.kind === 'classic' && b.kind === 'runner' && a.x === ax && b.downT > 0);
  let t = 0; for (; t < 16 && a.swap; t += dt) { b.step(dt, GO, tr); swapAll([a, b], tr, dt); } assert.ok(Math.abs(t - STEAL.dur - STEAL.wait - 1.5) < 0.05 && b.kind === 'classic' && a.kind === 'runner', `${t}`);
  const n = mk('runner'); put(n, S0, 90); const x = mk('horse'); put(x, at(6), 90); swapStart(n, x); swapEnd(x, tr); assert.ok(!n.swap && n.kind === 'runner' && x.kind === 'horse', '뺏긴 쪽으로도 풂');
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
// 6) (v0.154) 탈것을 돌려받아 앞으로 옮겨진 레이서: 그사이 출발선을 지났으면 한 바퀴로 셈, 뒤로 옮겨지면 안 셈
{
  const { Race } = await import('../js/race.js');
  const c = mk('sport'), R = new Race(tr, [c], 3), r = R.racer(c), L = tr.length; r.cross = 1; r.bins.fill(1); r.cov = R.nBins; r.lapT0 = 0;
  c.trackS = L - 30; r.lastS = c.trackS; c.trackS = 25; c.teleported = 1; R.jumped(c, L - 30); R.update(dt); assert.equal(r.cross, 2, '출발선을 지남'); assert.ok(r.cov > 0);
  c.trackS = 10; R.jumped(c, 60); assert.equal(r.cross, 2, '뒤로는 안 셈');
}
console.log('마라토너 테스트 통과');
