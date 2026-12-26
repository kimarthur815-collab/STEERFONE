// 필살기 (js/ult): 게이지 채우기(잘 달린 만큼 + 뒤처질수록) · 켜기 · 스포츠카 불길(바퀴 자국 두 줄에 닿은 차만 타고 느려짐)
import assert from 'node:assert/strict';
import { Car } from '../js/car.js';
import { CarStats } from '../js/score.js';
import { ULT, FILL, ultReset, ultAll, ultFill, ultOn, ultHas } from '../js/ult/ult.js';
import { FIRE } from '../js/ult/sport.js';
import { MORPH, THROW, RELEASE, throwPhase, grab, heldAt, gripOf, leapSeen, canThrow, throwTarget } from '../js/ult/classic.js';
import { HERD, PACK, herdAt } from '../js/ult/horse.js';
import { ICE, Frost, iceGrip } from '../js/ult/sled.js';
import { EJECT, COME, ejectAir, ejectNo, ejectTarget, ejectSee, ejectLook, ejectSlow, rocketAt, hushK, hushWorld, fuseLeft, stickReach, BEEPS } from '../js/ult/bike.js';
import { RUSH, rushIn, rushK, rushSlow, rushTime, rushWorld, rushSees, rushHop } from '../js/ult/runner.js';
import { Track } from '../js/track.js';
import { Online, packCar, applyCar, proxyStep } from '../js/online.js';
import { Recorder } from '../js/replay.js';

const DT = 1 / 240, flat = null;
const mk = (id, kind, x, y = 0, u = 40) => { const c = new Car(); c.kind = kind; c.reset(x, y, 0); c.u = u; c.meta = { id }; c.stats = new CarStats(); ultReset(c); return c; };
const ctx = (o = {}) => ({ on: true, now: 0, t: 10, ev: [], rank: () => 0, prog: null, ok: () => true, ai: () => false, ...o });
const roll = (cars, X, sec, f = null) => { for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of cars) { c.x += c.u * DT; } if (f) f(i); ultAll(cars, flat, DT, X); } };

