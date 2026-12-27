// (v0.245) 클래식 발동 능력 '로봇 팔' (js/classic/arm.js): 앞차를 잡아당겨 앞질러 나감 · 못 쓰는 때 · 다른 일과 겹칠 때 · AI · 온라인 · 리플레이
import './_seed.mjs';
import assert from 'node:assert/strict';
import { Car, collideCars, draftAll, swapStart, swapEnd } from '../js/car.js';
import { CarStats } from '../js/score.js';
import { MAPS, PLAY_MAPS } from '../js/maps.js';
import { makeTrack } from '../js/maketrack.js';
import { Rails } from '../js/rails.js';
import { buildTerrain, makeGround } from '../js/terrain.js';
import { racingLine, speedPlan, Driver } from '../js/ai.js';
import { ARM, armAll, armStart, armPhase, armNo, armTarget, armAi, armRuns } from '../js/classic/arm.js';
import { ultReset, ultAll, ultOn, ultBusy } from '../js/ult/ult.js';
import { fling } from '../js/ult/bike.js';
import { Online, packCar, applyCar, proxyStep } from '../js/online.js';
import { Recorder } from '../js/replay.js';

const DT = 1 / 240, W = {}, world = (id) => W[id] || (W[id] = (() => { const t = makeTrack(MAPS[id]); t.rails = new Rails(t); t.ground = makeGround(t, buildTerrain(t, t.terrainOpts || undefined)); return t; })()), T = world('coast');
const gap = (a, b, t = T) => { const d = b.trackS - a.trackS; return d - Math.round(d / t.length) * t.length; };
const put = (c, s, d = 0, kmh = 150, t = T) => { const i = Math.round((((s % t.length) + t.length) % t.length) / t.seg) % t.count; c.reset(t.x[i] - t.ty[i] * d, t.y[i] + t.tx[i] * d, Math.atan2(t.ty[i], t.tx[i]), t.z[i]); c.hint = i; c.trackS = t.s[i]; c.trackD = d; c.u = kmh / 3.6; c.gear = 4; return c; };
const mk = (id, kind, s, d = 0, kmh = 150, t = T) => { const c = new Car(); c.kind = kind; c.meta = { id }; c.stats = new CarStats(); c.boostReset(1); put(c, s, d, kmh, t); return c; };
const go = (c, t = T, v = 42) => { const n = (c.hint + Math.round(Math.max(8, c.u * 0.45) / t.seg)) % t.count, a = Math.atan2(t.y[n] - c.y, t.x[n] - c.x) - c.heading; return { steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(a), Math.cos(a)) * 3)), gas: c.u < v ? 1 : 0.2, brake: 0, boost: false }; };
// 곧은 자리 (해안)
const S0 = (() => { let b = 0, bv = 1e9; const m = Math.round(12 / T.seg), M = Math.round(240 / T.seg); for (let i = 0; i < T.count; i += m) { let v = Math.abs(((T.gap[0] - T.s[i]) % T.length + T.length) % T.length) < 400 ? 9 : 0; for (let k = 0; k < M; k += m) { const a = (i + k) % T.count, c = (a + m) % T.count; v += Math.abs(T.tx[a] * T.ty[c] - T.ty[a] * T.tx[c]); } if (v < bv) { bv = v; b = i; } } return T.s[b]; })();
const run = (all, sec, o = {}) => { const t = o.t || T; for (let i = 0; i < sec / DT; i++) { for (const c of all) if (c.remote) proxyStep(c, DT, t); else c.step(DT, o.inp ? o.inp(c, i) : go(c, t), t); draftAll(all); let hit = 0; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) hit = Math.max(hit, collideCars(all[a], all[b])); if (o.before) o.before(i); armAll(all, t, DT, o.ok || null, o.ev || null, i * DT); if (o.each && o.each(i, hit) === false) return i * DT; } return -1; };

