// (v0.235) 필살기끼리 겹칠 때 · 쓰다가 결승선을 넘거나 복귀할 때 · 온라인에서 남의 것이 끝날 때 · 안 부딪히는 시간이 끝날 때 · 마구 꺾는 드리프트
import assert from 'node:assert/strict';
import { Car, collideCars } from '../js/car.js';
import { CarStats } from '../js/score.js';
import { Track } from '../js/track.js';
import { MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { ULT, ultReset, ultAll, ultOn, ultCan, ultBusy, ultEnd } from '../js/ult/ult.js';
import { fling, blast } from '../js/ult/bike.js';
import { RAID } from '../js/ult/raid.js';
import { VOLT } from '../js/ult/volt.js';
import { RUSH } from '../js/ult/runner.js';
import { packCar, applyCar, proxyStep } from '../js/online.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { towHit } from '../js/sled/tow.js';

const DT = 1 / 240, T = new Track(), L = T.length;
const mk = (id, kind, i = 300, d = 0, kmh = 140) => { const c = new Car(); c.kind = kind; c.meta = { id }; at(c, i, d, kmh); c.stats = new CarStats(); ultReset(c); return c; };
function at(c, i, d = 0, kmh = 140, t = T) { i = ((i % t.count) + t.count) % t.count; c.reset(t.x[i] - t.ty[i] * d, t.y[i] + t.tx[i] * d, Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.trackS = t.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; }
const ctx = (o = {}) => ({ on: true, now: 0, t: 10, ev: [], rank: () => 0, prog: null, ok: () => true, ai: () => false, ...o });
const go = (c, t = T) => { const n = (c.hint + Math.round(Math.max(8, c.u * 0.5) / t.seg)) % t.count, a = Math.atan2(t.y[n] - c.y, t.x[n] - c.x) - c.heading; return { steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(a), Math.cos(a)) * 3)), gas: c.u < 38 ? 1 : 0, brake: 0 }; };
// 한 걸음씩: 모두 움직이고 필살기를 셈. 가장 크게 튄 높이·자리도 잼
const run = (all, X, sec, f = null, t = T) => { const R = { dz: 0, dp: 0 }; for (let i = 0; i < sec / DT; i++) { X.now += DT; X.t += DT; const P = all.map((c) => [c.x, c.y, c.z]); for (const c of all) if (c.remote) proxyStep(c, DT, t); else c.step(DT, go(c, t), t); ultAll(all, t, DT, X); all.forEach((c, k) => { if (c.remote) return; R.dz = Math.max(R.dz, Math.abs(c.z - P[k][2])); R.dp = Math.max(R.dp, Math.hypot(c.x - P[k][0], c.y - P[k][1]) - Math.abs(c.u) * DT); }); if (f && f(i, R) === false) break; } return R; };
const fire = (c, all, X, t = T) => { c.autoReturn = false; c.ult.g = 1; c.ult.req = true; X.now += DT; ultAll(all, t, DT, X); assert.ok(ultOn(c), `${c.kind} 켜짐`); };

