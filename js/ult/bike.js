// 오토바이 필살기 '오토바이 날리기' (사용자가 고른 것: "오토바이 날리기,1인칭으로"):
//   누르면 화면이 레이서의 눈이 되어 왼손으로 시한폭탄을 연료통에 탁 붙이고(stick초 — 사용자 "C4? 시한폭탄 같은 거 오토바이에다 붙히는 컨셉으로"), 스로틀을 끝까지 감아 rev초에 안장을 박차고 뛰어오르며 타던 오토바이를 앞차들 속으로 쏨.
//   날아간 오토바이는 붉은 숫자가 0이 되는 순간(뛰어오른 뒤 boom초) 노린 차에서 터져 둘레 차들을 하늘로 튕겨 올리고, see m 안의 모두가 잠깐 느려짐("폭팔 할 때 좀 그 주변 보고 있는 사람들이나 그런 사람들 느려지게"). 레이서는 길을 따라 날다가 뒤에서 달려온 새 오토바이에 내려앉음 (내구도도 새것)
//   떠 있는 동안 핸들로 옆자리를 옮길 수 있고, 켜진 동안은 안 다치고 안 부딪힘. 앞에 아무도 없으면 miss m 앞에서 터짐
// 순수 JS (물리 js/car.js · 시험 · 그림이 같이 씀). 날아가는 오토바이의 길을 여기서 정하고 그림(js/ult/eject.js)이 같은 셈을 씀. 값은 임시값
import { along, where, gripOf, throwable, longToss, syncClock, easeIn } from './classic.js';

export const EJECT = {
  dur: 6.0, stick: 0.72, rev: 1.35, air: 2.45, boom: 1.2, // 켜져 있는 초 (= 1인칭인 동안. 사용자 "1인칭 좀 오래 하게좀": 4.1 → 6.0, 내려앉은 뒤에도 2.2초 더) · 시한폭탄이 연료통에 붙는 때 · 안장에 앉아 있는 초 · 떠 있는 초 · 뛰어오른 뒤 터지는 때
  see: 90, hush: { k: 0.35, in: 0.09, hold: 0.8, out: 0.6 }, // 터질 때 이 거리 안의 모두가 느려짐 m · 시간이 흐르는 빠르기 · 느려지는 초 · 이어지는 초 · 돌아오는 초
  force: 2.1, ride: 1.45, // 안장에 앉아 있는 동안 미는 힘 배율 · 새 오토바이로 달리는 동안
  high: 3.9, low: 1.4, head: 2.3, // 뛰는 높이 m · 천장이나 신호 문이 있으면 적어도 이만큼 · 발밑에서 머리 위 여유까지 m
  keep: [36, 62], brake: 9, // 내려앉을 때 빠르기 [적어도, 많아야] m/s · 그 앞 굽이는 이만큼(m/s²) 줄여서 돌 수 있게
  side: 9, edge: 1.7, // 떠 있는 동안 핸들로 옆으로 가는 m/s · 벽에서 이만큼 안쪽까지
  ahead: [12, 130], wide: 14, miss: 60, // 노리는 거리 m · 길 옆으로 이만큼 안 · 앞에 아무도 없으면 이만큼 앞에서 터짐
  r: 15, up: [4, 9.5], g: 13, away: 9, slow: 0.6, hp: [8, 40], // 폭발이 닿는 반지름 m · [끝, 가운데]에서 튕겨 오르는 m/s · 떨어지는 빠르기 · 앞뒤로 밀리는 m/s · 남는 빠르기 · 닳는 내구도 %
  after: 1.3, // 내려앉은 뒤에도 안 부딪히는 초
  ai: [18, 100], // AI: 이 거리 안에 앞차가 있으면 씀 m
};
const TAU = Math.PI * 2, G = 9.81, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => a - Math.round(a / TAU) * TAU, sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const P = {}, Q = {};
const gapTo = (L, a, b) => { const d = a - b; return d - Math.round(d / L) * L; }; // 코스 거리 차이 (+ = 앞)
const ok = (e, c, X) => e !== c && throwable(e) && !(X && X.ok && !X.ok(e));