{ // 탈것 여덟 가지를 모두 잡아당김: 0.4초 안에 움켜쥐고, 2초 안에 옆으로 비켜 앞지르고, 안 부딪히고, 갑자기 옮겨지지 않음
  for (const kind of ['sport', 'classic', 'horse', 'sled', 'bike', 'rc', 'runner', 'bit']) for (const D of [9, 24, 44]) {
    const a = mk('a', 'classic', S0, -1), b = mk('b', kind, S0 + D, 0.8, 146), ev = []; b.boost.g = 0; a.armReq = true; let grab = -1, past = -1, hit = 0, far = 0, side = 9, u1 = 0, top = 0, px = a.x, py = a.y; const hp = b.dmg.hp; let ub = 0, low = 99;
    run([a, b], 4, { ev, each: (i, h) => { const t = i * DT, S = a.arm; if (S && S.ph === 1 && grab < 0) { grab = t; ub = b.u; } if (grab >= 0 && past < 0) { hit = Math.max(hit, h); top = Math.max(top, a.u); low = Math.min(low, b.u); if (Math.abs(gap(a, b)) < 1) side = Math.min(side, Math.abs(a.trackD - b.trackD) - a.p.halfWidth - b.p.halfWidth); if (gap(a, b) < -(a.p.halfLength + b.p.halfLength)) { past = t; u1 = a.u; } } far = Math.max(far, Math.hypot(a.x - px, a.y - py) - a.speed * DT); px = a.x; py = a.y; } });
    const m = `${kind} ${D}m`; assert.equal(ev.length, 1); assert.ok(ev[0].a === a && ev[0].b === b, m); assert.ok(grab > ARM.open && grab < 0.45, `${m} 움켜쥠 ${grab}`); assert.ok(past > grab + 0.25 && past < grab + 2.1, `${m} 앞지름 ${(past - grab).toFixed(2)}`); assert.equal(hit, 0, `${m} 안 부딪힘`); assert.ok(side > 0.2, `${m} 스친 사이 ${side.toFixed(2)}`); assert.ok(far < 0.05, `${m} 껑충 ${far}`);
    assert.ok(u1 > b.u + 5 && top < 96, `${m} 빠르기 ${u1.toFixed(0)} ${top.toFixed(0)}`); assert.ok(b.dmg.hp < hp && b.dmg.hp > hp - 9, `${m} 내구도 ${b.dmg.hp}`); assert.equal(b.stats.by, 'a', '잡은 쪽이 깎은 것'); if (D > 9) assert.ok(low < ub - 3, `${m} 앞차가 느려짐 ${ub.toFixed(1)} → ${low.toFixed(1)}`); assert.ok(a.arm === null && !a.boost.on && Number.isFinite(a.x));
  }
}
{ // 게이지: 가득이면 두 번. 절반이 안 되면 안 나감 · 누르고 있어도 한 번 · 시간으로도 참
  const a = mk('a', 'classic', S0); const press = (n) => (c, i) => ({ ...go(c), boost: i % 24 < n }); let n = 0; run([a], 0.09, { inp: press(20) }); assert.equal(a.arms, 1); assert.ok(Math.abs(a.boost.g - 0.5) < 0.01); run([a], 3, { inp: (c) => ({ ...go(c), boost: true }) }); assert.equal(a.arms, 1, '누르고 있으면 한 번'); run([a], 0.02); run([a], 0.05, { inp: (c) => ({ ...go(c), boost: true }) }); assert.equal(a.arms, 2); n = a.boost.g; assert.ok(n < 0.06); run([a], 2.5); run([a], 0.05, { inp: (c) => ({ ...go(c), boost: true }) }); assert.equal(a.arms, 2, '모자라면 안 나감'); run([a], 8); assert.ok(a.boost.g > n + 0.055, '저절로 참');
  assert.ok(!a.robotOn, '이제 능력으로는 로봇이 안 됨');
}
{ // 앞에 차가 없으면 바닥을 잡고 튀어 나감 (add만큼), 핸들은 먹음. 뒤차·너무 먼 차·로봇·거대한 RC카는 안 잡음
  const a = mk('a', 'classic', S0, 0, 120), c = mk('c', 'classic', S0, 0, 120); a.autoReturn = false; let top = 0, dMin = 9; a.armReq = true; run([a], 1.6, { inp: (q) => ({ ...go(q, T, 34), steer: 0.6 * (a.arm && a.arm.ph === 1 ? 1 : 0) }), each: () => { top = Math.max(top, a.u); dMin = Math.min(dMin, a.trackD); } }); run([c], 1.6, { inp: (q) => go(q, T, 34) }); assert.ok(top > 120 / 3.6 + ARM.road.add - 2.5 && top < 120 / 3.6 + ARM.road.add + 4, `${top}`); assert.ok(gap(c, a) > 8, `번 거리 ${gap(c, a).toFixed(1)}`); assert.ok(dMin < -0.6, `핸들 ${dMin.toFixed(2)}`);
  const p = mk('p', 'classic', S0); for (const [q, w] of [[mk('q', 'sport', S0 - 12), '뒤'], [mk('q', 'sport', S0 + 70), '멂'], [Object.assign(mk('q', 'classic', S0 + 20), { robotOn: true }), '로봇'], [Object.assign(mk('q', 'rc', S0 + 20), { bigT: 5 }), '거대'], [Object.assign(mk('q', 'sport', S0 + 20), { safeT: 1 }), '막 나옴']]) assert.equal(armTarget(p, [p, q], T), null, w); assert.equal(armTarget(p, [p, mk('x', 'sport', S0 + 40), mk('y', 'bike', S0 + 18)], T).meta.id, 'y', '가까운 쪽');
}
{ // 못 쓰는 때: 길 밖 · 로봇 · 끊긴 길 앞 (게이지 그대로, 까닭을 알림)
  const a = mk('a', 'classic', T.gap[0] - 60); assert.equal(armNo(a, T), 'gap'); a.armReq = true; run([a], DT * 2); assert.ok(!a.arm && a.armNos === 1 && a.armWhy === 'gap' && a.boost.g > 0.99); const b = mk('b', 'classic', S0); b.robotOn = true; assert.equal(armNo(b, T), 'robot'); b.robotOn = false; b.goOut(b.trackS, T, false); assert.equal(armNo(b, T), 'off'); assert.equal(armNo(mk('c', 'classic', T.gap[0] - 220), T), '');
}
{ // 핸들: 막 잡았을 때 꺾은 쪽으로 앞지름 (자리가 있으면)
  for (const st of [1, -1]) { const a = mk('a', 'classic', S0), b = mk('b', 'sport', S0 + 26, 0, 140); a.autoReturn = false; a.armReq = true; let d = null; run([a, b], 2.4, { inp: (c) => (c === a ? { ...go(c), steer: a.arm && a.arm.ph === 1 ? st : go(c).steer } : go(c)), each: () => { if (d === null && Math.abs(gap(a, b)) < 1) d = a.trackD - b.trackD; } }); assert.ok(d !== null && Math.sign(d) === -st, `핸들 ${st} → ${d}`); }
}
{ // 겹칠 때: 날아가는 사이 앞차가 못 잡게 되면 게이지를 돌려받음 · 끌려가다 튕기거나 부서지거나 완주하거나 복귀하면 바로 끝나고 손만 돌아옴
  { const a = mk('a', 'classic', S0), b = mk('b', 'classic', S0 + 24); a.armReq = true; run([a, b], 0.1); assert.ok(a.arm && a.boost.g < 0.51); b.robotOn = true; run([a, b], 0.4); assert.ok(!armRuns(a) && a.boost.g > 0.99, `${a.boost.g}`); run([a, b], 0.6); assert.equal(a.arm, null); }
  const mid = (f, o = {}) => { const a = mk('a', 'classic', S0), b = mk('b', 'sport', S0 + 30); a.armReq = true; run([a, b], 0.75, o); assert.ok(armRuns(a) && ultBusy(a)); f(a, b); return [a, b]; };
  { const [a, b] = mid((c, d) => fling(c, T, d, { k: 0.5, sd: 1, fw: 1, side: false })); run([a, b], 0.1); assert.ok(a.thrown && !armRuns(a)); run([a, b], 3); assert.ok(!a.thrown && !a.arm && Math.abs(a.z - T.z[a.hint]) < 0.1); }
  { const [a, b] = mid((c) => c.dmg.blast()); run([a, b], 0.05); assert.ok(!armRuns(a)); run([a, b], 0.7); assert.equal(a.arm, null); }
  { let done = false; const o = { ok: (c) => !(done && c.meta.id === 'a') }, [a, b] = mid(() => { done = true; }, o); const x = a.trackS; run([a, b], 0.05, o); assert.ok(!armRuns(a) && a.passT > 0 && gap(a, { trackS: x }) < 0, '완주하면 풀려남'); run([a, b], 1, o); assert.equal(a.arm, null); }
  { const [a] = mid((c) => c.resetToTrack(T)); assert.ok(!a.arm && !a.armReq && a.slingT === 0); }
  { const [a, b] = mid((c, d) => { d.gone = true; }); run([a, b], 0.1); assert.ok(!armRuns(a)); }
  { const [a, b] = mid((c, d) => { const r = mk('r', 'runner', S0); swapStart(r, c); assert.ok(!c.arm && !r.arm && r.kind === 'classic'); swapEnd(r, T); assert.equal(r.kind, 'runner'); assert.ok(d); }); assert.ok(!a.arm && b); }
}
{ // 필살기 '변신'과: 팔이 나와 있을 때 변신하면 손만 돌아오고, 로봇인 동안은 팔 대신 앞차를 던짐 (v0.247). 끝나면 다시 쏠 수 있음
  const a = mk('a', 'classic', S0), b = mk('b', 'sport', S0 + 34), X = { on: true, now: 0, t: 0, ev: [], rank: () => 0, prog: null, ok: () => true, ai: () => false }; ultReset(a); ultReset(b); a.ult.g = 1; a.armReq = true; const o = { before: () => { X.now += DT; X.t += DT; ultAll([a, b], T, DT, X); } }; run([a, b], 0.7, o); assert.ok(armRuns(a)); a.ult.req = true; run([a, b], 0.05, o); assert.ok(ultOn(a) && a.robotOn && !armRuns(a)); run([a, b], 0.8, o); assert.equal(a.arm, null); a.boost.g = 1; const n = a.arms; put(b, a.trackS + 26, 0, 120); a.armReq = true; run([a, b], 0.7, o); assert.equal(a.arms, n); assert.equal(a.throws, 1, '로봇인 동안은 같은 단추로 앞차를 던짐'); assert.ok(a.boost.g < 0.6); run([a, b], 9.6, o); assert.ok(!ultOn(a) && !a.robotOn); put(a, S0); a.boost.g = 1; a.armReq = true; run([a, b], 0.05, o); assert.equal(a.arms, n + 1);
}
{ // 여섯 맵 어디서 써도: 숫자가 안 깨지고, 끌려가는 동안 벽 안쪽이고, 한 걸음에 안 튀고, 놓은 뒤 맵 밖으로 안 날아감
  let used = 0, fell = 0; for (const id of PLAY_MAPS) { const t = world(id), line = racingLine(t), plan = speedPlan(t, line); for (let s = 40; s < t.length; s += 310) for (const D of [0, 18, 40]) {
    const a = mk('a0', 'classic', s, 0, 100, t), b = mk('a1', 'sport', s + (D || t.length / 2), 0, 100, t); for (const c of [a, b]) { const i = c.hint; put(c, c.trackS, line[i], plan[i] * 3.6 * 0.88, t); c.abs = c.autoReturn = true; c.boost.g = 1; } const dr = [a, b].map((c, k) => new Driver(c, t, line, plan, { seed: k })); dr[0].hopT = 1e9; if (armNo(a, t)) continue; const wise = armAi(a, [a, b], t); used++; a.armReq = true; let far = 0, out = -9, px = a.x, py = a.y, pz = a.z;
    run([a, b], 4.5, { t, inp: (c) => dr[c === a ? 0 : 1].control(0, [a, b]), each: () => { assert.ok(Number.isFinite(a.x + a.y + a.z + a.u + a.heading), id); if (armRuns(a)) { const i = a.hint; out = Math.max(out, Math.abs(a.trackD) - t.wallAt(i)); } far = Math.max(far, Math.hypot(a.x - px, a.y - py) - a.speed * DT); if (!a.out) assert.ok(Math.abs(a.z - pz) < 0.25, `${id} ${s} 높이 ${a.z - pz}`); px = a.x; py = a.y; pz = a.z; } }); assert.ok(out < 0, `${id} ${s} ${D}: 벽 ${out.toFixed(2)}`); assert.ok(far < 0.12, `${id} ${s} ${D}: 껑충 ${far.toFixed(2)}`); if (wise) assert.ok(!(a.out && !a.out.jump) && !a.dmg.dead, `${id} ${s} ${D}: 맵 밖`); else if (a.out && !a.out.jump) fell++;
  } } assert.ok(used > 90 && fell <= 3, `${used} ${fell}`); console.log(`여섯 맵 ${used}번 · AI라면 안 쓸 데서 써서 맵 밖 ${fell}번`);
}
{ // AI: 앞에 차가 있고 굽이가 급하지 않으면 씀 · 막 잡혔던 사람은 또 안 잡음
  const a = mk('a0', 'classic', S0), b = mk('p1', 'sport', S0 + 25), human = (o) => o.meta.id[0] !== 'a'; assert.ok(armAi(a, [a, b], T, human)); b.tugQ = 5; assert.ok(!armAi(a, [a, b], T, human)); b.tugQ = 0; put(b, S0 + 200); a.boost.g = 0.6; assert.ok(!armAi(a, [a, b], T, human), '앞이 비면 아낌'); a.boost.g = 1; put(a, S0 + 32, 0, 120); assert.ok(armAi(a, [a, b], T, human), '가득이면 바닥이라도'); put(a, S0); put(b, S0 + 25); a.armReq = true; run([a, b], 0.6); assert.ok(b.tugQ > ARM.spare - 1);
}
{ // 온라인: 남이 쏜 것을 받으면 — 남의 클래식 자리는 받은 대로, 잡힌 내 차는 이 기기에서 느려지고 내구도가 깎임. 끝나면 흔적 없음
  const a = mk('p1', 'classic', S0), b = mk('me', 'sport', S0 + 26); a.remote = true; applyCar(a, packCar(a)); armStart(a, b, T, 0.08); const u0 = b.u; let low = 99, seen = 0; run([a, b], 1.2, { each: () => { low = Math.min(low, b.u); seen = Math.max(seen, armPhase(a)); } }); assert.ok(low < u0 - 3 && b.dmg.hp < 100 && b.tugs === 1, `${u0} ${low}`); assert.ok(seen > 1.2); run([a, b], 3); assert.equal(a.arm, null, '끝남');
  const c = mk('me', 'classic', S0), d = mk('p1', 'sport', S0 + 26); d.remote = true; applyCar(d, packCar(d)); c.armReq = true; const hp = d.dmg.hp; run([c, d], 2.5); assert.ok(gap(c, d) < -4, '남의 차도 앞지름'); assert.equal(d.dmg.hp, hp, '내구도는 그 차를 모는 기기가');
  const conn = (peer) => { const h = {}, sent = []; return { peer, metadata: { role: 'racer', ch: 'ctl', ver: '9', map: 'desert', car: 'classic', color: 0 }, open: true, sent, on(e, f) { (h[e] ||= []).push(f); }, send(m) { sent.push(m); }, close() {}, fire(e, ...x) { for (const f of h[e] || []) f(...x); } }; };
  const h = {}, on = new Online({ code: 'HOST1', on(e, f) { h[e] = f; } }, '9', 'desert'), got = []; on.create(); on.on('ctl', (m) => got.push(m)); const [p, q] = ['steerfone-AAA', 'steerfone-BBB'].map((n) => { const k = conn(n); h.racer(k); k.fire('open'); return k; });
  p.fire('data', { t: 'arm', a: 'p1', b: 'a0' }); p.fire('data', { t: 'arm', a: 'p2', b: 'p1' }); p.fire('data', { t: 'arm', a: 'p1', b: '' }); assert.deepEqual(got, [{ t: 'arm', a: 'p1', b: 'a0' }, { t: 'arm', a: 'p1', b: '' }]); assert.equal(q.sent.filter((m) => m.t === 'arm').length, 2); assert.equal(p.sent.filter((m) => m.t === 'arm').length, 0); on.sendArm({ a: 'p0', b: '' }); assert.deepEqual(q.sent.at(-1), { t: 'arm', a: 'p0', b: '' }); for (const L of on.links.values()) clearInterval(L.timer);
}
{ // 리플레이: 단계와 잡은 차 번호가 그대로 돌아오고, 던지기 자세(th)와 안 섞임
  const R = new Recorder(); R.reset(1); for (let i = 0; i < 60; i++) { const t = i / 30; R.sample(t, [{ x: 0, y: 0, z: 0, pitch: 0, th: 0, arm: t < 0.3 ? 0 : t < 0.6 ? (t - 0.3) / 0.3 + 0.001 : t < 1.4 ? 1.001 + (t - 0.6) * 0.36 : 0, armO: 2 }]); }
  const at = (t) => R.pose(0, t, {}); assert.ok(at(0.2).arm === 0 && at(1.8).arm === 0); assert.ok(Math.abs(at(1.0).arm - 1.145) < 0.02 && at(1.0).armO === 2 && !at(1.0).th, JSON.stringify([at(1.0).arm, at(1.0).armO, at(1.0).th]));
}
console.log('arm ok');
