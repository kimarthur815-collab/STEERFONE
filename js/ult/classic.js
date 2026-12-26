// 클래식 필살기 '변신' (v0.245 사용자 "그리고 클래식 궁을 변신으로 하고 발동능력을 다르게 바꾸자" — v0.244까지는 필살기가 '던지기', 변신은 발동 능력이었음. 이제 발동 능력은 '로봇 팔': js/classic/arm.js)
//   누르면 달리는 채로 로봇으로 일어섬 (MORPH.dur초: 부스트처럼 밀리고 · 무적 · 다른 차를 밟으면 납작 + 내구도 −50% — js/car.js collideCars)
//   로봇인 동안 로봇 팔을 쓰면 앞차를 집어 던짐 (v0.247 — 그전엔 필살기를 한 번 더, 변신에 한 번): 뛰어올라 앞차 바로 뒤에 내려앉고, 꽁무니를 움켜쥐어 머리 위로 넘겨 뒤로 내던짐.
//   던져진 차는 공중에서 두 바퀴 돌고 뒤쪽 길에 바퀴로 내려앉아 휘청거리며 다시 달림
//   앞에 던질 차가 없거나 터널 안이면 안 던져짐. 뛰어드는 사이에 못 던지게 되면(로봇으로 변함·점프대에서 뜀) 그냥 내려앉고 다시 던질 수 있음
// 순수 JS (물리·시험·그림이 같이 씀). 손이 가는 길을 여기서 정하고 로봇의 팔이 그 길을 따라감 (js/ult/throwpose.js). 값은 임시값
import { ARM as REACH } from '../classic/arm.js'; // (로봇 팔 게이지 — 서로 부르지만 함수 안에서만 씀)
export const MORPH = {
  dur: 10, force: 1.5, // 로봇인 초 · 미는 힘 배율 (부스트와 같음)
  up: 1.2, left: 1.3, // 변신한 지 이만큼 지나면 던질 수 있음 (다 일어선 뒤) · 던진 뒤에도 이만큼은 더 로봇 (초)
  ai: [6, 70], // AI: 이 거리에 앞차가 있으면 변신 m
};
export const THROW = {
  ahead: [1, 60], side: 13, // 앞 몇 m까지 · 옆으로 몇 m까지
  leap: [0.42, 0.62], leapV: 80, hop: 2.4, stand: 1.35, // 뛰어드는 초 [가까울 때, 멀 때] · 1초에 좁히는 m · 뛰는 높이 m · 꽁무니에서 이만큼 뒤에 섬 m
  grip: 0.18, swing: 0.62, // 움켜쥐는 초 · 들어서 넘기는 초
  back: 26, up: 6, g: 13, turns: 2, keep: 9, land: 0.8, // 로봇에서 뒤로 m/s · 위로 m/s · 떨어지는 빠르기 m/s² · 바퀴로 설 때까지 모두 몇 바퀴 · 땅 기준 적어도 앞으로 m/s · 내려앉으며 남는 빠르기
  hp: 18, crush: 5, wob: 1.3, // 내려앉으며 · 움켜쥐일 때 닳는 내구도 % · 휘청거리는 초
  ai: 45, // AI: 이만큼 안에 앞차가 있으면 던짐 m
};
export const RELEASE = THROW.grip + THROW.swing;
const D2R = Math.PI / 180, TAU = 2 * Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => a - Math.round(a / TAU) * TAU, sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
// 손으로 쥐는 자리 (그 탈것 기준): 뒤로 m · 높이 m · 두 손 사이의 반 m · 무게중심 [높이, 앞으로] m (썰매는 뒤의 썰매 꽁무니를 쥐고 루돌프까지 통째로)
const GRIP = { sport: [2.05, 0.5, 0.82, 0.45, 0], classic: [2.05, 0.55, 0.82, 0.5, 0], bit: [2.05, 0.5, 0.82, 0.45, 0], horse: [0.95, 1.15, 0.36, 1.0, 0], sled: [4.1, 0.55, 0.42, 0.6, -2.2], runner: [0.05, 0.98, 0.26, 0.95, 0], bike: [0.75, 0.72, 0.26, 0.6, 0], rc: [0.42, 0.16, 0.3, 0.13, 0] };
export const GRIPS = Object.keys(GRIP); // (번호 = 탈것 종류 — 그림·리플레이)
export const gripOf = (kind) => GRIP[typeof kind === 'number' ? GRIPS[kind] : kind] || GRIP.sport;