// 노릴 차: 앞 ahead m 안에서 폭발에 함께 휘말릴 차가 가장 많은 차 (같으면 가까운 차). 전에 고른 차 was가 아직 괜찮으면 그대로
export function ejectTarget(c, cars, track, X = null, was = null) {
  if (!track || !track.length || c.out) return null; const L = track.length, A = EJECT.ahead; let best = null, bs = 0;
  for (const e of cars) {
    if (!ok(e, c, X)) continue; const d = gapTo(L, e.trackS, c.trackS); if (d < A[0] || d > A[1] || Math.abs((e.trackD || 0) - (c.trackD || 0)) > EJECT.wide || Math.abs(e.z - track.z[e.hint < 0 ? 0 : e.hint]) > 3) continue;
    let k = e === was ? 2.5 : 1 - 0.004 * d; for (const f of cars) if (f !== e && ok(f, c, X) && Math.abs(gapTo(L, f.trackS, e.trackS)) < EJECT.r * 0.7) k += 1; if (k > bs) { bs = k; best = e; }
  }
  return best;
}
// 못 쓰는 까닭: 길 밖이나 점프대에서 떠 있을 때
export const ejectNo = (c) => (c.out || c.air ? 'off' : '');
export function ejectAi(c, cars, track) { const o = ejectTarget(c, cars, track); if (!o) return 0; const d = gapTo(track.length, o.trackS, c.trackS); return d > EJECT.ai[0] && d < EJECT.ai[1] ? 1 : 0; }