{ // 저절로 차는 빠르기: 1등 < 꼴찌, 출발 전(on: false)엔 안 참
  const a = mk('a', 'sport', 0), b = mk('b', 'sport', 500), X = ctx({ rank: (c) => (c === a ? 0 : 1) });
  roll([a, b], X, 10);
  assert.ok(Math.abs(a.ult.g - (10 * FILL.time[0]) / ULT.sport.cost) < 0.005, `1등 ${a.ult.g}`);
  assert.ok(Math.abs(b.ult.g - (10 * FILL.time[1]) / ULT.sport.cost) < 0.005, `꼴찌 ${b.ult.g}`);
  const c = mk('c', 'sport', 0); roll([c], ctx({ on: false }), 5); assert.equal(c.ult.g, 0);
}
{ // 추월: 뒤에 있다가 앞으로 나가면 한 번, 같은 차는 20초 안엔 다시 안 침
  const a = mk('a', 'sport', 0, 0, 40), b = mk('b', 'sport', 10, 5, 38), X = ctx({ prog: (c) => c.x });
  roll([a, b], X, 8);
  assert.equal(a.ult.add && a.ult.add.why, '추월'); assert.equal(a.ult.adds, 1);
  a.x = b.x - 5; roll([a, b], X, 0.3); a.x = b.x + 5; roll([a, b], X, 0.3); assert.equal(a.ult.adds, 1, '금방 다시 앞지른 건 안 침');
}
{ // 드리프트 평가 · 부수기
  const a = mk('a', 'sport', 0), b = mk('b', 'classic', 300), X = ctx();
  roll([a, b], X, 0.2); a.stats.rated = { n: 1, rate: 'PERFECT', pts: 1, raw: 1, turn: 90 }; const g = a.ult.g; roll([a, b], X, 0.2);
  assert.ok(a.ult.g - g > ((90 * FILL.drift.turn * FILL.drift.PERFECT) / ULT.sport.cost) * 0.99); assert.equal(a.ult.add.why, '드리프트');
  { const n = a.ult.adds, h = a.ult.g; a.stats.rated = { n: 2, rate: 'GREAT', pts: 9, raw: 9, turn: 0 }; roll([a, b], X, 0.2); assert.equal(a.ult.adds, n, '굽이를 안 돌았으면 안 참'); assert.ok(a.ult.g - h < 0.003); }
  b.stats.contact('a', X.t); b.dmg.hp -= 20; const g2 = a.ult.g; roll([a, b], X, 0.2); assert.ok(a.ult.g - g2 > ((20 * FILL.dealt) / ULT.sport.cost) * 0.99, '깎은 만큼');
}
{ // 켜기: 다 차야 켜짐, dur초 뒤 꺼짐, 켜져 있는 동안은 안 참 · 부서지면 바로 끝
  const a = mk('a', 'sport', 0), X = ctx();
  a.ult.req = true; roll([a], X, 0.1); assert.ok(!ultOn(a), '덜 찼으면 안 켜짐');
  ultFill(a, 1000); assert.equal(a.ult.g, 1); a.ult.req = true; roll([a], X, 0.02); assert.ok(ultOn(a)); assert.equal(a.ult.g, 0); assert.equal(X.ev.length, 1);
  assert.equal(a._bst, FIRE.force); roll([a], X, 3); assert.equal(a.ult.g, 0); roll([a], X, FIRE.dur - 2.9); assert.ok(!ultOn(a)); assert.equal(a._bst, 1);
  ultFill(a, 1000); a.ult.req = true; roll([a], X, 0.02); a.dmg.blast(); roll([a], X, 0.02); assert.ok(!ultOn(a), '부서지면 끝'); assert.equal(a.ultF, 1);
}
{ // 자리를 뺏거나 뺏긴 동안은 못 씀
  const a = mk('a', 'sport', 0); a.swap = { thief: true }; assert.ok(!ultHas(a)); ultFill(a, 1000); assert.equal(a.ult.g, 0);
}
// 불길: 앞차가 낸 자국을 따라 달리는 차
const burn = (kind, y, o = {}) => {
  const a = mk('a', 'sport', 0), b = mk('b', kind, -20, y), X = ctx({ rank: () => 0 }); ultFill(a, 1000); a.ult.req = true; if (o.prep) o.prep(a, b);
  let hot = 0; roll([a, b], X, 3, () => { if (b.burnT > 0) hot += DT; if (o.each) o.each(a, b); }); return { hp: b.dmg.hp, hot, own: a.burnT, a, b };
};
{
  const r = burn('classic', 0); assert.ok(r.hot > 2, `탄 시간 ${r.hot}`); assert.ok(r.hp < 100 - (FIRE.hp * 1.8) / 1.3 && r.hp > 60, `내구도 ${r.hp}`); assert.equal(r.own, 0, '제 불엔 안 탐'); assert.equal(r.b.stats.by, 'a', '누가 태웠는지');
  assert.equal(burn('classic', 2.6).hp, 100, '옆으로 비켜 가면 안 탐'); assert.ok(burn('classic', 1.6).hp < 100, '한쪽 바퀴 자국만 밟아도 탐');
  assert.equal(burn('bike', 0).hp, 100, '오토바이는 두 줄 사이로 지나감'); assert.ok(burn('bike', 0.8).hp < 100, '줄 위로 가면 탐');
  assert.equal(burn('horse', 0, { each: (a, b) => { b.z = 1.8; } }).hp, 100, '위로 뛰면 안 닿음');
  assert.equal(burn('classic', 0, { each: (a, b) => { b.dmg.god = true; } }).hp, 100, '무적이면 안 탐');
  const s = burn('sport', 0, { prep: (a, b) => { ultFill(b, 1000); b.ult.req = true; } }); assert.equal(s.hp, 100, '불길을 쓰는 스포츠카끼리는 안 탐');
}
{ // 다 탄 자국은 안 뜨거움
  const a = mk('a', 'sport', 0), b = mk('b', 'classic', -4000), X = ctx(); ultFill(a, 1000); a.ult.req = true; roll([a, b], X, 1); a.u = 0; a.x = 9000; a.ult.t = 0; roll([a, b], X, FIRE.life + 0.1); b.x = 20; b.u = 0; roll([a, b], X, 0.3); assert.equal(b.dmg.hp, 100);
}
{ // 타는 동안 느려짐: 같은 힘으로 달려도 안 타는 차보다 뒤처짐 (평지 시험 코스)
  const { Track } = await import('../js/track.js'); const T = new Track(), run = (hot) => { const c = new Car(); c.kind = 'sport'; c.abs = false; const g = 200; c.reset(T.x[g], T.y[g], Math.atan2(T.ty[g], T.tx[g]), T.z[g]); c.hint = g; c.u = 50; for (let i = 0; i < 240; i++) { if (hot) c.burnK = 1; c.step(DT, { steer: 0, gas: 1, brake: 0 }, T); } return c.u; };
  const cold = run(false), hot = run(true); assert.ok(cold - hot > 3 && hot > FIRE.floor, `${cold.toFixed(1)} → ${hot.toFixed(1)}`);
}
// 클래식 '변신' (v0.245 진짜 코스에서): 누르면 로봇 → 한 번 더 누르면 앞차를 던짐
{
  const T = new Track(), at = (c, i, d = 0, kmh = 150) => { i = (i + T.count) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; };
  const go = (c, v) => { const j = (c.hint + 9 + Math.round(c.kmh / 11)) % T.count, d = Math.atan2(T.y[j] - c.y, T.x[j] - c.x) - c.heading, w = Math.atan2(Math.sin(d), Math.cos(d)); return { steer: Math.max(-1, Math.min(1, -2.6 * w)), gas: c.kmh < v ? 1 : 0, brake: 0 }; };
  const run = (cars, X, sec, f = null) => { for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of cars) if (!c.remote) c.step(DT, go(c, 150), T); ultAll(cars, T, DT, X); if (f && f(i) === false) return; } };
  const gap = (a, b) => { let d = b.trackS - a.trackS; return d - Math.round(d / T.length) * T.length; };
  const pair = (kind = 'sport', m = 30, i = 200) => { const a = mk('a', 'classic', 0), b = mk('b', kind, 0); at(a, i, -1); at(b, i + Math.round(m / T.seg), 2); ultFill(a, 1000); return [a, b]; };
  const morph = (a, all, X, sec = MORPH.up + 0.1) => { a.ult.req = true; run(all, X, sec); assert.ok(ultOn(a) && a.robotOn, '로봇'); a.boost.g = 1; a.thrT = 0.5; }; // (변신 → 다 일어선 뒤 로봇 팔을 씀 — 누른 걸 js/classic/arm.js armAll이 thrT로 바꿈)
  { // 변신: 앞에 차가 없어도 됨. dur초 동안 로봇(무적·미는 힘) → 차로. 다 일어서기 전에는 안 던짐
    const a = mk('a', 'classic', 0), X = ctx(); at(a, 200, 0); ultFill(a, 1000); a.ult.req = true; run([a], X, 0.3); assert.ok(ultOn(a) && a.robotOn && a.dmg.god && a.ultF === MORPH.force); assert.equal(X.ev.length, 1);
    assert.ok(a.boost.g >= 0.5, '변신하면 한 번은 던질 게이지'); run([a], X, 1); a.thrT = 0.5; run([a], X, 0.05); assert.equal(a.ult.nos, 1, '던질 차가 없음'); assert.ok(a.boost.g >= 0.5, '못 던지면 게이지는 그대로'); assert.equal(a.ult.no, 'none'); assert.ok(!a.th && ultOn(a) && a.robotOn, '로봇은 그대로'); run([a], X, MORPH.dur - 1.5); assert.ok(a.robotOn); run([a], X, 0.3); assert.ok(!ultOn(a) && !a.robotOn && a.ultF === 1, '끝나면 차로');
    const [p, q] = pair(), Y = ctx(); p.ult.req = true; run([p, q], Y, 0.3); run([p, q], Y, 0.1); assert.ok(!canThrow(p, [p, q], T, Y)); run([p, q], Y, 1); assert.ok(canThrow(p, [p, q], T, Y)); assert.equal(p.ult.aim, q, '노리는 차 표시'); p.ult.req = true; run([p, q], Y, 0.1); assert.ok(!p.th, '필살기 단추로는 안 던짐');
    { const [p, q] = pair(), Y = ctx(); p.ult.req = true; run([p, q], Y, 0.3); p.thrT = 1.4; run([p, q], Y, 0.3); assert.ok(!p.th && !p.throws, '일어서는 동안은 안 던짐'); run([p, q], Y, 0.7); assert.equal(p.throws, 1, '일어서면 기억해 둔 대로 던짐'); assert.ok(p.boost.g < 0.1, '게이지 절반'); }
    { const [p, q] = pair(), Y = ctx(); p.boost.g = 1; p.ult.req = true; run([p, q], Y, 1.3); p.thrT = 0.5; run([p, q], Y, 3.5); at(q, p.trackS + 24); p.thrT = 0.5; run([p, q], Y, 0.2); assert.equal(p.throws, 2, '게이지가 가득이면 두 번'); }
  }
  { // 뒤차와 못 던지는 상대: 안 던져지고 다시 누를 수 있음
    { const [a, b] = pair(), X = ctx(); at(b, 200 - 20); morph(a, [a, b], X); run([a, b], X, 0.1); assert.ok(!a.th && !a.throws, '뒤차는 안 던짐'); }
    for (const f of [(c) => { c.robotOn = true; }, (c) => { c.bigT = 5; c.kind = 'rc'; }, (c) => { c.safeT = 9; }, (c) => { c.dmg.blast(); }]) { const [p, q] = pair(), X = ctx(); morph(p, [p], X); f(q); ultAll([p, q], T, DT, X); assert.ok(!p.th && ultOn(p) && p.robotOn, '못 던지는 상대'); assert.ok(!canThrow(p, [p, q], T, X)); }
  }
  for (const kind of ['sport', 'horse', 'sled', 'bike', 'rc', 'runner', 'bit', 'classic']) { // 뛰어들어 움켜쥐고 넘겨 던짐 → 뒤로 날아가 바퀴로 내려앉음
    const [a, b] = pair(kind), X = ctx(), got = [], jump = []; X.grab = (p, q) => got.push([p, q]); X.leap = (p, q) => jump.push([p, q]); morph(a, [a, b], X); const t0 = X.now; let top = 0, last = null, far = 0, seen = 0, landed = 0; const g0 = gap(a, b);
    run([a, b], X, 3.6, () => { const c = [b.x, b.y, b.z]; if (last) far = Math.max(far, Math.hypot(c[0] - last[0], c[1] - last[1], c[2] - last[2])); last = c; seen = Math.max(seen, throwPhase(a)); if (b.held || b.thrown) { top = Math.max(top, b.z - T.z[b.hint]); assert.ok(b.passT > 0 && b.dmg.god, '들려 있는 동안은 안 부딪힘'); } else if (b.tosses && !landed) landed = X.now - t0; });
    assert.equal(jump.length, 1, '뛰어든다는 소식'); assert.equal(got.length, 1, `${kind} 움켜쥠`); assert.ok(g0 > 20 && gap(a, b) < -20, `${kind} 뒤로 ${gap(a, b).toFixed(1)}`); assert.ok(top > 5 && top < 13, `${kind} 높이 ${top.toFixed(1)}`); assert.ok(far < 1, `${kind} 껑충 ${far.toFixed(2)}`); assert.ok(seen > 3.9);
    assert.ok(landed > 1.5 && landed < 3.4, `${kind} ${landed}`); assert.ok(!b.held && !b.thrown && Math.abs(b.pitch) < 0.4 && !b.dmg.god, kind); assert.ok(b.dmg.hp < 95 && b.dmg.hp > 40, `${kind} 내구도 ${b.dmg.hp}`); assert.equal(b.stats.by, 'a', '던진 쪽이 깎은 것'); assert.ok(b.u > 2 && Number.isFinite(b.x)); assert.ok(a.robotOn && a.dmg.hp === 100);
    at(b, a.hint + 14, 1); assert.equal(a.th, null); a.boost.g = 0.3; a.thrT = 0.3; run([a, b], X, 0.2); assert.ok(!a.th && a.throws === 1, '게이지가 모자라면 안 던짐'); run([a, b], X, MORPH.dur); assert.ok(!ultOn(a) && !a.robotOn && a.ultF === 1, `${kind} 끝나면 차로`);
  }
  { // 시간이 거의 끝날 때 던져도 다 던지고 조금 더 로봇
    const [a, b] = pair(), X = ctx(); a.ult.req = true; run([a, b], X, MORPH.dur - 0.2); a.thrT = 0.5; let after = 0; run([a, b], X, 4, () => { if (a.throws && !(a.th && a.th.ph < 2) && a.robotOn) after += DT; }); assert.equal(b.tosses, 1); assert.ok(after > MORPH.left - 0.2 && after < MORPH.left + 0.3, `${after}`); assert.ok(!a.robotOn);
  }
  { // 뛰어드는 사이에 상대가 못 던질 차가 되면 그냥 내려앉고, 로봇인 채로 다시 던질 수 있음
    const [a, b] = pair(), X = ctx(); morph(a, [a, b], X); run([a, b], X, 0.2); assert.ok(a.th && throwPhase(a) > 0 && throwPhase(a) < 1); b.robotOn = true; let dz = 0, z = a.z; run([a, b], X, 0.7, () => { dz = Math.max(dz, Math.abs(a.z - z)); z = a.z; b.robotOn = true; }); assert.ok(ultOn(a) && a.robotOn && !a.th && !b.held); assert.ok(dz < 0.12 && Math.abs(a.z - T.z[a.hint]) < 0.05, `공중에서 뚝 안 떨어짐 ${dz}`); b.robotOn = false; at(b, a.hint + 14, 1); assert.ok(a.boost.g > 0.95, '못 쥐었으면 게이지를 돌려줌'); a.thrT = 0.5; run([a, b], X, 0.3); assert.equal(a.throws, 2, '다시 던짐');
  }
  if (T.gap) for (const v of [90, 150, 200]) for (let i = -110; i < 10; i += 12) { // 점프대·끊긴 길에는 안 내려앉음
    const [a, b] = pair('sport', 20, Math.round(T.gap[0] / T.seg) + i); if (T.inGap(b.trackS) || T.inGap(a.trackS)) continue; a.u = b.u = v / 3.6; const X = ctx(); morph(a, [a, b], X, DT); a.ult.t = MORPH.dur - MORPH.up - 0.01; let was = false, ok = null; run([a, b], X, 3.6, () => { if (b.thrown) was = true; else if (was) { ok = !T.inGap(b.trackS) && Math.abs(b.trackD) < T.roadHalf; return false; } return true; }); assert.ok(ok !== false, `점프대 ${v} ${i}`);
  }
  { // 온라인: 남의 로봇이 움켜쥐었다는 소식을 받으면 그때부터 이 기기에서 같은 셈으로 (남의 차 자리는 고정해 둠)
    const [a, b] = pair('sport', 4); a.remote = true; a.ult.t = 7; a.ult.k = 'classic'; a.robotOn = true; leapSeen(a, b); { const x = a.x; run([a, b], ctx(), 0.2); assert.ok(throwPhase(a) > 0.2 && throwPhase(a) < 1 && a.x === x, '뛰어드는 몸짓만 (자리는 받은 대로)'); } at(b, a.hint + 2, 2); grab(a, b); const X = ctx(); let t = 0; run([a, b], X, 3.2, () => { a.ult.t = Math.max(0.5, a.ult.t); if (b.held || b.thrown) t += DT; }); assert.ok(t > RELEASE + 1 && !b.held && !b.thrown); assert.ok(b.dmg.hp < 95); assert.equal(b.stats.by, 'a');
  }
  { // 온라인: 던지는 쪽 화면 — 남의 차가 던져지는 동안은 받은 자리로 안 끌려가고 이 기기에서 날아감 → 내려앉은 뒤 다시 받은 자리로
    const [a, b] = pair('sport', 6), X = ctx(); b.remote = true; const pk = () => { const q = packCar(b); q[0] = b.x + 30; return q; }; applyCar(b, packCar(b)); morph(a, [a, b], X, DT); a.ult.t = MORPH.dur - MORPH.up - 0.01; let far = 0, last = null, hp = b.dmg.hp;
    run([a, b], X, 3.4, (i) => { proxyStep(b, DT, T); if (b.held || b.thrown) { if (i % 8 === 0) applyCar(b, pk()); if (last) far = Math.max(far, Math.hypot(b.x - last[0], b.y - last[1])); last = [b.x, b.y]; } else last = null; }); assert.ok(b.tosses === 1 && far < 1, `${far}`); assert.equal(b.dmg.hp, hp, '내구도는 그 차를 모는 기기가');
  }
  { // 온라인 소식: 친구가 움켜쥔 것을 방장이 받고 다른 친구에게 전함 · 남의 이름으로 보낸 것은 버림
    const conn = (peer) => { const h = {}, sent = []; return { peer, metadata: { role: 'racer', ch: 'ctl', ver: '9', map: 'desert', car: 'rc', color: 0 }, open: true, sent, on(e, f) { (h[e] ||= []).push(f); }, send(m) { sent.push(m); }, close() {}, fire(e, ...a) { for (const f of h[e] || []) f(...a); } }; };
    const h = {}, on = new Online({ code: 'HOST1', on(e, f) { h[e] = f; } }, '9', 'desert'), got = []; on.create(); on.on('ctl', (m) => got.push(m)); const [p, q] = ['steerfone-AAA', 'steerfone-BBB'].map((n) => { const c = conn(n); h.racer(c); c.fire('open'); return c; });
    p.fire('data', { t: 'throw', a: 'p1', b: 'a0' }); p.fire('data', { t: 'throw', a: 'p2', b: 'p1' }); const M = { t: 'throw', a: 'p1', b: 'a0', j: 0 }; assert.deepEqual(got, [M]); assert.deepEqual(q.sent.filter((m) => m.t === 'throw'), [M]); assert.equal(p.sent.filter((m) => m.t === 'throw').length, 0); on.sendThrow({ a: 'p0', b: 'p2' }); assert.deepEqual(q.sent.at(-1), { t: 'throw', a: 'p0', b: 'p2', j: 0 }); on.sendThrow({ a: 'p0', b: 'p2', j: 1 }); assert.equal(q.sent.at(-1).j, 1); for (const L of on.links.values()) clearInterval(L.timer);
  }
  { // 리플레이: 로봇의 단계는 이어서, 끝나면 바로 0 · 뒤집히는 차의 앞뒤 각은 짧은 쪽으로
    const R = new Recorder(); R.reset(1); for (let i = 0; i < 60; i++) { const t = i / 30; R.sample(t, [{ x: 0, y: 0, z: 0, pitch: Math.atan2(Math.sin(t * 7), Math.cos(t * 7)), th: t < 1 ? t * 3.9 : 0, tk: 4 }]); } const o = R.pose(0, 0.5167, {}); assert.ok(Math.abs(o.th - 0.5167 * 3.9) < 0.02 && o.tk === 4); assert.ok(R.pose(0, 0.985, {}).th < 0.1 || R.pose(0, 0.985, {}).th > 3.6);
    for (let t = 0.1; t < 1.9; t += 0.013) { const e = R.pose(0, t, {}).pitch - t * 7; assert.ok(Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) < 0.03, `${t}`); }
  }
  { // 손과 쥔 자리: 움켜쥔 동안 꽁무니 바로 뒤에 서고, 놓을 땐 머리 위
    const H = { g: gripOf('sport'), d0: gripOf('sport')[0] + THROW.stand }, p = heldAt(0, H), q = heldAt(RELEASE, H, {}); assert.ok(Math.abs(p.f - H.d0) < 0.01 && p.z === 0 && p.p === 0); assert.ok(q.p > 1.4 && q.z > 5);
  }
}
// 말 '말 떼' (진짜 코스에서)
{
  const T = new Track(), L = T.length, at = (c, i, d = 0, kmh = 140) => { i = (i + T.count) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; };
  const go = (c) => { const j = (c.hint + 9 + Math.round(c.kmh / 11)) % T.count, d = Math.atan2(T.y[j] - c.y, T.x[j] - c.x) - c.heading, w = Math.atan2(Math.sin(d), Math.cos(d)); return { steer: Math.max(-1, Math.min(1, -2.6 * w)), gas: c.kmh < 140 ? 1 : 0, brake: 0 }; };
  const gap = (a, b) => { const d = b.trackS - a.trackS; return d - Math.round(d / L) * L; };
  const race = (kinds, f = null, sec = 7.5) => { const a = mk('a', 'horse', 0), B = kinds.map((k, i) => mk(`b${i}`, k, 0)), X = ctx(), all = [a, ...B]; at(a, 300, -1); B.forEach((b, i) => at(b, 300 + 20 + 30 * i, [2, -2.4, 0.3][i % 3])); if (f) f(a, B); const g0 = B.map((b) => gap(a, b)); ultFill(a, 1000); a.ult.req = true; for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of all) c.step(DT, go(c), T); ultAll(all, T, DT, X); } return { a, B, g0, g1: B.map((b) => gap(a, b)) }; };
  { const r = race(['sport', 'classic', 'bit']); r.B.forEach((b, i) => { assert.ok(b.tramples >= 1, `${i} 받힘`); assert.ok(r.g0[i] - r.g1[i] > 25, `${i} 뒤처짐 ${r.g0[i].toFixed(0)} → ${r.g1[i].toFixed(0)}`); assert.ok(b.dmg.hp < 93 && b.dmg.hp > 60, `${i} 내구도 ${b.dmg.hp}`); assert.equal(b.stats.by, 'a'); }); assert.equal(r.a.dmg.hp, 100, '주인은 안 받힘'); assert.ok(!ultOn(r.a) && !r.a.herd && r.a.ultF === 1); }
  { const r = race(['horse', 'bike', 'sled']); r.B.forEach((b) => assert.ok(b.falls >= 1 || b.tramples >= 1, b.kind)); }
  { const r = race(['classic', 'sport'], (a, B) => { B[0].robotOn = B[0].ultR = true; B[1].trackS -= 60; at(B[1], 300 - 60, 0); }); assert.equal(r.B[0].tramples || 0, 0, '로봇은 안 밀림'); assert.equal(r.B[0].dmg.hp, 100); assert.equal(r.B[1].tramples || 0, 0, '뒤차는 안 받힘'); }
  { // 떼는 내 옆을 비켜 가고, 길 밖으로 안 나가고, 갑자기 옮겨 가지 않음
    const a = mk('a', 'horse', 0); at(a, 700, 4.6); ultFill(a, 1000); a.ult.req = true; const X = ctx(), P = {}, last = PACK.map(() => null); let near = 9;
    for (let i = 0; i < HERD.dur / DT - 2; i++) { X.now += DT; a.step(DT, go(a), T); ultAll([a], T, DT, X); if (!a.herd) break; for (let k = 0; k < PACK.length; k++) { herdAt(a.herd, k, T, P); assert.ok(Math.abs(P.d) <= T.wallHalf - 1.2); let ds = P.s - a.trackS; ds -= Math.round(ds / L) * L; if (Math.abs(ds) < 0.6) near = Math.min(near, Math.abs(P.d - a.trackD)); if (last[k] !== null) assert.ok(Math.abs(P.d - last[k]) < 0.6, `${k} 옆으로 ${(P.d - last[k]).toFixed(2)}`); last[k] = P.d; } }
    assert.ok(near > 1.4, `내 옆 ${near.toFixed(2)}m`);
  }
  { // 온라인: 남의 말이 쓰기 시작했다는 상태만 받아도 이 기기에서 떼가 나와 내 차를 받음
    const a = mk('a', 'horse', 0), b = mk('b', 'sport', 0), X = ctx(); at(a, 300, -1); at(b, 322, 1); a.remote = true; a.ult.t = HERD.dur - 0.1; a.ult.k = 'horse'; a.ult.n = 1; let on = false; for (let i = 0; i < 4 / DT; i++) { X.now += DT; X.t += DT; b.step(DT, go(b), T); a.x += 0; ultAll([a, b], T, DT, X); on = on || !!a.herd; } assert.ok(on && b.tramples >= 1); assert.equal(b.stats.by, 'a');
  }
}
// 썰매 '빙판' (진짜 코스에서)
{
  const T = new Track(), at = (c, i, d = 0, kmh = 140) => { i = (i + T.count) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; };
  const go = (c) => { const j = (c.hint + 9 + Math.round(c.kmh / 11)) % T.count, d = Math.atan2(T.y[j] - c.y, T.x[j] - c.x) - c.heading, w = Math.atan2(Math.sin(d), Math.cos(d)); return { steer: Math.max(-1, Math.min(1, -2.6 * w)), gas: c.kmh < 140 ? 1 : 0, brake: 0 }; };
  { // 퍼지고 → 미끄럽고 → 녹음. 썰매 자신은 안 미끄러짐
    const a = mk('a', 'sled', 0), b = mk('b', 'sport', 0), e = mk('e', 'horse', 0), all = [a, b, e], X = ctx(); T.frost = null; at(a, 300, -1); at(b, 318, 2); at(e, 278, 2); ultFill(a, 1000); a.ult.req = true; let on = [0, 0], own = 0;
    for (let i = 0; i < 14 / DT; i++) { X.now += DT; X.t += DT; for (const c of all) c.step(DT, go(c), T); ultAll(all, T, DT, X); on[0] = Math.max(on[0], b.iceU); on[1] = Math.max(on[1], e.iceU); own = Math.max(own, a.iceU); if (i === Math.round(0.1 / DT)) assert.ok(T.frost.on && T.frost.k((a.hint + 25) % T.count) === 0, '물결이 아직 안 감'); if (i === Math.round(1 / DT)) assert.ok(T.frost.k(a.hint) === 1 && T.frost.k((a.hint + 25) % T.count) > 0.5 && T.frost.k((a.hint + 45) % T.count) === 0 && a.ultF === ICE.force); }
    assert.ok(on[0] === 1 && on[1] === 1 && own === 0, `${on} ${own}`); assert.equal(b.stats.by, 'a'); assert.ok(!ultOn(a) && a.ultF === 1 && !T.frost.on && b.iceU === 0); assert.ok(Math.abs(iceGrip(1) - ICE.grip) < 1e-9 && iceGrip(0) === 1);
  }
  { // 얼음 위에서는 훨씬 멀리 가서 섬
    const stop = (k) => { const c = mk('c', 'sport', 0); at(c, 300, 0, 120); T.frost = null; let n = 0; const x0 = c.x, y0 = c.y; while (c.u > 1 && n++ < 20 / DT) { c.iceU = k; const w = go(c); w.gas = 0; w.brake = 1; c.step(DT, w, T); } return Math.hypot(c.x - x0, c.y - y0); }; const d0 = stop(0), d1 = stop(1); assert.ok(d1 > d0 * 1.8, `${d0.toFixed(0)}m → ${d1.toFixed(0)}m`);
  }
  { // 온라인: 남의 썰매가 쓰는 중이라는 상태만 받아도 이 기기에서 땅이 얾 · 높이 날면 안 얾
    const a = mk('a', 'sled', 0), b = mk('b', 'sport', 0), X = ctx(); T.frost = null; at(a, 300, -1); at(b, 303, 1); a.remote = true; a.ult.t = ICE.dur - 0.1; a.ult.k = 'sled'; for (let i = 0; i < 0.6 / DT; i++) { X.now += DT; b.step(DT, go(b), T); ultAll([a, b], T, DT, X); } assert.ok(b.iceU > 0.9);
    T.frost = null; a.ult.t = ICE.dur - 0.1; a.ult.k = 'sled'; a.z += ICE.up + 1; for (let i = 0; i < 60; i++) ultAll([a, b], T, DT, X); assert.ok(!T.frost.on);
  }
  { const F = new Frost(10); F.t = 5; F.spread(1, 1, 0.03); assert.ok(F.b[0] > 5 && F.b[3] > 5 && F.b[9] > 5 && F.b[5] < 5, '이음매를 넘어서도'); }
}
// 오토바이 '날리기' (진짜 코스에서)
{
  const T = new Track(), L = T.length, at = (c, i, d = 0, kmh = 140) => { i = (i + T.count) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; };
  const go = (c) => { const j = (c.hint + 9 + Math.round(c.kmh / 11)) % T.count, d = Math.atan2(T.y[j] - c.y, T.x[j] - c.x) - c.heading, w = Math.atan2(Math.sin(d), Math.cos(d)); return { steer: Math.max(-1, Math.min(1, -2.6 * w)), gas: c.kmh < 140 ? 1 : 0, brake: 0 }; };
  const run = (a, B, X, sec, f = null) => { const all = [a, ...B], R = { h: 0, up: B.map(() => 0), wall: 0, land: null, dmax: 0 }; for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of all) if (!c.remote) c.step(DT, go(c), T); ultAll(all, T, DT, X); if (ejectAir(a)) { R.h = Math.max(R.h, a.z - T.z[a.hint]); R.dmax = Math.max(R.dmax, Math.abs(a.trackD)); if (a.touched) R.wall++; } if (!R.land && a.lands) R.land = { u: a.u, s: a.trackS, hp: a.dmg.hp, out: !!a.out, t: X.now }; B.forEach((b, k) => { if (b.thrown) R.up[k] = Math.max(R.up[k], b.z - T.z[b.hint]); }); if (f) f(i, all); } return R; };
  { // (v0.227) 필살기를 안 쓰고 그냥 넘어진 오토바이는 필살기 중이 아님 (넘어진 레이서 자리 c.ej와 이름이 겹쳐 무적·통과가 되던 것)
    const a = mk('a', 'bike', 0); at(a, 300, 0, 120); a.slam = 99; for (let i = 0; i < 0.5 / DT; i++) a.step(DT, { steer: 0, gas: 0, brake: 0 }, T);
    assert.ok(a.down && a.ej && !a.bomb && !a.dmg.god && !(a.passT > 0), '넘어진 오토바이가 무적');
  }
  { // 눌러서 끝까지: 뛰어올라 날다가 새 오토바이에 내려앉음 (내구도 100) · 노린 차 둘레는 튕겨 오름 · 먼 차와 로봇은 그대로
    const a = mk('a', 'bike', 0), B = [['sport', 45, -1.2], ['classic', 51, 2], ['horse', 56, -3], ['sport', 104, 0]].map(([k, g, d], i) => { const b = mk(`b${i}`, k, 0); at(b, 300 + Math.round(g / T.seg), d, 120); return b; }), X = ctx(), sent = []; X.eject = (p, o) => sent.push([p, o]); at(a, 300, -1); a.dmg.setHp(40); ultFill(a, 1000); assert.equal(ejectNo(a), ''); a.ult.req = true;
    const R = run(a, B, X, EJECT.dur + 1.6); assert.ok(R.h > 3 && R.h < 4.6, `높이 ${R.h}`); assert.equal(R.wall, 0); assert.ok(R.dmax < T.wallHalf); assert.ok(R.land && !R.land.out && R.land.u > 20, '내려앉음'); assert.equal(R.land.hp, 100); { let lost = 0; for (let t = 0; t < 2; t += DT) lost += (1 - hushK(t)) * DT; assert.ok(lost > 0.6 && lost < 0.9 && Math.abs(R.land.t - EJECT.rev - EJECT.air - lost) < 0.1, `내려앉은 때 ${R.land.t} (느려진 만큼 ${lost.toFixed(2)})`); }
    assert.ok(!a.bomb && !ultOn(a) && a.ultF === 1); assert.equal(a.booms, 1); assert.equal(sent.length, 1); assert.ok(sent[0][0] === a && B.includes(sent[0][1]));
    B.slice(0, 3).forEach((b, i) => { assert.equal(b.blasts, 1, `${b.kind} 한 번 튕김`); assert.ok(R.up[i] > 1.2, `${b.kind} ${R.up[i].toFixed(1)}m`); assert.ok(b.dmg.hp < 92 && b.dmg.hp > 40, `${b.kind} 내구도 ${b.dmg.hp}`); assert.equal(b.stats.by, 'a'); assert.ok(!b.thrown && Math.abs(b.pitch) < 0.3 && !b.dmg.dead, '바퀴로 내려앉음'); }); assert.ok(!B[3].blasts && B[3].dmg.hp === 100, '먼 차');
  }
  { // 로봇은 안 날아감 · 앞에 아무도 없어도 쓸 수 있음 · 게이지를 쓰는 동안 안 다침
    const a = mk('a', 'bike', 0), b = mk('b', 'classic', 0), X = ctx(); at(a, 900, 1); at(b, 900 + Math.round(40 / T.seg), 1, 120); b.robotOn = b.ultR = true; ultFill(a, 1000); a.ult.req = true; run(a, [b], X, 5); assert.ok(!b.blasts && b.dmg.hp === 100); assert.equal(a.booms, 1); assert.equal(a.lands, 1); assert.equal(ejectTarget(a, [a], T), null);
  }
  { // 끊긴 길(점프대) 위에는 안 내려앉음 · 출발선의 신호 문 밑에서는 낮게
    for (const back of [60, 90, 120, 150]) { const a = mk('a', 'bike', 0), X = ctx(), i = Math.round((((T.gap[0] - back - 36) % L) + L) % L / T.seg); at(a, i, 0, 140); ultFill(a, 1000); a.ult.req = true; const R = run(a, [], X, 5.6); if (a.lands) { assert.ok(!R.land.out && !T.inGap(R.land.s), `틈 앞 ${back}m`); let q = R.land.s - T.gap[0]; q -= Math.round(q / L) * L; assert.ok(q < -30 || q > T.gap[1] - T.gap[0] + 5, `틈에서 ${q.toFixed(0)}m`); } }
    const a = mk('a', 'bike', 0), X = ctx(); at(a, T.count - 60, 0); ultFill(a, 1000); a.ult.req = true; const R = run(a, [], X, 5.6); assert.ok(R.h < EJECT.low + 0.4, `문 밑 ${R.h.toFixed(1)}m`);
  }
  { // 길 밖이면 못 씀 (게이지 그대로)
    const a = mk('a', 'bike', 0), X = ctx(); at(a, 300); a.out = { t: 0, upright: true }; ultFill(a, 1000); a.ult.req = true; for (let i = 0; i < 0.75 / DT; i++) ultAll([a], T, DT, X); assert.ok(!ultOn(a) && a.ult.g === 1 && a.ult.no === 'off' && a.ult.nos === 1);
  }
  { // 온라인: 남의 오토바이가 쓰는 중이라는 상태와 노린 차 번호만 받아도 이 기기의 내 차가 튕겨 오름
    const a = mk('a', 'bike', 0), b = mk('b', 'sport', 0), X = ctx(); at(a, 300, -1); at(b, 300 + Math.round(48 / T.seg), 1); a.remote = true; a.ult.t = EJECT.dur - 0.1; a.ult.k = 'bike'; a.ult.n = 1; let up = 0; for (let i = 0; i < 4 / DT; i++) { X.now += DT; X.t += DT; if (i === 300) a.bomb.o = b; b.step(DT, go(b), T); const j = (a.hint + 1) % T.count; if (i % 9 === 0) { a.hint = j; a.x = T.x[j]; a.y = T.y[j]; a.trackS = T.s[j]; } a.ult.t = Math.max(0, a.ult.t - (i % 24 ? 0 : 0)); ultAll([a, b], T, DT, X); if (b.thrown) up = Math.max(up, b.z - T.z[b.hint]); } assert.ok(up > 2 && b.blasts === 1, `${up}`);
  }
  { // 날아가는 길: 뛰어오른 자리에서 시작해 노린 차에 닿음 · 뒤로 안 감
    const R = { s: 100, d: 2, u: 40 }, o = { trackS: 190, trackD: -3 }, q = rocketAt(R, o, EJECT.boom, T, {}); assert.ok(Math.abs(q.s - 190) < 1e-6 && Math.abs(q.d + 3) < 1e-6); let p = rocketAt(R, o, 0, T, {}); assert.ok(p.s === 100 && p.d === 2); for (let t = 0; t < EJECT.boom; t += 0.05) { const n = rocketAt(R, o, t, T, {}); assert.ok(n.s >= p.s - 1e-9); p = n; } assert.ok(Math.abs(rocketAt(R, null, EJECT.boom, T, {}).s - (100 + 40 * EJECT.boom + EJECT.miss)) < 1e-6);
  }
  { // 그림이 쓰는 값: 타던 오토바이는 바로 사라지고, 새 오토바이는 뒤에서 와서 내려앉을 때 딱 맞음 · 느려지는 때
    const v = { th: EJECT.rev + 0.05, hint: 300, x: T.x[300], y: T.y[300], z: T.z[300] + 0.4 }, o = {}; ejectSee(v, T); assert.ok(Math.abs(v.eh - 0.4) < 0.05); ejectLook(v, o); assert.ok(o.on && o.away); v.th = EJECT.rev + EJECT.air - COME.t + 0.05; ejectLook(v, o); assert.ok(o.on && !o.away && o.z > COME.back * 0.7 && o.y < 0); v.th = EJECT.rev + EJECT.air - 0.05; ejectLook(v, o); assert.ok(o.on && o.z < 0.01); v.th = EJECT.rev + EJECT.air + 0.05; v.z = T.z[300]; ejectSee(v, T); ejectLook(v, o); assert.ok(!o.on && o.k === 0); ejectSee({ th: 0 }, T);
    assert.equal(ejectSlow(0.2), 1); assert.ok(ejectSlow(EJECT.rev + 0.1) < 0.6); assert.equal(ejectSlow(EJECT.dur - 0.1), 1);
  }
  { // 시한폭탄: 붙는 순간부터 숫자가 줄어 터질 때 0 · 삑 소리는 점점 빨리 · 왼손은 핸들에서 떠났다가 돌아옴
    assert.equal(fuseLeft(EJECT.stick - 0.01), -1); assert.ok(Math.abs(fuseLeft(EJECT.stick) - (EJECT.rev + EJECT.boom - EJECT.stick)) < 1e-9 && fuseLeft(EJECT.rev + EJECT.boom) === 0); assert.ok(BEEPS[0] < fuseLeft(EJECT.stick)); for (let i = 2; i < BEEPS.length; i++) assert.ok(BEEPS[i - 1] - BEEPS[i] <= BEEPS[i - 2] - BEEPS[i - 1] + 1e-9 && BEEPS[i] > 0);
    const o = { k: 0, p: [0, 0, 0] }; assert.equal(stickReach(0, o).k, 0); assert.ok(stickReach(EJECT.stick, o).k === 1 && Math.abs(o.p[0]) < 0.2 && o.p[1] > 1.1); assert.equal(stickReach(EJECT.rev, o).k, 0);
  }
  { // 터질 때 둘레 see m 안의 모두가(던진 사람도) 느려졌다 돌아오고, 먼 차는 그대로. 느려져도 몰던 빠르기는 그대로
    const a = mk('a', 'bike', 0), b = mk('b', 'sport', 0), c = mk('c', 'classic', 0), d = mk('d', 'sport', 0), X = ctx(); at(a, 300, -1); at(b, 300 + Math.round(48 / T.seg), 1, 120); at(c, 300 - Math.round(20 / T.seg), 2, 120); at(d, 300 + Math.round(330 / T.seg), 0, 120); ultFill(a, 1000); a.ult.req = true; const lo = [1, 1, 1, 1]; let w = 1, back = 0, uc = 0;
    run(a, [b, c, d], X, EJECT.rev + EJECT.boom + 3, (i, all) => { all.forEach((q, k) => { lo[k] = Math.min(lo[k], q.slowK); }); w = Math.min(w, hushWorld([a])); if (c.hushT > 0.3 && !uc) uc = c.u; if (!back && a.booms && all.every((q) => q.slowK === 1)) back = X.now; });
    for (const k of [0, 1, 2]) assert.ok(Math.abs(lo[k] - EJECT.hush.k) < 0.01, `${k}: ${lo[k]}`); assert.equal(lo[3], 1); assert.ok(Math.abs(w - EJECT.hush.k) < 0.01 && hushWorld([d]) === 1 && uc > 20); assert.ok(back > 0 && back - EJECT.rev - EJECT.boom < 1.7, `돌아온 때 ${back}`); assert.ok(a.coldK === 1 && c.hushT === -1);
  }
}
// 마라토너 '잔상' (진짜 코스에서)
{
  const T = new Track(), L = T.length, at = (c, i, d = 0, kmh = 140) => { i = (i + T.count) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; ultReset(c); };
  const go = (c, max) => { const j = (c.hint + 9 + Math.round(c.kmh / 11)) % T.count, d = Math.atan2(T.y[j] - T.ty[j] * 0 - c.y, T.x[j] - c.x) - c.heading, w = Math.atan2(Math.sin(d), Math.cos(d)); return { steer: Math.max(-1, Math.min(1, -2.6 * w)), gas: c.kmh < max ? 1 : 0, brake: 0 }; };
  const far = (c, s0) => { const d = c.trackS - s0; return d - Math.round(d / L) * L; };
  const run = (all, X, sec, f = null, max = 140) => { for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of all) if (c.remote) proxyStep(c, DT, T); else c.step(DT, go(c, max), T); ultAll(all, T, DT, X); if (f) f(i); } };
  { // 켜면 둘레와 뒤에서 보는 사람만 느려짐 (v0.238): 간 거리는 그만큼 짧고 몰던 빠르기는 그대로 · 끝나면 모두 제 시간 · 멀리 앞서간 차(z)는 그대로
    const m = (d) => Math.round(d / T.seg), a = mk('a', 'runner', 0), b = mk('b', 'sport', 0), c = mk('c', 'bike', 0), z = mk('z', 'sport', 0), X = ctx(); at(a, 300, 0, 140); at(b, 300 + m(30), 3, 140); at(c, 300 - m(60), -3, 140); at(z, 300 + m(220), 0, 140);
    a.ult.g = 1; a.ult.req = true; let zl = 1; run([a, b, c, z], X, 0.05); assert.ok(a.rush && ultOn(a) && a.rushes === 1); const s = [a, b, c].map((q) => q.trackS); let lo = 1, me = 1;
    run([a, b, c, z], X, RUSH.dur - 0.05, () => { lo = Math.min(lo, Math.max(b.slowK, c.slowK)); me = Math.min(me, a.slowK); zl = Math.min(zl, z.slowK); }); assert.equal(zl, 1, '멀리 앞선 차는 그대로');
    const [da, db, dc] = [a, b, c].map((q, i) => far(q, s[i])); assert.ok(Math.abs(lo - RUSH.k) < 0.01 && Math.abs(me - RUSH.me) < 0.01, `가장 느릴 때 ${lo} ${me}`); assert.ok(db < da * 0.6 && dc < da * 0.6, `간 거리 ${da.toFixed(0)} ${db.toFixed(0)} ${dc.toFixed(0)}`); assert.ok(b.kmh > 120 && c.kmh > 120, '몰던 빠르기 그대로');
    run([a, b, c], X, 0.05); assert.ok(!a.rush && !ultOn(a) && b.slowK === 1 && a.slowK === 1 && a.ultF === 1); assert.equal(rushWorld([a, b, c]), 1);
  }
  { // 앞차를 그대로 지나감: 안 부딪히고 안 넘어짐 · 딛힌 차만 조금 닳음 (한 번) · 말은 안 닳음
    const a = mk('a', 'runner', 0), b = mk('b', 'classic', 0), h = mk('h', 'horse', 0), X = ctx(); at(a, 300, 0, 160); at(b, 300 + Math.round(18 / T.seg), 0, 60); at(h, 300 + Math.round(60 / T.seg), 0, 60);
    a.ult.g = 1; a.ult.req = true; let up = 0, falls = a.falls || 0; run([a, b, h], X, 3, () => { up = Math.max(up, rushHop(a, b, 'classic', b.p.halfLength, b.p.halfWidth)); }, 160);
    assert.ok(far(a, b.trackS) > 20 && far(a, h.trackS) > 5, '앞지름'); assert.equal(a.dmg.hp, 100); assert.equal(a.falls || 0, falls); assert.ok(b.dmg.hp < 99 && b.dmg.hp > 92, `딛힌 차 ${b.dmg.hp}`); assert.equal(b.treads, 1); assert.equal(h.dmg.hp, 100); assert.ok(up >= RUSH.hop.over.classic - 0.02, `뜬 높이 ${up}`);
  }
  { // 로봇은 안 닳음 · 둘이 같이 켜면 둘 다 제 시간 · 느려진 차의 필살기도 느리게 흐름
    const a = mk('a', 'runner', 0), b = mk('b', 'runner', 0), c = mk('c', 'sport', 0), X = ctx(); at(a, 300); at(b, 320, 3); at(c, 300 - Math.round(35 / T.seg)); a.ult.g = b.ult.g = c.ult.g = 1; a.ult.req = b.ult.req = c.ult.req = true; run([a, b, c], X, 1.5);
    assert.ok(a.slowK === RUSH.me && b.slowK === RUSH.me && c.slowK < RUSH.k + 0.01); assert.ok(FIRE.dur - c.ult.t < 0.8 && FIRE.dur - c.ult.t > 0.4, `불길이 흐른 초 ${FIRE.dur - c.ult.t}`);
  }
  { // 온라인: 남의 마라토너가 켰다는 소식 → 내 차가 느려짐 · 남의 차도 느려진 만큼만 나아감
    const a = mk('a', 'runner', 0), b = mk('b', 'sport', 0), r = mk('r', 'sport', 0), X = ctx(); at(a, 300); at(b, 420, 3); at(r, 520, -3); a.remote = r.remote = true; for (const q of [a, r]) q.net = { seen: true, x: q.x, y: q.y, z: q.z, heading: q.heading, pitch: 0, roll: 0 };
    r.coldOn = true; at(b, 330, 3); a.ult.t = RUSH.dur - 0.4; a.ult.k = 'runner'; const x = [r.x, r.y]; run([a, b, r], X, 0.1); assert.ok(a.rush && Math.abs(a.rush.t - 0.5) < 0.06, `맞춘 때 ${a.rush && a.rush.t}`); run([a, b, r], X, 0.2); assert.ok(b.slowK < 0.45 && r.slowK < 0.45, `느려짐 ${b.slowK} ${r.slowK}`);
    const x1 = [r.x, r.y]; run([a, b, r], X, 0.5); const d = Math.hypot(r.x - x1[0], r.y - x1[1]); assert.ok(d < 0.5 * (140 / 3.6) * (RUSH.k + 0.06) && d > 0.5 * (140 / 3.6) * (RUSH.k - 0.05), `남의 차 ${d}`); assert.ok(x[0] !== undefined);
  }
  { // 누가 걸리나: 둘레 near m는 어느 쪽이든 · 앞쪽 see m 안에서 보이면 · 뒤돌아 있거나 언덕·건물에 가리면 안 걸림 · 아무도 안 걸리면 나도 안 느려짐
    const e = { x: 0, y: 0, z: 0 }, w = (x, y, h) => ({ x, y, z: 0, heading: h }), N = RUSH.near, S = RUSH.see, no = { obstacles: null, groundAt: () => -1 };
    assert.ok(rushSees(w(N - 2, 0, 0), e, no) && !rushSees(w(N + 5, 0, 0), e, no) && rushSees(w(-(N + 5), 0, 0), e, no) && rushSees(w(-(S - 2), 0, 0), e, no) && !rushSees(w(-(S + 2), 0, 0), e, no) && !rushSees(w(-90, 0, Math.PI / 2), e, no) && !rushSees({ ...w(N - 2, 0, 0), z: 60 }, e, no));
    assert.ok(!rushSees(w(-90, 0, 0), e, { obstacles: null, groundAt: (x) => (x > -50 && x < -30 ? 6 : -1) }), '언덕에 가림'); const wall = [{ x: -40, y: 0, r: 3, z: 0, h: 30, soft: false }], bush = [{ ...wall[0], soft: true }], near = (L) => ({ near: (x, y, r, out) => { out.length = 0; for (const o of L) if (Math.hypot(o.x - x, o.y - y) < o.r + r) out.push(o); return out; } });
    assert.ok(!rushSees(w(-90, 0, 0), e, { obstacles: near(wall), groundAt: () => -1 }) && rushSees(w(-90, 0, 0), e, { obstacles: near(bush), groundAt: () => -1 }), '건물에 가림');
    const a = mk('a', 'runner', 0), b = mk('b', 'sport', 0), X = ctx(); at(a, 300); at(b, 300 + Math.round(200 / T.seg)); a.ult.g = 1; a.ult.req = true; let lo = 1; run([a, b], X, 2, () => { lo = Math.min(lo, a.slowK, b.slowK); }); assert.ok(a.rush && lo === 1 && rushWorld([b]) === 1 && rushWorld([a]) < 0.4, `아무도 안 걸림 ${lo}`);
  }
  { // 셈: 들고 남 · 켜는 순간만 멎는 듯 · 넘는 높이
    assert.equal(rushIn(0), 0); assert.equal(rushIn(2), 1); assert.equal(rushIn(RUSH.dur), 0); assert.ok(Math.abs(rushK(2) - RUSH.k) < 1e-9); assert.ok(rushSlow(0.001) < 0.2 && rushSlow(0.3) === 1); const c = mk('c', 'runner', 0); assert.equal(rushTime(c), 0);
    const o = { x: 0, y: 0, z: 0, heading: 0 }, v = (x, y) => ({ x, y, z: 0, heading: 0 }), h = (x, y = 0) => rushHop(v(x, y), o, 'sport', 2.2, 0.95); assert.equal(h(-20), 0); assert.equal(h(20), 0); assert.equal(h(0, 3), 0); const O = RUSH.hop.over.sport; assert.ok(h(0) > O * 0.99 && h(-2.2) > O * 0.78 && h(2.2) > O * 0.78 && h(-6) > O * 0.15 && h(-6) < h(-3));
  }
}
// 8비트 '슈팅 모드' (진짜 코스에서)
{
  const { RAID, raidHigh, raidShip, raidFire, raidShots, shotTime, raidNo, raidTime, missilePath } = await import('../js/ult/raid.js');
  const T = new Track(), L = T.length, at = (c, i, d = 0, kmh = 140) => { i = (i + T.count) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; };
  const go = (c, st = null) => { const j = (c.hint + 9 + Math.round(c.kmh / 11)) % T.count, d = Math.atan2(T.y[j] - c.y, T.x[j] - c.x) - c.heading, w = Math.atan2(Math.sin(d), Math.cos(d)); return { steer: st ?? Math.max(-1, Math.min(1, -2.6 * w)), gas: c.kmh < 140 ? 1 : 0, brake: 0 }; };
  const run = (a, B, X, sec, f = null, st = null) => { const all = [a, ...B], R = { h: 0, dmax: 0, fly: 0, wall: 0, up: B.map(() => 0), land: null }; for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of all) if (!c.remote) c.step(DT, go(c, c === a ? st : null), T); ultAll(all, T, DT, X); if (a.raid && a.raid.ph === 1) { R.fly += DT; R.h = Math.max(R.h, a.z - T.z[a.hint]); R.dmax = Math.max(R.dmax, Math.abs(a.trackD)); if (a.touched) R.wall++; } else if (R.fly && !R.land) R.land = { s: a.trackS, z: a.z - T.z[a.hint], u: a.u, out: !!a.out }; B.forEach((b, k) => { if (b.thrown) R.up[k] = Math.max(R.up[k], b.z - T.z[b.hint]); }); if (f) f(i, all); } return R; };
  { // 떠올라 길을 따라 날고, 총알은 깎고 유도탄은 튕겨 올리고, 끝나면 길 위에 바퀴로
    const a = mk('a', 'bit', 0), B = [['sport', 45, -1.2], ['classic', 60, 2], ['horse', 82, -3]].map(([k, g, d], i) => { const b = mk(`b${i}`, k, 0); at(b, 300 + Math.round(g / T.seg), d, 140); return b; }), X = ctx(); at(a, 300, 0, 150); ultFill(a, 1000); assert.equal(raidNo(a), ''); a.ult.req = true;
    const R = run(a, B, X, RAID.dur + 0.6); assert.ok(R.h > RAID.high - 0.3 && R.h < RAID.high + 0.5, `높이 ${R.h.toFixed(1)}`); assert.ok(Math.abs(R.fly - RAID.dur) < 0.1); assert.ok(R.dmax < T.wallHalf && R.wall === 0 && a.dmg.hp === 100); assert.ok(R.land && Math.abs(R.land.z) < 0.3 && !R.land.out && R.land.u > 15, JSON.stringify(R.land)); assert.ok(!a.raid && !ultOn(a) && a.passT > 0);
    assert.equal(a.shots, raidShots(RAID.dur)); assert.equal(a.missiles, RAID.mis.at.length); assert.ok(B.every((b) => b.booms8 >= 1), '유도탄'); assert.ok(B.reduce((n, b) => n + (b.pings || 0), 0) > 10, '총알'); B.forEach((b, i) => { assert.ok(b.dmg.hp < 98 && b.dmg.hp > 35, `${b.kind} ${b.dmg.hp.toFixed(0)}`); assert.ok(R.up[i] > 0.5, `${b.kind} 튕김 ${R.up[i].toFixed(1)}`); assert.equal(b.stats.by, 'a'); });
  }
  { // 핸들로 옆으로: 벽 안쪽까지만 · 로봇은 안 맞음 · 앞에 아무도 없어도 쓸 수 있음
    const a = mk('a', 'bit', 0), b = mk('b', 'classic', 0), X = ctx(); at(a, 900, 0, 150); at(b, 940, 0, 60); a.autoReturn = false; b.robotOn = b.ultR = true; ultFill(a, 1000); a.ult.req = true; const R = run(a, [b], X, 4, null, 1); assert.ok(R.dmax > T.wallHalf - RAID.edge - 0.6 && R.dmax <= T.wallHalf - RAID.edge + 0.05, `옆 ${R.dmax}`); assert.ok(b.dmg.hp === 100 && !b.booms8 && !b.pings);
  }
  if (T.gap) { // 끊긴 길 위로는 안 내려앉음
    for (const back of [330, 300, 270, 240]) { const a = mk('a', 'bit', 0), X = ctx(); at(a, Math.round((T.gap[0] - back) / T.seg), 0, 150); ultFill(a, 1000); a.ult.req = true; const R = run(a, [], X, 11); assert.ok(R.land && !(R.land.s > T.gap[0] - 4 && R.land.s < T.gap[1] + 2), `끊긴 길에 내림 ${R.land && R.land.s.toFixed(0)} (${T.gap})`); assert.ok(!a.out, '길 밖'); }
  }
  { // 온라인: 남의 8비트가 켰다는 상태만 받아도 이 기기에서 같은 때에 쏘고, 내 차만 다침
    const a = mk('a', 'bit', 0), b = mk('b', 'sport', 0), X = ctx(); at(a, 300, 0, 120); at(b, 300 + Math.round(40 / T.seg), 0, 120); a.remote = true; a.ult.t = RAID.dur - 0.1; a.ult.k = 'bit'; a.ult.n = 1; let up = 0; for (let i = 0; i < 4 / DT; i++) { X.now += DT; X.t += DT; const n = (a.hint + (i % 7 === 0 ? 1 : 0)) % T.count; a.hint = n; a.trackS = T.s[n]; a.x = T.x[n]; a.y = T.y[n]; a.z = T.z[n] + RAID.high; b.step(DT, go(b), T); ultAll([a, b], T, DT, X); if (b.thrown) up++; } assert.ok(up > 0 && b.booms8 >= 1 && b.pings > 0 && b.dmg.hp < 97, `${b.booms8} ${b.pings} ${b.dmg.hp}`);
  }
  { // 때와 모습
    assert.equal(raidHigh(0), 0); assert.ok(raidHigh(3) === RAID.high && raidHigh(RAID.dur) < 0.01); assert.ok(raidShip(0) === 0 && raidShip(RAID.up) === 1 && raidShip(RAID.dur) === 0); assert.ok(!raidFire(0.5) && raidFire(3) && !raidFire(RAID.dur - 0.5)); assert.equal(raidShots(shotTime(4) + 1e-6), 5); assert.equal(raidShots(0.5), 0); const o = {}; assert.ok(missilePath(1, 1, o).s === 1 && Math.abs(o.side) < 1 && missilePath(0, 1, o).s === 0); assert.equal(raidTime({ raid: null }), 0);
    const c = mk('c', 'bit', 0); c.out = {}; assert.equal(raidNo(c), 'off');
  }
  void L;
}
// RC카 '배터리 과충전' (진짜 코스에서)
{
  const { VOLT, voltK, voltNo, voltTime, voltMore, voltCatch, voltFuse, voltBoom, voltStop } = await import('../js/ult/volt.js');
  const T = new Track(), L = T.length, at = (c, i, d = 0, kmh = 140) => { i = (i + T.count) % T.count; c.reset(T.x[i] - T.ty[i] * d, T.y[i] + T.tx[i] * d, Math.atan2(T.ty[i], T.tx[i]), T.z[i]); c.hint = i; c.trackS = T.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; };
  const go = (c, st = null) => { const j = (c.hint + 9 + Math.round(c.kmh / 11)) % T.count, d = Math.atan2(T.y[j] - c.y, T.x[j] - c.x) - c.heading, w = Math.atan2(Math.sin(d), Math.cos(d)); return { steer: st ?? Math.max(-1, Math.min(1, -2.6 * w)), gas: c.kmh < 140 ? 1 : 0, brake: 0 }; };
  const run = (a, B, X, sec, f = null, st = null) => { const all = [a, ...B], R = { umax: 0, dmax: 0, zmax: 0, n: 0, wall: 0, up: B.map(() => 0), end: null }; for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; for (const c of all) if (!c.remote) c.step(DT, go(c, c === a ? st : null), T); ultAll(all, T, DT, X); if (a.volt && a.volt.ph >= 1) { R.n += DT; R.umax = Math.max(R.umax, a.u); R.dmax = Math.max(R.dmax, Math.abs(a.trackD)); R.zmax = Math.max(R.zmax, a.z - T.z[a.hint]); if (a.touched && a.volt.ph < 3) R.wall++; } else if (R.n && !R.end) R.end = { z: a.z - T.z[a.hint], u: a.u, out: !!a.out }; B.forEach((b, k) => { if (b.thrown) R.up[k] = Math.max(R.up[k], b.z - T.z[b.hint]); }); if (f) f(i, all); } return R; };
  const cars = (list, i0 = 300) => list.map(([k, g, d, v = 140], i) => { const b = mk(`b${i}`, k, 0); at(b, i0 + Math.round(g / T.seg), d, v); return b; });
  { // 충전 → 시속 400km로 폭주하며 스친 차마다 감전 → 안 눌러도 끝에 터지고, 쓴 RC카도 같이 부서져 길 위에 떨어짐 (스스로 터진 건 감점 없음)
    const a = mk('a', 'rc', 0), B = cars([['sport', 45, -1.2], ['classic', 80, 2], ['horse', 110, -2]]), X = ctx(); at(a, 300, 0, 150); a.autoReturn = false; ultFill(a, 1000); assert.equal(voltNo(a), ''); a.ult.req = true; let boom = 0, alive = 0;
    const R = run(a, B, X, VOLT.dur + 4, (i) => { a.stats.update(DT, a, X.t, T); if (a.vbooms && !boom) boom = i * DT; if (!a.vbooms && a.volt && a.dmg.hp === 100) alive++; }); assert.ok(R.umax * 3.6 > 320 && R.umax * 3.6 < 401, `${(R.umax * 3.6).toFixed(0)}km/h`); assert.ok(Math.abs(boom - VOLT.run - VOLT.fuse) < 0.05, `터진 때 ${boom}`); assert.ok(alive > 700 && R.dmax < T.wallHalf && R.wall === 0, `${R.dmax}`);
    assert.ok(a.dmg.dead && a.dmg.self && !a.volt && !ultOn(a) && !a.thrown && !a.out && Math.abs(a.z - T.z[a.hint]) < 0.3 && R.zmax > 1.5, JSON.stringify([a.dmg.dead, a.dmg.self, !!a.volt, ultOn(a), !!a.thrown, !!a.out, a.z - T.z[a.hint], R.zmax])); assert.equal(a.stats.deaths.length, 0, '감점 없음'); assert.equal(a.stats.taken, 0); a.dmg.revive(); assert.ok(!a.dmg.self && !a.dmg.dead);
    assert.ok(a.shocks >= 2, `감전 ${a.shocks}`); assert.equal(a.vbooms, 1); B.forEach((b, i) => { if (b.zaps && !b.volted) { assert.ok(R.up[i] > 0.5, `${b.kind} 튕김`); assert.ok(b.dmg.hp < 99 && b.dmg.hp > 50, `${b.kind} ${b.dmg.hp}`); assert.equal(b.stats.by, 'a'); } });
  }
  { // 한 번 더 누르면 바로 터짐 (튀어 나가자마자는 안 됨) · 로봇은 밀리기만 · 먼 차는 그대로
    const a = mk('a', 'rc', 0), B = cars([['sport', 92, 5.5], ['classic', 100, -5.5], ['bike', 420, 0]]), X = ctx(); at(a, 300, 0, 150); a.autoReturn = false; ultFill(a, 1000); a.ult.req = true; B[1].robotOn = true; B[1].boost.robotT = 99; let early = false, done = 0, at0 = 0;
    const R = run(a, B, X, 6, (i, all) => { const m = voltMore(a, all, T, X); if (a.volt && a.volt.t > 0.9 && !early) { early = true; a.ult.req = true; assert.equal(m, 0); } if (m === 2 && !done) { assert.equal(voltCatch(a, all, T, X), 1); done = a.volt.t; a.ult.req = true; } if (a.vbooms && !at0) at0 = i * DT; B[1].robotOn = true; B[1].boost.robotT = 99; });
    assert.ok(early && done > VOLT.charge + VOLT.again && done < VOLT.run - 0.5, `누른 때 ${done}`); assert.ok(at0 - done < VOLT.fuse + 0.05, `누른 뒤 ${at0 - done}초에 터짐`); assert.equal(a.vbooms, 1); assert.equal(B[0].volted, 1); assert.ok(R.up[0] > 1); assert.ok(!B[1].volted && !B[1].dmg.dead && !B[2].volted && B[2].dmg.hp === 100); assert.ok(a.dmg.dead);
  }
  { // 가까이 있던 차는 같이 리타이어, 조금 떨어진 차는 다치고 튕기고, 더 먼 차는 그대로 · 부순 건 RC카 몫 · 본 사람은 잠깐 느려짐
    const a = mk('a', 'rc', 0), B = cars([['sport', 5, 2], ['horse', 11, -3], ['classic', 40, 0]]), X = ctx(); at(a, 300, 0, 150); voltBoom(a, [a, ...B], T, { s: a.trackS, d: 0 }, X); assert.ok(B[0].dmg.dead && B[0].thrown && B[0].stats.by === 'a'); assert.ok(!B[1].dmg.dead && B[1].dmg.hp < 90 && B[1].thrown, `${B[1].dmg.hp}`); assert.ok(!B[2].thrown && B[2].dmg.hp === 100 && B[2].hushT === 0 && a.hushT === 0);
  }
  { // 달리다가 결승선을 넘으면: 안 터지고 필살기만 끝난 뒤, 길을 따라 줄이고 보통 달리기로
    let fin = false; const a = mk('a', 'rc', 0), X = { ...ctx(), ok: () => !fin }; at(a, 300, 0, 150); a.autoReturn = false; ultFill(a, 1000); a.ult.req = true; run(a, [], X, 2); assert.ok(a.u > 60); fin = true; run(a, [], X, DT * 3); assert.ok(!ultOn(a) && !a.volt && a.vcoast); run(a, [], X, 2.5); assert.ok(!a.vcoast && !a.vbooms && !a.dmg.dead && !a.out && a.u < 70 && a.u > 15, `${a.u}`); assert.equal(voltStop(a), false);
  }
  { // 핸들로 옆으로: 벽 안쪽까지만 · 거대해진 채로 켜면 작아짐 · 끊긴 길은 떠서 건넘
    const a = mk('a', 'rc', 0), X = ctx(); at(a, 700, 0, 150); a.autoReturn = false; a.bigT = 5; ultFill(a, 1000); a.ult.req = true; const R = run(a, [], X, 4, null, 1); assert.ok(R.dmax > 4 && R.dmax < T.wallHalf, `옆 ${R.dmax}`); assert.equal(a.bigT, 0); assert.ok(a.bigK < 0.01 && a.p.halfLength < 0.7); assert.equal(R.wall, 0);
    if (T.gap) { const b = mk('b', 'rc', 0); at(b, Math.round((T.gap[0] - 120) / T.seg), 0, 150); b.autoReturn = false; ultFill(b, 1000); b.ult.req = true; const Q = run(b, [], ctx(), VOLT.run - 0.2); assert.ok(b.trackS > T.gap[1] || b.trackS < T.gap[0] - 200, `${b.trackS}`); assert.ok(!b.out && Q.zmax > 0.3); }
  }
  { // 온라인: 남의 RC카는 보이는 자리로 셈 — 각 기기가 제 차만 다침 · 남이 일찍 터뜨린 것도 (남은 시간이 확 줄어듦)
    const a = mk('a', 'rc', 0), b = mk('b', 'sport', 0), X = ctx(); at(a, 300, 0, 150); at(b, 300 + Math.round(30 / T.seg), 1, 120); a.remote = true; a.ult.t = VOLT.dur - 0.1; a.ult.k = 'rc'; a.ult.n = 1; let up = 0; for (let i = 0; i < 3 / DT; i++) { X.now += DT; X.t += DT; const n = (a.hint + (i % 5 === 0 ? 1 : 0)) % T.count; a.hint = n; a.u = 70; a.trackS = T.s[n]; a.x = T.x[n]; a.y = T.y[n]; a.z = T.z[n]; b.step(DT, go(b), T); ultAll([a, b], T, DT, X); if (b.thrown) up++; if (i === Math.round(2 / DT)) a.ult.t = VOLT.dur - VOLT.run; } assert.ok(up > 0 && b.zaps >= 1 && b.dmg.hp < 99); assert.equal(a.vbooms, 1);
  }
  { // 때와 모습
    assert.equal(voltK(0), 0); assert.ok(voltK(0.4) < voltK(0.8) && voltK(2) === 1 && voltK(VOLT.dur) === 0); assert.equal(voltTime({ volt: null }), 0); assert.ok(voltFuse(VOLT.run) === 0 && voltFuse(VOLT.run + VOLT.fuse) > 0.999); const c = mk('c', 'rc', 0); c.out = {}; assert.equal(voltNo(c), 'off');
  }
  void L;
}
// 탈것마다 하나씩 · 고르기 화면의 이름과 같음 · 센 것일수록 비쌈 (tools/dev/ultpower.mjs로 잰 차례) · 저절로 차는 빠르기 배율
{
  const { VEHICLES } = await import('../js/vehicles.js'); assert.deepEqual(Object.keys(ULT).sort(), Object.keys(VEHICLES).sort()); for (const k in ULT) { assert.equal(ULT[k].name(), VEHICLES[k].ult.name, k); assert.ok(VEHICLES[k].ult.short.length > 6 && ULT[k].cost >= 90 && ULT[k].cost <= 190, k); }
  assert.deepEqual(['sport', 'bike', 'horse', 'sled', 'runner', 'rc', 'classic', 'bit'].map((k) => ULT[k].cost), Object.values(ULT).map((u) => u.cost).sort((a, b) => a - b));
  const a = mk('a', 'sport', 0), b = mk('b', 'sport', 500); roll([a, b], ctx({ fill: (c) => (c === a ? 5 : 1) }), 5); assert.ok(Math.abs(a.ult.g / b.ult.g - 5) < 0.01);
}
console.log('ult ok');