// 넘기는 동안 (s 0~1): 손 자리 [앞, 높이] (로봇 발밑 기준 m), 들린 탈것이 젖혀진 각 ps (0 = 앞을 봄, 90° = 하늘을 봄). 어깨가 숙였다 젖혀지며 팔이 아래에서 머리 위까지 돎
const ARM = { f: [0.78, -0.95], z: [2.14, 1.64], r: 1.72, a: [-71, 151], b: 88, e: [1.75, 2.9] };
export function swingAt(s, out = {}) {
  const a = clamp(s, 0, 1), ph = (ARM.a[0] + ARM.a[1] * a ** ARM.e[0]) * D2R, k = sm(a);
  out.ps = ARM.b * a ** ARM.e[1] * D2R; out.f = ARM.f[0] + ARM.f[1] * k + ARM.r * Math.cos(ph); out.z = ARM.z[0] + ARM.z[1] * k + ARM.r * Math.sin(ph); return out;
}
// 들린 탈것의 자리: 로봇 발밑에서 [앞 f, 높이 z], 젖혀진 각 p, 땅에서 뗀 정도 m. t = 움켜쥔 뒤 초, H = { g: gripOf(), d0: 움켜쥔 순간 떨어져 있던 m }
const W = {};
export function heldAt(t, H, out = {}) {
  const g = H.g, s = (t - THROW.grip) / THROW.swing, p = swingAt(s, W), c = Math.cos(p.ps), q = Math.sin(p.ps), m = sm(s / 0.3), D = H.d0 + (g[0] + THROW.stand - H.d0) * sm(t / THROW.grip);
  const f = p.f + g[0] * c + g[1] * q, z = p.z + g[0] * q - g[1] * c; // 손 − (돌린 쥔 자리)
  out.f = D + (f - D) * m; out.z = Math.max(0, z * m); out.p = p.ps; out.m = m; return out;
}

const inTunnel = (track, s) => !!track.tunnel && s > track.tunnel[0] - 45 && s < track.tunnel[1] + 5; // (천장에 닿아서)
export const throwable = (o) => !(o.gone || o.out || o.robotOn || o.big || o.sky > 0 || o.riding || o.swap || o.held || o.thrown || o.th || o.bomb || o.rush || o.raid || o.volt || o.safeT > 0 || o.glitch || o.dmg.dead || o.down);
// 던질 상대: 코스 거리로 앞 ahead m 안 가장 가까운 탈것
export function throwTarget(c, cars, track, ok = null) {
  if (c.out || !track || !track.closest || inTunnel(track, c.trackS)) return null;
  const L = track.length; let best = null, bd = THROW.ahead[1];
  for (const o of cars) {
    if (o === c || !throwable(o) || Math.abs(o.z - c.z) > 6 || (ok && !ok(o))) continue;
    let d = o.trackS - c.trackS; d -= Math.round(d / L) * L;
    if (track.gap) { const b = gripOf(o.kind)[0] + THROW.stand, w = track.gap[1] - track.gap[0]; let a = o.trackS - b - track.gap[0]; a -= Math.round(a / L) * L; if (a > -1 && a < w + 1) continue; } // (끊긴 길 위에는 못 섬)
    if (d < THROW.ahead[0] || d > bd || Math.hypot(o.x - c.x, o.y - c.y) > THROW.ahead[1] + 10 || Math.abs((o.trackD || 0) - (c.trackD || 0)) > THROW.side || Math.cos(o.heading - c.heading) < 0.5) continue;
    bd = d; best = o;
  }
  return best;
}
// 못 쓰는 까닭 (없으면 '')
export const throwNo = (c, cars, track, o) => (throwTarget(c, cars, track, o && o.ok) ? '' : track && track.tunnel && inTunnel(track, c.trackS) ? 'tunnel' : 'none');