export function ejectStart(c, cars, track, X) {
  c.climb = null; c.flung = null; c.bomb = { t: 0, ph: 0, n: c.ult ? c.ult.n : 0, o: c.remote ? c.bombO || null : ejectTarget(c, cars, track, X), R: null }; c.bombO = null; c.ultF = EJECT.force; if (c.boost) c.boost.on = c.boost.was = false; c.ejects = (c.ejects || 0) + 1;
}
export const ejectStop = (c) => ejectAir(c); // 완주한 뒤: 떠 있으면 마저 내려앉음
export function ejectEnd(c) { if (c.bomb && c.bomb.ph === 1 && !c.remote && c._ejT) land(c, c._ejT); c.bomb = null; }
// 둘레 사람들이 느려짐: 터진 뒤 t초(진짜 시간)에 그 사람의 시간이 흐르는 빠르기
export function hushK(t) { const H = EJECT.hush; return t >= 0 && t < H.in + H.hold + H.out ? 1 - (1 - H.k) * Math.min(sm(t / H.in), 1 - sm((t - H.in - H.hold) / H.out)) : 1; }
// 물리 스텝마다 (js/ult/ult.js ultAll 끝): 느려진 사람마다 제 시계 (c.hushT, 없으면 −1). dt는 진짜 시간
export function hushAll(cars, dt) { for (const c of cars) if (c.hushT >= 0) { c.hushT += dt; const k = hushK(c.hushT); if (k < 1) c.slowK = Math.min(c.slowK ?? 1, k); else if (c.hushT > EJECT.hush.in) c.hushT = -1; } }
export const hushWorld = (mine) => { let k = 1; for (const c of mine) if (c && c.hushT >= 0) k = Math.min(k, hushK(c.hushT)); return k; }; // 이 화면의 세상이 흐르는 빠르기 (내 차가 느려졌을 때)
// 시한폭탄에 뜨는 숫자: 터질 때까지 남은 초 (붙기 전엔 −1)
export const fuseLeft = (th) => (th >= EJECT.stick ? Math.max(0, EJECT.rev + EJECT.boom - th) : -1);
export const BEEPS = [1.76, 1.40, 1.07, 0.79, 0.56, 0.38, 0.25, 0.16, 0.09, 0.04]; // 남은 초가 이만큼일 때마다 삑
// 3인칭에서 왼손 손목이 가는 자리 (오토바이 좌표) { k 핸들에서 떠난 몫, p }: 옆에서 꺼내 → 연료통 위로 → 탁 → 핸들로
const REACH = [[0, -0.34, 0.965, -0.36], [0.24, -0.33, 0.86, 0.22], [0.52, -0.16, 1.30, 0.02], [EJECT.stick, -0.12, 1.165, -0.02], [EJECT.stick + 0.1, -0.12, 1.16, -0.02], [EJECT.stick + 0.44, -0.34, 0.965, -0.36]];
export function stickReach(th, out) {
  const n = REACH.length - 1; out.k = 0; if (!(th > 0) || th >= REACH[n][0]) return out; let i = 0; while (th > REACH[i + 1][0]) i++; const a = REACH[i], b = REACH[i + 1], q = (th - a[0]) / (b[0] - a[0]), e = i === 2 ? q * q : sm(q); out.k = 1; for (let j = 0; j < 3; j++) out.p[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * e; return out;
}
export const ejectAir = (c) => !!(c.bomb && c.bomb.ph === 1); // 떠 있음

// 켜져 있는 동안 물리 스텝마다 (모두 움직인 뒤): 시계 · 뛰어오름 · 날아가는 오토바이 · 터짐
export function ejectStep(c, cars, track, dt, X) {
  let S = c.bomb; const U = c.ult; if (!S || (U && S.n !== U.n)) { ejectStart(c, cars, track, X); S = c.bomb; if (U) S.t = Math.max(0, EJECT.dur - U.t); if (S.t > EJECT.rev + 0.3) S.ph = c.remote && S.t < EJECT.rev + EJECT.air ? 1 : 2; } // (온라인 남의 것을 뛰어오른 뒤에야 봤음: 엉뚱한 데서 또 터지지 않게 폭탄은 없던 걸로)
  const rate = S.ph === 1 && S.T > 0 ? EJECT.air / S.T : 1; S.t += dt * rate; if (rate !== 1 && U && !c.remote) U.t += dt * (1 - rate); // (끊긴 길을 건너느라 더 오래 뜨면 시계도 그만큼 천천히)
  c.passT = Math.max(c.passT || 0, 0.12); if (c.remote && U) syncClock(S, EJECT.dur - U.t); if (!c.remote) c.ultF = S.ph === 1 ? 1 : S.ph === 2 ? EJECT.ride : EJECT.force; if (!track || !track.length) return;
  if (S.ph === 0 && S.t >= EJECT.rev) {
    if (!c.remote && (c.out || c.held || c.thrown)) { c.bomb = null; U.t = 0; U.k = null; U.g = 1; c.ultF = 1; return; } // (그새 길 밖으로 나감: 게이지를 돌려줌)
    if (!c.remote) { S.o = ejectTarget(c, cars, track, X, S.o); if (X && X.eject) X.eject(c, S.o); } S.R = { s: c.trackS, d: c.trackD || 0, u: Math.max(8, c.u), hit: false }; S.ph = 1; c.leaps = (c.leaps || 0) + 1; if (!c.remote) takeoff(c, track, S);
  }
  if (S.R && !S.R.hit && S.t >= EJECT.rev + EJECT.boom) { S.R.hit = true; blast(c, cars, track, rocketAt(S.R, S.o, EJECT.boom, track, Q), X); }
  if (c.remote && S.ph === 1 && S.t >= EJECT.rev + EJECT.air) S.ph = 2;
}
// 날아가는 오토바이의 자리: R = { s, d, u } 뛰어오른 자리·빠르기, o = 노린 차 (지금 자리를 따라감 — 없으면 miss m 앞), t = 뛰어오른 뒤 초 → { s, d, k 0~1 }
export function rocketAt(R, o, t, track, out) {
  const L = track.length, k = clamp(t / EJECT.boom, 0, 1), s0 = R.s + R.u * Math.min(t, EJECT.boom), os = o ? (o.trackS !== undefined ? o.trackS : track.s[o.hint >= 0 ? o.hint : 0]) : 0, od = o ? (o.trackD !== undefined ? o.trackD : o.d || 0) : clamp(R.d * 0.5, -3, 3);
  const ds = o ? Math.max(2, gapTo(L, os, s0)) : EJECT.miss; out.s = s0 + ds * k ** 1.45; out.d = R.d + (od - R.d) * sm(k * 1.15); out.k = k; return out;
}

// ---------- 떠 있는 동안 ----------
// 머리 위: 길 위를 지나는 다른 길(고가)·터널·출발선의 신호 문 → 뛸 수 있는 높이
function room(track, s0, len) {
  const L = track.length, n = track.count, seg = track.seg, T = track.tunnel; let hi = EJECT.high; const over = (a, b) => { const d = gapTo(L, (a + b) / 2, s0 + len / 2); return Math.abs(d) < (Math.abs(b - a) + len) / 2; };
  if (T && over(T[0] - 6, T[1] + 6)) hi = EJECT.low; if (over(-9, 9)) hi = Math.min(hi, EJECT.low);
  for (let x = 0; x < len && hi > EJECT.low; x += 6) { const p = along(track, s0 + x, P); for (let j = 0; j < n; j += Math.max(1, Math.round(5 / seg))) { const dz = track.z[j] - p.z; if (dz < 3) continue; const dx = track.x[j] - p.x, dy = track.y[j] - p.y, w = track.wallHalf + 3; if (dx * dx + dy * dy < w * w) hi = Math.max(EJECT.low, Math.min(hi, dz - 1.4 - EJECT.head)); } }
  return hi;
}
export const bend = (t, i, m) => { const n = t.count, a = ((i % n) + n) % n, b = (a + m) % n; return (t.tx[a] * t.ty[b] - t.ty[a] * t.tx[b]) / (m * t.seg); }; // 길이 휘는 정도 1/m
// 코스 s에서 몰 수 있는 빠르기: 앞의 굽이마다 돌 수 있는 빠르기에서 거꾸로 셈
export function safeV(c, track, s) {
  const p = c.p, i = Math.round(s / track.seg), m = Math.max(1, Math.round(8 / track.seg)); let v = EJECT.keep[1];
  for (let x = 0; x < 170; x += 8) { const q = Math.abs(bend(track, i + Math.round(x / track.seg), m)); if (q > 1e-4) v = Math.min(v, Math.sqrt((0.8 * (p.mu || 1.2) * G) / q + 2 * EJECT.brake * Math.max(0, x - 10))); } return v;
}
function takeoff(c, track, S) {
  const L = track.length, q = along(track, c.trackS, P); S.f = 0; S.T = EJECT.air; S.s = c.trackS; S.d = c.trackD || 0; S.dv = 0; S.dh = wrap(c.heading - q.h); S.z = c.z - q.z; S.u0 = c.u;
  let v = Math.max(EJECT.keep[0], c.u), d = ((c.u + v) / 2) * S.T;
  if (track.gap) { const w = track.gap[1] - track.gap[0], a = gapTo(L, track.gap[0], c.trackS); if (a > -w - 4 && d > a - 46 && d < a + w + 14) { const far = a + w + 16; S.T = clamp((far * 2) / (c.u + v), EJECT.air * 0.7, EJECT.air * 1.7); if (((c.u + v) / 2) * S.T < far - 1) v = Math.min(75, (2 * far) / S.T - c.u); d = far; } } // (점프대와 끊긴 길에는 안 내려앉음: 건너편까지)
  S.v1 = Math.max(18, Math.min(v, Math.max(safeV(c, track, c.trackS + d), 18))); if (S.T !== EJECT.air) S.v1 = v; S.h = room(track, c.trackS, d + 10); c._ejT = track;
}
// 떠 있는 동안의 한 걸음 (js/car.js _step 맨 앞): 길을 따라 날아감 — 굽은 길도 따라가고, 핸들은 옆자리만 옮김
export function ejectFly(c, inp, track, dt) {
  const S = c.bomb, E = EJECT; c.passT = Math.max(c.passT || 0, 0.2); c.dmg.god = true; c.v = c.r = 0; c.delta = 0; c.accLong = c.accLat = 0; c.hit = 0; c.railHit = null; c.skid = c.brkSkid = 0; c.hb = false; c.surface = 0; c.slam = 0; c.touched = false; c.inGas = 1; c.inBrk = 0; c.roll = c.pitch = 0;
  if (!track || !track.length) return; S.f = Math.min(S.T, S.f + dt); const k = S.f / S.T; c.u = S.u0 + (S.v1 - S.u0) * sm(k * 1.1); S.s += c.u * dt;
  const want = c.autoReturn ? clamp((S.aim ?? S.d) - S.d, -1, 1) * 5 : -clamp(+inp.steer || 0, -1, 1) * E.side; S.dv += (want - S.dv) * (1 - Math.exp(-dt * 6)); const q = along(track, S.s, P), lim = easeIn(S, track.wallHalf + (track.wide ? track.wide[q.i] : 0) - E.edge, dt);
  S.d = clamp(S.d + S.dv * dt, -lim, lim); if (Math.abs(S.d) >= lim && S.dv * S.d > 0) S.dv = 0;
  const e = 1 - sm(k * 1.3); c.x = q.x - q.ty * S.d; c.y = q.y + q.tx * S.d; c.z = q.z + S.z * e + S.h * 4 * k * (1 - k); c.heading = q.h + S.dh * e + Math.atan2(S.dv, Math.max(10, c.u)) * 0.6 * sm(k * 4) * sm((1 - k) * 5); where(c, track, q.i);
  if (k >= 1) land(c, track);
}
function land(c, track) {
  const S = c.bomb, q = where(c, track, c.hint); c.z = q.z; c._ejT = null; if (S) S.ph = 2; c.passT = Math.max(c.passT || 0, EJECT.after); c.lands = (c.lands || 0) + 1; c.gear = Math.max(1, c.gear || 1);
  if (c.dmg && !c.dmg.dead) c.dmg.revive(); // (새 오토바이)
}

// ---------- 터짐 ----------
// 가운데 (코스 s, 옆 d)에서 r m 안의 탈것을 튕겨 올림 — 각 기기가 제 차만. 로봇·거대한 RC카는 밀리기만 함
export function blast(c, cars, track, at, X) {
  const E = EJECT, L = track.length; c.booms = (c.booms || 0) + 1; c.boomS = at.s; c.boomD = at.d;
  for (const e of cars) if (!e.gone && !(e.dmg && e.dmg.dead) && Math.abs(gapTo(L, e.trackS, at.s)) < E.see && !(X && X.ok && !X.ok(e))) { e.hushT = 0; e.hushes = (e.hushes || 0) + 1; } // (보고 있던 사람 모두 — 던진 사람도, 온라인 남의 차도 각 기기가 같은 셈으로)
  for (const e of cars) {
    const solid = e.robotOn || e.big; if (e === c || e.remote || !e.dmg || (X && X.ok && !X.ok(e)) || (solid ? e.gone || e.out || e.held || e.thrown || e.th || e.volt || e.dmg.dead : !throwable(e))) continue; // (슈팅 모드·과충전·잔상·폭탄을 쓰는 중이면 안 튕김 — 예전엔 튕겼다가 끝나면 있던 자리로 되돌아갔음)
    const ds = gapTo(L, e.trackS, at.s), dd = (e.trackD || 0) - at.d, D = Math.hypot(ds, dd); if (D > E.r + e.p.halfLength * 0.5) continue;
    const k = 1 - clamp((D - 2) / E.r, 0, 1), sd = Math.abs(dd) > 0.3 ? Math.sign(dd) : (e.trackD || 0) > 0 ? -1 : 1, fw = ds >= 0 ? 1 : -1; if (c.meta && e.stats) e.stats.contact(c.meta.id, X ? X.t : 0); e.touched = true;
    if (solid) { e.v += sd * 3 * k; e.hit = Math.max(e.hit || 0, 6); e.kickT = (e.kickT || 0) + sd * 3 * k; continue; }
    fling(e, track, c, { k, sd, fw, side: Math.abs(dd) > Math.abs(ds) * 0.8 });
  }
}
// 하늘로 튕겨 올라 구르며 앞·옆으로 날아갔다가 바퀴로 내려앉음 (js/ult/classic.js carriedStep이 움직임)
export function fling(e, track, c, { k, sd, fw, side, hp = 0 }) { // hp: 닳는 내구도 % (없으면 세기 k만큼)
  const E = EJECT, dm = hp || E.hp[0] + (E.hp[1] - E.hp[0]) * k, g = gripOf(e.kind), W = track.roadHalf ? track.roadHalf - 1.5 : 4, z0 = along(track, e.trackS, Q).z, h0 = Math.max(0, e.z - z0), n = k > 0.62 ? 2 : 1;
  let up = E.up[0] + (E.up[1] - E.up[0]) * k, T = (up + Math.sqrt(up * up + 2 * E.g * h0)) / E.g, v = Math.max(6, e.u * E.slow + fw * E.away * (0.35 + k)); if (track.gap) { const w = track.gap[1] - track.gap[0], a = gapTo(track.length, track.gap[0], e.trackS), x = v * T; if (a > -w - 5 && x > a - 44 && x < a + w + 12) { if (a > 30) v = Math.max(1, (a - 46) / T); else { const J = longToss(track, e.trackS, a + w + 14, h0, E.g, T); T = J.T; up = J.up; v = (a + w + 14) / T; } } }
  e.dmg.god = false; e.dmg.roll((dm * 0.55 * e.dmg.tough) / clamp(e.dmg.tough, 0.7, 1.3), -1.9 * fw, 0.7 * -sd, 0.1); e.hit = 12; e.blasts = (e.blasts || 0) + 1; e.blastK = k;
  if (e.boost) e.boost.on = e.boost.was = false; e.climb = null; e.hopReq = false; e.sl = null; e.flung = null; e.downT = 0; e.burnT = Math.max(e.burnT || 0, 0.9 * k);
  e.thrown = { t: 0, T, s: e.trackS + g[4], v, h: h0 + g[3], z0, z1: along(track, e.trackS + v * T, Q).z, d: e.trackD || 0, d1: clamp((e.trackD || 0) + sd * (1.5 + 4 * k), -W, W), p: 0, w: side ? 0 : (-fw * n * TAU) / T, rw: side ? (sd * n * TAU) / T : 0, dh: wrap(e.heading - along(track, e.trackS, Q).h), side: sd, cu: g[3], cf: g[4], by: c.meta ? c.meta.id : null, up, g: E.g, hp: dm * 0.45, land: 0.86 }; e.tosses = (e.tosses || 0) + 1;
}
// 그림·리플레이: 켠 뒤 지난 초 (0 = 안 씀)
export const ejectTime = (c, lag = 0) => (c.bomb ? Math.max(0.001, c.bomb.t - lag) : 0);
// 혼자 할 때의 시간 배율 (켠 뒤 t초): 박차고 뛰어오르는 순간 잠깐 느려짐. 터질 때는 hushAll (사람이 둘 이상이면 안 느려짐 — js/main.js slomoScale)
const SLOW = [[EJECT.rev - 0.02, EJECT.rev + 0.36, 0.55, 0.07, 0.22]]; // [처음, 끝, 배율, 느려지는 초, 돌아오는 초]
export function ejectSlow(t) { let k = 1; for (const [a, b, v, i, o] of SLOW) if (t > a - i && t < b + o) k = Math.min(k, 1 - (1 - v) * Math.min(sm((t - a + i) / i), sm((b + o - t) / o))); return k; }
// 보기 v (th = 켠 뒤 초, hint·x·y·z)에 길에서 뜬 높이 eh를 넣음
export function ejectSee(v, track) {
  const t = (v.th || 0) - EJECT.rev; if (!(t > 0) || t > EJECT.air * 1.75 || !track || !track.x) { v.eh = 0; return; } const i = v.hint >= 0 ? Math.min(track.count - 1, Math.round(v.hint)) : 0;
  v.eh = Math.max(0, v.z - along(track, track.s[i] + (v.x - track.x[i]) * track.tx[i] + (v.y - track.y[i]) * track.ty[i], P).z); if (v.eh < 0.03 && t > 0.3) v.eh = 0;
}
// 떠 있는 동안 오토바이와 레이서의 모습: 새 오토바이는 내려앉기 come초 전부터 back m 뒤에서 달려와 밑으로 들어옴
export const COME = { t: 0.95, back: 26 };
export function ejectLook(v, out) {
  const t = (v.th || 0) - EJECT.rev, h = v.eh || 0, left = EJECT.air - t, air = t > 0 && (h > 0 || t < 0.3); out.on = air; out.away = air && left > COME.t; out.y = air ? -h : 0; out.z = air ? COME.back * (1 - clamp((COME.t - left) / (COME.t - 0.12), 0, 1)) ** 2.1 : 0; out.k = air ? sm(t / 0.22) * Math.max(sm(left / 0.30), sm((h - 0.25) / 0.5) * 0.4) : 0; out.q = clamp(t / EJECT.air, 0, 1); return out;
}