{ // 제 필살기로 날거나 폭주하는 동안엔 남의 폭탄·말 떼에 안 튕김 (튕겼다가 끝나면 수십 m 뒤로 되돌아갔음)
  for (const kind of ['bit', 'rc', 'runner', 'bike']) {
    const a = mk('a', kind), b = mk('b', 'bike', 300, 3), X = ctx(), all = [a, b]; fire(a, all, X); run(all, X, 1.6); blast(b, all, T, { s: a.trackS, d: a.trackD }, X); assert.ok(!a.thrown, `${kind}: 안 튕김`); assert.equal(a.hushT, 0, '그래도 느려지기는 함');
    const h = mk('h', 'horse', a.hint - 15); all.push(h); fire(h, all, X); let hp = 100; const R = run(all, X, 5.5, () => { if (a.vbooms) return false; hp = a.dmg.hp; return ultOn(a); }); assert.ok(!a.tramples && hp > 99 && R.dp < 0.35, `${kind}: 말 떼 ${a.tramples} ${hp} ${R.dp}`); // (RC카는 제 배터리가 터질 때까지)
  }
  const s = mk('s', 'sport'), b = mk('b', 'bike', 300, 3); blast(b, [s, b], T, { s: s.trackS, d: 0 }, ctx()); assert.ok(s.thrown && !ultCan(Object.assign(s, { ult: { ...s.ult, g: 1 } })), '튕겨 날아가는 동안엔 못 켬');
}
{ // 떠 있는 동안 누르면 내려앉자마자 켜짐 (0.7초까지 기억) · 그보다 일찍 눌렀으면 까닭만 알림
  const G = makeTrack(MAPS.coast); G.ground = makeGround(G, buildTerrain(G, G.terrainOpts || undefined)); const a = mk('a', 'bit'), X = ctx(); at(a, 300, 0, 140, G); a.autoReturn = false; a.goOut(a.trackS, G, false); a.tumble.v[2] = 2.2; a.out.hop = true; run([a], X, 0.05, null, G); a.ult.g = 1; a.ult.req = true; run([a], X, DT * 2, null, G); assert.ok(!ultOn(a) && a.out, '떠 있음'); let t = 0; run([a], X, 1.2, () => { t += DT; return !ultOn(a); }, G); assert.ok(ultOn(a) && t < 0.7, `${t}`);
  const b = mk('b', 'classic'), Y = ctx(); fire(b, [b], Y); run([b], Y, 1.4); b.ult.req = true; run([b], Y, DT * 2); assert.equal(b.ult.nos, 1, '로봇: 던질 차가 없으면 바로 알림'); run([b], Y, 1); assert.equal(b.ult.nos, 1, '한 번만'); assert.ok(ultOn(b) && b.robotOn);
}
{ // 글리치로 흩어져 있다가 켜면 거기서 끝 · 깜빡이는 시간은 나는 동안에도 줄어듦
  const a = mk('a', 'bit'), X = ctx(); a.glT = 0.3; a.safeT = 2; fire(a, [a], X); assert.ok(!a.glitch); run([a], X, 2.2); assert.equal(a.safeT, 0);
}
{ // 쓰다가 결승선을 넘음: 떠 있으면 그 높이에서 내려앉고, 폭주는 안 터지고 줄이고, 잔상은 서서히 풀리고, 말 떼는 먼지 속으로
  for (const [kind, when] of [['bit', 0.5], ['bit', 3], ['bike', 1.6], ['bike', 2.6], ['rc', 2]]) {
    let done = false; const a = mk('a', kind), X = ctx({ ok: () => !done }); fire(a, [a], X); run([a], X, when); assert.ok(ultBusy(a), kind); done = true; const R = run([a], X, 4, () => ultOn(a) || ultBusy(a)); assert.ok(R.dz < 0.12, `${kind} ${when}초에 결승: 뚝 ${R.dz.toFixed(2)}m`);
    assert.ok(!ultOn(a) && !ultBusy(a) && Math.abs(a.z - T.z[a.hint]) < 0.1 && a.u < 62, `${kind}: 땅에서 ${a.u.toFixed(0)}m/s`);
  }
  { let done = false; const a = mk('a', 'runner'), b = mk('b', 'sport', 340), X = ctx({ ok: (c) => c !== a || !done }); fire(a, [a, b], X); run([a, b], X, 2); assert.ok(b.slowK < 0.31); done = true; let k = b.slowK, big = 0; run([a, b], X, 1, () => { big = Math.max(big, Math.abs(b.slowK - k)); k = b.slowK; }); assert.ok(big < 0.02 && b.slowK === 1 && !a.rush, `한 번에 ${big}`); }
  { let done = false; const a = mk('a', 'horse'), X = ctx({ ok: () => !done }); fire(a, [a], X); run([a], X, 2); done = true; run([a], X, 0.3); assert.ok(!ultOn(a) && a.herd, '말들은 조금 더 달림'); run([a], X, 0.7); assert.equal(a.herd, null); }
}
{ // 복귀(R): 땅에서 쓰는 중이면 이어지고 다시 안 터짐 · 몸이 옮겨지던 중이면 거기서 끝
  const a = mk('a', 'bike'), X = ctx(); fire(a, [a], X); run([a], X, 7, () => !(a.bomb && a.bomb.ph === 2)); run([a], X, 0.3); assert.equal(a.booms, 1); a.resetToTrack(T); run([a], X, 1); assert.equal(a.booms, 1, '복귀한 자리에서 또 안 터짐'); assert.ok(ultOn(a) && !ultBusy(a));
  const b = mk('b', 'bit'), Y = ctx(); fire(b, [b], Y); run([b], Y, 3); assert.ok(b.z - T.z[b.hint] > 2); b.resetToTrack(T); run([b], Y, 0.05); assert.ok(!ultOn(b) && !b.raid && Math.abs(b.z - T.z[b.hint]) < 0.05, '뜬 채로 안 남음');
}
{ // 온라인: 남의 필살기가 끝나면 이 기기에서도 흔적 없이 끝나고, 그 차와 다시 부딪힘. 늦게 온 소식에 또 안 터짐
  for (const kind of ['bit', 'rc', 'runner', 'bike', 'horse', 'classic']) {
    const real = mk('p1', kind), tgt = mk('p2', 'sport', 330, 1), X = ctx(); const see = mk('p1', kind), me = mk('me', 'sport', 200, 2), Y = ctx(); see.remote = true; let q = [], n = 0; if (kind === 'classic') at(tgt, 325, 0);
    const wire = (sec, on = true) => run([real, tgt], X, sec, () => { if (n++ % 8 === 0) q.push([X.now + 0.1, packCar(real)]); while (q.length && q[0][0] <= X.now) { const p = q.shift()[1]; if (on) applyCar(see, p, 0.1); } Y.now += DT; Y.t += DT; proxyStep(see, DT, T); me.step(DT, go(me), T); ultAll([me, see], T, DT, Y); });
    wire(0.3); fire(real, [real, tgt], X); wire(1); assert.ok(ultOn(see), `${kind}: 남의 화면에도 켜짐`); wire(ULT[kind].dur + 1.5);
    assert.ok(!ultOn(real) && !ultOn(see), kind); for (const k of ['raid', 'volt', 'rush', 'bomb', 'herd', 'th']) assert.equal(see[k] || null, null, `${kind}: ${k}이(가) 남음`); assert.equal(see.passT, 0, `${kind}: 다시 부딪힘`); assert.equal(me.slowK, 1, `${kind}: 나는 제 빠르기`);
    const b0 = (see.booms || 0) + (see.vbooms || 0), late = packCar(real); late[20] = 0.5; applyCar(see, late, 0.1); run([me, see], Y, 0.6); assert.equal((see.booms || 0) + (see.vbooms || 0), b0, `${kind}: 늦은 소식에 또 터짐`);
  }
  const g = mk('p1', 'runner'); g.remote = true; g.ult.t = 2; g.ult.k = 'runner'; g.ult.n = 1; const me = mk('me', 'sport'), X = ctx(); for (let i = 0; i < 0.3 / DT; i++) ultAll([me, g], T, DT, X); assert.ok(me.slowK < 0.5 && g.rush); ultEnd(g); ultAll([me, g], T, DT, X); assert.equal(me.slowK, 1);
}
{ // 끊긴 길(점프대) 앞에서 튕기면 높이 떠서 건너편에: 너무 빠르지 않고, 건너편 끝에 안 걸림. 끊긴 길 위에서 터진 RC카도 틈으로 안 떨어짐
  const J = makeTrack(MAPS.coast), [g0, g1] = J.gap, W = g1 - g0;
  for (const [d, k] of [[25, 0.9], [12, 0.3], [2, 0.6], [-10, 0.9]]) {
    const a = mk('a', 'bike'), e = mk('e', 'sport'), X = ctx(); at(e, Math.round((g0 - d) / J.seg), 0, 130, J); fling(e, J, a, { k, sd: 1, fw: 1, side: false }); assert.ok(e.thrown.v < 56, `${(e.thrown.v * 3.6).toFixed(0)}km/h`); const R = run([e], X, 4, () => !!e.thrown, J); assert.ok(R.dz < 0.35, `끝에 걸려 튐 ${R.dz}`); const s = e.trackS - g1; assert.ok(s > 0 && s < W + 60, `내려앉은 데 ${s}`);
  }
for (const back of [30, 12, -8]) { const r = mk('r', 'rc'), X = ctx(); at(r, Math.round((g0 - back) / J.seg), 0, 150, J); r.autoReturn = false; fire(r, [r], X, J); r.volt = { t: VOLT.run - 0.02, ph: 1, n: r.ult.n, s: r.trackS, d: 0, dv: 0, dh: 0, z: 0, sl: 0, done: false, hit: new Map() }; r.ult.t = VOLT.dur - r.volt.t; r.u = 90; run([r], X, 7, null, J); const q = r.trackS - g0; assert.ok(r.dmg.dead && !r.thrown && !r.out && (q < 1 || q > g1 - g0 - 1), `끊긴 길에서 터짐 ${back}: ${q.toFixed(0)}`); }
}
{ // 안 부딪히는 동안 겹쳐 있다가 그 시간이 끝나면: 한 번에 안 튀고 부드럽게 떨어짐. 그 뒤엔 보통처럼 부딪힘
  const a = mk('a', 'sport', 300, 0, 0), b = mk('b', 'sport', 300, 0.4, 0); a.passT = 0.01; assert.equal(collideCars(a, b), 0); a.passT = 0; let big = 0, n = 0;
  for (; n < 240; n++) { const x = [a.x, a.y, b.x, b.y]; collideCars(a, b); const m = Math.max(Math.hypot(a.x - x[0], a.y - x[1]), Math.hypot(b.x - x[2], b.y - x[3])); big = Math.max(big, m); if (m === 0) break; } assert.ok(big < 0.03 && n > 40 && n < 239, `한 걸음 ${big} ${n}`);
  const sep = Math.hypot(a.x - b.x, a.y - b.y); assert.ok(sep > 1.8, `${sep}`); const h = a.heading; b.x = a.x + Math.cos(h) * 4.4; b.y = a.y + Math.sin(h) * 4.4; a.u = 20; b.u = 0; assert.ok(collideCars(a, b) > 5, '이제는 부딪힘');
}
{ // 끌려가는 썰매도 안 부딪히는 차는 그냥 지나감
  const s = mk('s', 'sled'), o = mk('o', 'rc'); for (let i = 0; i < 60; i++) s.step(DT, go(s), T); o.x = s.tow.x; o.y = s.tow.y; o.z = s.z; o.u = 0; o.passT = 0.2; const x = o.x; assert.equal(towHit(s, o), 0); assert.equal(o.x, x); o.passT = 0; assert.ok(towHit(s, o) >= 0);
}
{ // 드리프트: 곧은 길에서 왼쪽 오른쪽으로 마구 꺾으면 GREAT·PERFECT도 없고 게이지도 안 참. 굽이를 제대로 돌면 참 (사용자 "그냥 대충 왼오로 드리프트 마구하면 궁이 차는 문제")
  const play = (zig, sec) => {
    const c = mk('me', 'sport', 10, 0, 90), X = ctx(); c.autoReturn = false; c.abs = false; const H = (i) => { i = ((i % T.count) + T.count) % T.count; return Math.atan2(T.ty[i], T.tx[i]); }, wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI, look = (a, b) => wrap(H(c.hint + Math.round((b * c.u) / T.seg)) - H(c.hint + Math.round((a * c.u) / T.seg))) * 57.3; let z = 1, zt = 0, hold = 0, n = 0, got = 0, k = 0; const R = { GOOD: 0, GREAT: 0, PERFECT: 0, BAD: 0 };
    for (let i = 0; i < sec / DT; i++) {
      let inp = go(c); if (zig) { zt -= DT; if (zt <= 0) { z = -z; zt = 0.7; } if (c.trackD > 3.5) z = 1; else if (c.trackD < -3.5) z = -1; inp = { steer: z * 0.9, gas: 1, brake: c.u > 12 && zt < 0.6 ? 1 : 0 }; }
      else { const b = look(0.1, 1.2), near = look(0, 0.6); if (!hold && Math.abs(b) > 22 && c.u > 14) hold = Math.sign(b); if (hold) { if (near * hold < 3) hold = 0; else inp = { steer: -hold * Math.min(1, 0.55 + Math.abs(near) / 45), gas: 1, brake: 1 }; } }
      c.step(DT, inp, T); if (Math.abs(c.u) < 1 && i % 480 === 0) c.resetToTrack(T); if (c.dmg.dead || c.dmg.hp < 50) c.dmg.revive(); X.now += DT; X.t += DT; c.stats.update(DT, c, X.t, T); ultAll([c], T, DT, X); const r = c.stats.rated; if (r && r.n !== n) { n = r.n; R[r.rate]++; } const A = c.ult.add; if (A && A.n !== k) { k = A.n; if (A.why === '드리프트') got += A.p; }
    } return { ...R, got };
  };
  const bad = play(true, 60), good = play(false, 60); assert.ok(bad.PERFECT === 0 && bad.GREAT <= 1 && bad.got < 12, `마구 ${JSON.stringify(bad)}`); assert.ok(good.got > bad.got * 2 && good.got > 12 && good.GREAT + good.PERFECT >= 2, `제대로 ${JSON.stringify(good)} 마구 ${JSON.stringify(bad)}`);
}
void L; void RAID; void RUSH;
console.log('ultmix ok');