export function throwStart(c, cars, track, o) {
  const v = throwTarget(c, cars, track, o && o.ok); if (!v) return false;
  const q = along(track, c.trackS, {}), d = Math.hypot(v.x - c.x, v.y - c.y);
  c.th = { o: v, ph: 0, t: 0, T: clamp(d / THROW.leapV, ...THROW.leap), s: c.trackS, d: c.trackD || 0, dh: wrap(c.heading - q.h), z: c.z }; c.robotOn = c.ultR = true; c.throws = (c.throws || 0) + 1; return true;
}
// ---------- 변신 ----------
export function morphStart(c) { c.robotOn = c.ultR = true; c.thrT = 0; if (!c.remote) { c.ultF = MORPH.force; c.boost.g = Math.max(c.boost.g, REACH.cost); } c.morphs = (c.morphs || 0) + 1; } // (한 번은 던질 수 있게 로봇 팔 게이지가 적어도 절반)
// 켜져 있는 동안 물리 스텝마다 (모두 움직인 뒤). 던지는 중이면 다 던질 때까지 로봇으로 있음
export function morphStep(c, cars, track, dt, X) {
  c.robotOn = c.ultR = true; if (!c.remote) c.ultF = MORPH.force; if (c.thrT > 0) { c.thrT -= dt; if (ready(c)) { c.thrT = 0; morphThrow(c, cars, track, X); } } if (c.th) throwStep(c, cars, track, dt, X); const S = c.th, U = c.ult; if (S && !c.remote && U && U.t > 0) U.t = Math.max(U.t, S.ph === 0 ? S.T - S.t + RELEASE + MORPH.left : S.ph === 1 ? RELEASE - S.t + MORPH.left : 0.01);
}
// 다 일어서서 손이 비었나
const ready = (c) => !c.remote && !c.th && !!c.ult && c.ult.t > 0 && c.ult.t <= MORPH.dur - MORPH.up && !c.out && !carried(c);
// 지금 던질 수 있나 (노리는 차 표시 · AI)
export const canThrow = (c, cars, track, X) => ready(c) && c.boost.g >= REACH.cost - 1e-6 && !!throwTarget(c, cars, track, X && X.ok);
// (v0.247 사용자 "클래식은 변신 상탸일 때 로봇팔 쓰면 앞차 던지기 어때") 로봇인 동안 로봇 팔을 쓰면 앞차를 던짐: 로봇 팔 게이지 절반. js/classic/arm.js armAll이 c.thrT(누른 걸 기억하는 초)를 켬 → 다 일어섰거나 던지던 팔이 돌아오면 그때 던짐
export function morphThrow(c, cars, track, X) {
  const U = c.ult, no = throwNo(c, cars, track, X); if (no) { U.no = no; U.nos++; return false; }
  if (c.boost.g < REACH.cost - 1e-6 || !throwStart(c, cars, track, X)) return false; c.boost.g = Math.max(0, c.boost.g - REACH.cost); c.boost.n++; if (X && X.leap) X.leap(c, c.th.o); return true;
}
// 온라인: 남의 로봇이 뛰어드는 중 (자리는 받은 대로 — 몸짓만)
export function leapSeen(c, o) { c.th = { o, ph: 0, t: 0, T: THROW.leap[1], seen: true }; }
export function morphEnd(c) { c.th = null; c.ultR = false; c.thrT = 0; if (!c.remote) c.robotOn = false; }
export function morphAi(c, cars, track) { const L = track.length; for (const o of cars) { if (o === c || o.gone || o.out || o.dmg.dead) continue; let d = o.trackS - c.trackS; d -= Math.round(d / L) * L; if (d > MORPH.ai[0] && d < MORPH.ai[1]) return 1; } return 0; }
// 던지는 동안 물리 스텝마다: 뛰어들기 → 움켜쥐고 넘기기 → 놓고 달리기
function throwStep(c, cars, track, dt, X) {
  const S = c.th, o = S.o; S.t += dt; if (S.seen) { if (S.t > S.T + 0.6) c.th = null; return; } if (S.ph > 1) { if (S.t >= AFTER) c.th = null; return; }
  if (S.ph === 0) {
    const L = track.length, k = clamp(S.t / S.T, 0, 1), e = k * k * (3 - 2 * k), back = gripOf(o.kind)[0] + THROW.stand; S.s += c.u * dt; // (뛴 자리도 달리던 빠르기로 앞으로 흐름)
    if (!S.lost && (!throwable(o) || (X.ok && !X.ok(o)))) { S.lost = true; if (S.ds === undefined) { S.ds = 8; S.od = S.d; S.oz = null; } } // (그새 못 던지게 됨: 노리던 데에 그냥 내려앉고 다시 던질 수 있음 — 예전엔 공중에서 차로 돌아와 땅으로 뚝 떨어졌음)
    if (!S.lost) { S.ds = o.trackS - back - S.s; S.ds -= Math.round(S.ds / L) * L; S.oz = o.z; } else if (track.gap) { const x = S.s + S.ds, w = track.gap[1] - track.gap[0]; let a = x - track.gap[0]; a -= Math.round(a / L) * L; if (a > -4 && a < w + 5) { S.ds += (w + 6 - a) * Math.min(1, dt * 12); S.T = Math.max(S.T, S.t + 0.06); } } // (끊긴 길에는 안 내려앉게 건너편으로)
    const p = along(track, S.s + S.ds * e, {}); if (S.hop === undefined) S.hop = track.over && track.over.low(S.s, Math.max(4, S.ds) + 5, S.d, 4.3 + THROW.hop) ? 0.3 : THROW.hop; /* (v0.242 신호 문 밑에서는 낮게 뛰어듦) */ if (S.lost) S.oz = (S.oz ?? p.z) + (p.z - (S.oz ?? p.z)) * Math.min(1, dt * 14); const oh = S.lost ? 0 : wrap(o.heading - p.h), W0 = (track.wallHalf || 8) - 1.2; if (!S.lost) S.od = (o.trackD || 0) - back * Math.sin(oh); const dd = S.d + ((S.lost ? clamp(S.od, -W0, W0) : S.od) - S.d) * e;
    c.x = p.x - p.ty * dd; c.y = p.y + p.tx * dd; c.z = Math.max(floor(track, S.s + S.ds * e, p.z), S.z + ((S.oz ?? p.z) - S.z) * e) + S.hop * 4 * k * (1 - k); c.heading = p.h + S.dh * (1 - e) + oh * e; c.pitch = 0; where(c, track, p.i);
    if (k >= 1 && S.lost) { c.u = Math.max(c.u * 0.9, 12); c.z = along(track, c.trackS, {}).z; c.passT = 0.6; if (!c.remote) { c.th = null; c.boost.g = Math.min(1, c.boost.g + REACH.cost); } else S.ph = 2; return; } // (못 쥐었으면 게이지를 돌려줌)
    if (k >= 1) { c.u = Math.max(c.u * 0.9, o.u, 12); c.z = o.z; if (!c.remote) { grab(c, o); if (X.grab) X.grab(c, o); } else S.ph = 2; }
    return;
  }
  c.passT = 0.2; if (S.t >= RELEASE) { S.ph = 2; S.t = 0; }
}
// 완주·탈락한 뒤: 뛰어들거나 던지던 건 마저
export const morphStop = (c) => !!(c.th && c.th.ph < 2);
// 뛰어드는 동안의 한 걸음 (js/car.js _step 맨 앞): 자리는 throwStep이 옮김
export function leapStep(c) { c.passT = 0.2; c.v = c.r = 0; c.delta = 0; c.accLong = c.accLat = 0; c.hit = 0; c.railHit = null; c.skid = c.brkSkid = 0; c.hb = false; c.surface = 0; c.dmg.god = true; }
// 땅에서 떠 있어도 바로 밑의 길로 셈 (높이까지 넣으면 비탈에서 앞뒤로 밀림)
export function where(c, track, hint) { const q = track.closest(c.x, c.y, hint, hint >= 0 ? track.z[hint] : c.z, c._qs || (c._qs = {})); c.hint = q.i; c.trackD = q.d; c.trackS = q.s; c.vAlong = c.u; return q; }
const floor = (track, s, z) => (track.gap && track.inGap(s) ? -1e9 : z); // (끊긴 길 위에는 바닥이 없음)
// 코스 s 자리의 도로 가운데
export function along(track, s, out) {
  const L = track.length, f = (((s % L) + L) % L) / track.seg, i = Math.floor(f) % track.count, j = (i + 1) % track.count, k = f - Math.floor(f);
  out.i = i; out.x = track.x[i] + (track.x[j] - track.x[i]) * k; out.y = track.y[i] + (track.y[j] - track.y[i]) * k; out.z = track.z[i] + (track.z[j] - track.z[i]) * k;
  const tx = track.tx[i] + (track.tx[j] - track.tx[i]) * k, ty = track.ty[i] + (track.ty[j] - track.ty[i]) * k, l = Math.hypot(tx, ty) || 1; out.tx = tx / l; out.ty = ty / l; out.h = Math.atan2(ty, tx); return out;
}

export const wear = (o, amt, f, l, u) => o.dmg.roll((amt * o.dmg.tough) / clamp(o.dmg.tough, 0.7, 1.3), f, l, u); // (약한 RC카도 한 방에 부서지지는 않게)
// 움켜쥠 (온라인은 던지는 쪽 기기가 알리고, 그때부터 모든 기기가 같은 셈으로)
export function grab(c, o) {
  c.th = { o, ph: 1, t: 0, T: 0 }; c.robotOn = c.ultR = true; const g = gripOf(o.kind);
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading), dx = o.x - c.x, dy = o.y - c.y; o.held = { by: c, t: 0, g, d0: clamp(dx * ch + dy * sh, g[0] + 0.3, g[0] + 8), l0: clamp(-dx * sh + dy * ch, -6, 6), h0: wrap(o.heading - c.heading) }; o.thrown = null; o.grabs = (o.grabs || 0) + 1; // (l0·h0: 옆으로 비껴 있고 다른 쪽을 보고 있던 만큼 — 움켜쥐는 동안 손 쪽으로 끌려옴. 예전엔 한 번에 1.7m 옮겨졌음 · v0.248 이 줄 끝이 주석에 먹혀서 v0.235부터 움켜쥐고 휘두르는 소리가 안 났던 것 고침)
  o.dmg.god = false; if (!o.remote) { wear(o, THROW.crush * 0.7, -2.1, 0.6, 0); wear(o, THROW.crush * 0.3, -2.1, -0.6, 0); }
  o.dmg.god = true; o.passT = 0.3; if (o.boost) o.boost.on = o.boost.was = false; o.climb = null; o.hopReq = false; o.sl = null; o.flung = null; o.downT = 0;
}
// 들려 있거나 날아가는 차의 한 걸음 (js/car.js _step 맨 앞 — 조종이 안 먹음). 막 내려앉았으면 true
export function carriedStep(o, dt, track) {
  o.passT = 0.3; o.dmg.god = true; o.hit = 0; o.railHit = null; o.touched = true; o.accLong = o.accLat = 0; o.delta = 0; o.draft = 0; o.inGas = o.inBrk = 0; o.hb = false; o.skid = o.brkSkid = 0; o.kerb = 0; o.slam = 0; o.surface = 0; o.v = o.r = 0; o.roll = 0;
  const H = o.held; if (H) { H.t += dt; if (H.by.gone || H.by.dmg.dead) { o.held = null; return drop(o, track, null); } carriedPlace(o, track); if (H.t >= RELEASE) toss(o, track); return false; }
  const T = o.thrown; T.t += dt; const t = Math.min(T.t, T.T), pc = T.p + T.w * t, rl = (T.rw || 0) * t, cr = Math.cos(rl), c = Math.cos(pc), n = Math.sin(pc), s = T.s + T.v * t - (T.cf * c - T.cu * n * cr), q = along(track, s, P), d = T.d + (T.d1 - T.d) * (t / T.T) - T.cu * Math.sin(rl), h = T.z0 + (T.z1 - T.z0) * (t / T.T) + T.h + (T.up ?? THROW.up) * t - 0.5 * (T.g ?? THROW.g) * t * t - (T.cf * n + T.cu * c * cr); // (up·g·rw: 폭발에 튕겨 오름 — js/ult/bike.js)
  if (track.over && !o.remote && o.goOut && bonk(o, T, t, track)) return true;
  o.x = q.x - q.ty * d; o.y = q.y + q.tx * d; o.z = Math.max(h, floor(track, s, q.z)); o.heading = q.h + T.dh * (1 - t / T.T); o.pitch = wrap(pc); o.roll = wrap(rl); o.u = T.v; where(o, track, q.i);
  if (T.t < T.T) return false; o.thrown = null; return drop(o, track, T);
}
const P = {}, Q = {}, HIT = { nx: 0, ny: 0, nz: 0, pen: 0 };
// (v0.242) 던져지거나 폭발에 튕겨 나는 중에 신호등·천장에 부딪힘: 그 자리·빠르기 그대로 3D 강체로 넘겨 거기서 튕겨 떨어짐 (js/tumble.js _over)
function bonk(o, T, t, track) {
  const O = track.over, L = track.length, up = T.up ?? THROW.up, g = T.g ?? THROW.g, sc = T.s + T.v * t, q = along(track, sc, Q), k = t / T.T, d = T.d + (T.d1 - T.d) * k, x = q.x - q.ty * d, y = q.y + q.tx * d, z = T.z0 + (T.z1 - T.z0) * k + T.h + up * t - 0.5 * g * t * t; // (무게중심)
  q.s = ((sc % L) + L) % L; q.d = d; q.gz = 0; q.nx = -q.ty; q.ny = q.tx; q.px = x; q.py = y; const N = O.near(q, x, y, 2); if (!N) return false;
  const vl = (T.d1 - T.d) / T.T, vx = q.tx * T.v + q.nx * vl, vy = q.ty * T.v + q.ny * vl, vz = up - g * t + (T.z1 - T.z0) / T.T; let hit = false; for (const b of N) if (!b.soft && O.touch(b, q, x, y, z, o.kind === 'rc' ? 0.3 : 0.8, HIT) && vx * HIT.nx + vy * HIT.ny + vz * HIT.nz < 0) hit = true; if (!hit) return false;
  o.thrown = null; o.dmg.god = false; o.passT = 0.3; o.u = T.v; o.v = vl; o.goOut(o.trackS, track, false); o.out.hop = true; o.out.upright = false; const tb = o.tumble, c = Math.cos(o.heading), n = Math.sin(o.heading); tb.v = [vx, vy, vz]; tb.w = [n * T.w + c * (T.rw || 0), -c * T.w + n * (T.rw || 0), 0]; return true;
}
// 손에 들린 자리로 (모두 움직인 뒤 한 번 더 부름 — 로봇의 새 자리에 맞게)
export function carriedPlace(o, track) {
  const H = o.held, c = H.by, h = heldAt(H.t, H, P), ch = Math.cos(c.heading), sh = Math.sin(c.heading), sl = (c.pitch || 0) * (1 - h.m), q = 1 - sm(H.t / THROW.grip), l = (H.l0 || 0) * q;
  o.x = c.x + h.f * ch - l * sh; o.y = c.y + h.f * sh + l * ch; o.z = c.z + h.z + Math.sin(sl) * h.f; o.heading = c.heading + (H.h0 || 0) * q; o.pitch = h.p + sl; o.u = c.u; where(o, track, c.hint);
}
// 놓음: 무게중심이 포물선을 그리며 뒤로 날아감 (땅 기준으론 앞으로 천천히 — 로봇과 뒤차들이 앞질러 감)
function toss(o, track) {
  const H = o.held, c = H.by, L = track.length, cu = H.g[3], cf = H.g[4], p0 = o.pitch, z0 = along(track, o.trackS, Q).z, h = o.z - z0 + cf * Math.sin(p0) + cu * Math.cos(p0); let T = (THROW.up + Math.sqrt(THROW.up ** 2 + 2 * THROW.g * Math.max(0.1, h - cu))) / THROW.g, v = Math.max(THROW.keep, c.u - THROW.back);
  const s0 = o.trackS + cf * Math.cos(p0) - cu * Math.sin(p0); let up = THROW.up;
  if (track.gap) { const w = track.gap[1] - track.gap[0]; let a = track.gap[0] - o.trackS; a -= Math.round(a / L) * L; const e = v * T; if (a > -w - 5 && e > a - 44 && e < a + w + 12) { if (a > 30) v = Math.max(1, (a - 46) / T); else { const J = longToss(track, s0, a + w + 14, h - cu, THROW.g, T); T = J.T; up = J.up; v = (a + w + 14) / T; } } } // (점프대·끊긴 길에는 안 내려앉게: 점프대 앞이나 건너편으로)
  const W2 = track.roadHalf ? track.roadHalf - 2 : 4;
  o.held = null; o.thrown = { t: 0, T, s: s0, v, h, z0, z1: along(track, s0 + v * T - cf, Q).z, d: o.trackD, d1: clamp(o.trackD, -W2, W2), p: p0, w: (THROW.turns * TAU - p0) / T, dh: wrap(o.heading - along(track, o.trackS, Q).h), side: (o.tosses || 0) % 2 ? 1 : -1, cu, cf, by: c.meta ? c.meta.id : null, up }; o.tosses = (o.tosses || 0) + 1;
}
// 끊긴 길을 넘어 던질 때: 너무 빠르지 않고(초속 52m) 건너편 끝에 안 걸리게 더 높이, 오래 떠 있음 → { T 떠 있는 초, up 위로 m/s } (dist: 날아갈 거리, h0: 땅에서 뜬 높이)
export function longToss(track, s0, dist, h0, g, T) {
  const L = track.length, w = track.gap[1] - track.gap[0], z0 = along(track, s0, Q).z, z1 = along(track, s0 + dist, Q).z; let t = Math.max(T, dist / 52);
  for (; t < 3; t += 0.06) {
    const up = g * t / 2 - h0 / t; let ok = true;
    for (let x = 1; x < dist - 1 && ok; x += 1.5) { const s = s0 + x; let r = s - track.gap[0]; r -= Math.round(r / L) * L; if (r < -3 || (r >= 0 && r <= w)) continue; const k = x / dist, q = k * t; if (z0 + (z1 - z0) * k + h0 + up * q - 0.5 * g * q * q < along(track, s, Q).z - 0.03) ok = false; } // (점프대 끝과 건너편 길보다 위로)
    if (ok) break;
  }
  return { T: t, up: g * t / 2 - h0 / t };
}
// 내려앉음: 바퀴로 쿵, 휘청거리며 다시 달림
function drop(o, track, T) {
  const q = where(o, track, o.hint), th = Math.atan2(q.ty, q.tx); o.z = q.z; o.pitch = 0; o.roll = 0; o.passT = 0.5; o.dmg.god = false; o.heading = th + wrap(o.heading - th) * 0.4; o.drops = (o.drops || 0) + (T ? 1 : 0);
  if (o.remote) return true; // (남의 차: 그 뒤는 받은 자리로)
  if (T) { o.u = Math.max(4, T.v * (T.land ?? THROW.land)); o.v = 1.5 * T.side; o.r = 0.45 * T.side; o.wobT = THROW.wob; o.wobS = T.side; o.thBy = T.by; const hp = T.hp ?? THROW.hp; wear(o, hp * 0.6, -1.9, 0.5 * T.side, -0.2); wear(o, hp * 0.4, 1.9, -0.4 * T.side, -0.2); o.hit = 11; o.kickL = (o.kickL || 0) - 4; o.kickT = (o.kickT || 0) + 2.5 * T.side; }
  return true;
}
export const carried = (c) => !!(c.held || c.thrown);
// 필살기가 몸을 대신 옮기는 중인가: 들려 던져짐 · 뛰어들어 던지는 로봇 · 나는 전투기 · 폭주 · 떠 있는 레이서 (그동안은 복귀·점프 연출을 안 함)
export const ultBusy = (c) => !!(c.held || c.thrown || (c.th && c.th.ph < 2) || (c.raid && c.raid.ph === 1) || (c.volt && c.volt.ph >= 1) || c.vcoast || (c.bomb && c.bomb.ph === 1) || (c.arm && c.arm.ph === 1)); // (arm: v0.245 '로봇 팔'의 줄에 끌려가는 중)
// 벽에 붙어 있던 채로 날아오르면 (갈 수 있는 끝 lim보다 바깥이면) 한 번에 튀지 않고 조금씩 안쪽으로 → 지금 끝
export function easeIn(S, lim, dt) { S.sk = Math.max(0, (S.sk ?? Math.max(0, Math.abs(S.d) - lim)) - 6 * dt); return lim + S.sk; }
// 온라인 남의 필살기 시계: 이 기기에서 센 때 S.t를 받은 때 t에 맞춤 (조금 앞선 건 기다리고, 뒤처지면 바로)
export function syncClock(S, t) { if (t - S.t > 0.25) S.t = t; else if (S.t - t > 0.12) S.t = t + 0.12; }
export function throwClear(c) { c.th = c.held = c.thrown = null; if (c.ultR && !c.remote) c.robotOn = false; c.ultR = false; c.thrT = 0; c.thBy = null; }
// 그림: 로봇이 어디까지 했나 — 0 없음 · 0~1 뛰어듦 · 1~2 움켜쥠 · 2~3 넘김 · 3~4 놓고 난 뒤
export const AFTER = 0.75; // 놓고 나서 팔이 돌아오는 초
export function throwPhase(c) {
  const S = c.th; if (!S) return 0;
  if (S.ph === 0) return clamp(S.t / S.T, 0.001, 0.999);
  if (S.ph === 1) return S.t < THROW.grip ? 1 + S.t / THROW.grip : Math.min(3, 2 + (S.t - THROW.grip) / THROW.swing);
  return S.t < AFTER ? 3 + S.t / AFTER : 0;
}
// AI 로봇: 다 일어선 뒤 던질 차가 가까우면 던짐 (0.1초에 한 번 — js/ult/ult.js think)
export function morphThink(c, cars, track, X) { if (!canThrow(c, cars, track, X)) return; const o = throwTarget(c, cars, track, X && X.ok); if (o && Math.hypot(o.x - c.x, o.y - c.y) < THROW.ai && c.ult.t < MORPH.dur - MORPH.up - 0.8) morphThrow(c, cars, track, X); }
