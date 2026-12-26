// 필살기 미리 보기 (v0.243 사용자 "탈것 목록에서 궁극기 설명 밑에 뜨고 미리 보기 가능하게좀 해주고"):
//   탈것 고르기에서 누르면, 지금 맵의 곧은 길을 진짜 물리로 달리다가 필살기를 한 번 쓰는 짧은 장면. 상대 셋이 같이 달림.
//   여기에는 자리 잡기 · 길 따라 몰기 · 카메라만 있고, 필살기는 게임과 똑같은 코드(js/ult/ult.js)가 돎. 화면과 소리는 js/main.js (ushTick)
// 순수 JS (시험 tests/show.test.mjs). 값은 임시값
import { collideCars, draftAll } from '../car.js';
import { towHit } from '../sled/tow.js';
import { armAll } from '../classic/arm.js';
import { ultAll, ultReset, ultOn, ultEnd } from './ult.js';
import { along } from './classic.js';
import { VOLT, voltFar } from './volt.js';

// lane 내 옆자리 m (왼쪽 +) · v 내 빠르기 m/s · lead 달리다 켜기까지 초 · tail 끝나고 더 보여 주는 초 · foes 상대 [앞으로 m, 옆자리 m, 빠르기 m/s] · len 이만큼 곧아야 함 m · slide 얼음에서 허둥댐 · again 켠 뒤 이때 한 번 더 누름 초 · toss 켠 뒤 이때 앞차를 던짐 초 · stomp 로봇이 밟을 상대 · end 켠 뒤 이때 일찍 끝냄 초 (변신 10초를 다 보여 주면 길어서) · meet 둘째·셋째 상대는 켠 뒤 at초에 내 앞 gap m에 있게 빠르기를 맞춤 (맵마다 폭주하는 빠르기가 달라서)
// shots 카메라: at 켠 뒤 이 초부터 · on 누구를 따라가나 (0 나, 1~3 상대) · p·q 처음과 끝의 카메라 자리 [앞으로 m, 옆자리 m, 높이 m] · look 보는 곳 (eye: 1이면 그 차에서 [앞으로, 옆으로, 위로] — 떠오르면 따라 봄) · f 시야 [처음, 끝] · T 처음에서 끝까지 걸리는 초
//   game: 게임 안의 카메라 그대로 · hold: 그 자리에 세워 둠 · 첫 장면은 켜기 전까지만 (켠 뒤로는 진짜 컷신과 게임 카메라 — js/ult/cut.js)
export const SCENE = {
  sport: { lane: 1.6, v: 40, lead: 0.9, tail: 0.4, len: 520, foes: [[-15, 1.6, 47], [-29, 1.2, 48], [-44, 2.0, 49]], shots: [
    { at: -9, on: 0, p: [8.6, -2.4, 0.95], q: [6.4, -2.0, 0.75], look: [0, 1.5, 0.55], f: [44, 40], T: 2.3 },
    { at: 1.2, on: 1, p: [-9, 3.6, 2.6], q: [-6.5, 3.0, 2.0], look: [14, 1.4, 0.5], f: [52, 48], T: 2.4 },
    { at: 3.4, on: 0, p: [9, -3.4, 4.6], q: [15, -4.4, 8.4], look: [-16, 1.4, 0], f: [50, 46], T: 3.2 }] },
  horse: { lane: 0.2, v: 31, lead: 0.9, tail: 0.2, len: 460, foes: [[26, -3.4, 29], [37, 3.6, 28], [50, -3.0, 28]], shots: [
    { at: -9, on: 0, p: [10.5, -2.4, 1.2], q: [8.5, -2.0, 1.4], look: [-3, 0.4, 1.6], f: [44, 50], T: 2.6 },
    { at: 1.7, on: 0, p: [-8.5, 0.8, 4.2], q: [-9.5, 0.4, 5.4], look: [16, 0, 0.6], f: [56, 58], T: 3 },
    { at: 4.1, on: 0, p: [3.4, -5.8, 1.5], q: [1.0, -6.2, 1.7], look: [0.4, 0.4, 1.5], f: [58, 62], T: 2.6 }] },
  sled: { lane: 0, v: 33, lead: 0.9, tail: 0.2, len: 460, foes: [[13, 3.2, 33], [24, -3.0, 32], [-15, 1.8, 35]], slide: true, shots: [
    { at: -9, on: 0, p: [15, 4.8, 5.4], q: [13, 5.4, 6.6], look: [1.5, 0, 0.6], f: [48, 52], T: 2.8 },
    { at: 1.9, on: 0, p: [-9.5, -3.6, 3.2], q: [-8.5, -2.6, 2.6], look: [14, 0.4, 0.5], f: [54, 56], T: 2.5 },
    { at: 4.2, on: 0, p: [4.6, -6.6, 1.5], q: [1.6, -7.0, 1.8], look: [-1.6, 0, 1.0], f: [58, 62], T: 2.4 }] },
  classic: { lane: 1.4, v: 37, lead: 0.8, tail: 1.2, len: 520, foes: [[23, 1.2, 33], [54, -2.2, 35], [92, 2.2, 36]], stomp: 1, toss: 2.75, end: 5.5, shots: [
    { at: -9, on: 0, p: [10.5, -3.4, 0.9], q: [8.4, -2.9, 1.2], look: [0, 0.4, 1.7], f: [40, 48], T: 2.2 },
    { at: 1.7, on: 1, p: [6.4, -4.4, 0.8], q: [4.6, -4.8, 1.0], look: [-2.2, 0.2, 1.5], f: [58, 62], T: 1.0 },
    { at: 2.6, on: 0, game: 1 }] }, // (던지는 순간은 컷신이 보여 줌)
  bike: { lane: 1.2, v: 40, lead: 0.8, tail: 0.2, len: 520, foes: [[58, 0.6, 33], [66, -2.4, 33], [71, 2.8, 32]], shots: [{ at: -9, on: 0, game: 1 }] },
  runner: { lane: 0.6, v: 38, lead: 0.8, tail: 0.4, len: 420, foes: [[24, -2.0, 38], [40, 2.6, 38], [58, -0.4, 38]], shots: [
    { at: -9, on: 0, game: 1 },
    { at: 1.55, on: 0, p: [6.8, -3.4, 0.9], q: [5.4, -2.6, 1.0], look: [-0.6, 0.6, 1.0], f: [46, 52], T: 1.4 },
    { at: 2.9, on: 0, game: 1 }] },
  bit: { lane: 0.4, v: 40, lead: 0.7, tail: 0.3, len: 560, foes: [[44, -2.6, 36], [66, 2.4, 36], [92, -0.4, 37]], shots: [{ at: -9, on: 0, game: 1 }] },
  rc: { lane: 0.6, v: 34, lead: 0.8, tail: 0.5, len: 620, foes: [[64, -2.2, 38], [0, 2.7, 40], [0, -2.6, 40]], again: 3.4, meet: { at: 3.62, gap: 4, v: [28, 56] }, shots: [
    { at: -9, on: 0, p: [2.9, -1.5, 0.62], q: [1.9, -1.15, 0.52], look: [0, 0.6, 0.24], f: [40, 36], T: 1.8 }] },
};
// (v0.249 사용자 "클래식 로봇팔 미리보기 이상헌 거 고치고") 발동 능력을 여기서 보여 주는 탈것: 로봇 팔은 앞차가 있어야 하는 능력인데, 서 있는 무대에서는 손이 제 앞 바닥을 짚고 쇠줄이 보닛을 뚫고 지나갔음
//   skill: 켤 때 발동 능력을 씀 · slow: [켠 뒤 초(게임), 시간의 빠르기] — 손이 날아가 움켜쥐는 순간을 볼 수 있게 느리게
export const SKILL_SCENE = {
  classic: { lane: 1.5, v: 37, lead: 1.0, tail: 0, len: 420, foes: [[30, 0.9, 34], [-17, -2.6, 38], [-34, 2.2, 38]], skill: 1, slow: [[0, 0.4], [0.16, 0.3], [0.3, 0.2], [0.46, 0.34], [0.6, 0.85], [1.0, 0.8], [1.2, 0.42], [1.5, 0.5], [1.75, 1]], shots: [
    { at: -9, on: 0, p: [8.8, -3.0, 1.0], q: [6.8, -2.3, 1.5], look: [0, 0.3, 1.3], f: [42, 50], T: 1.1 },
    { at: 0.17, on: 1, p: [-7.6, -3.0, 1.7], q: [-6.4, -3.3, 1.35], look: [0.4, 0.5, 0.75], f: [46, 40], T: 0.3 }, // 손이 뒤에서 날아와 꽁무니를 움켜쥠
    { at: 0.5, on: 0, game: 1 }, // 줄에 끌려 다가감 (게임에서 보는 그대로)
    { at: 1.08, on: 1, p: [9.5, 6.4, 1.15], q: [13.5, 6.6, 1.3], look: [-1.5, 1.6, 0.75], f: [50, 54], T: 1.0 }] }, // 옆으로 앞질러 나감
};
const PI2 = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => a - Math.round(a / PI2) * PI2, sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const GAME_CAM = { game: 1 };
const MAX = 14; // 아무리 길어도 이만큼에서 끝 (초)

// 맵에서 보여 줄 자리: 앞으로 len m가 가장 곧고 평평한 곳 (터널 · 끊긴 길 · 신호 문은 피함)
export function showSpot(track, len = 500) {
  const L = track.length, N = track.count, seg = track.seg, step = Math.max(1, Math.round(8 / seg)), M = Math.min(Math.floor(N / step), Math.ceil((len + 60) / (step * seg))), K = Math.floor(N / step), bad = new Float64Array(K);
  const near = (s, [a, b], m) => { const w = b - a + m * 2, q = (((s - a + m) % L) + L) % L; return q < w; };
  for (let k = 0; k < K; k++) {
    const i = k * step, j = ((k + 1) * step) % N, s = track.s[i], turn = Math.abs(wrap(Math.atan2(track.ty[j], track.tx[j]) - Math.atan2(track.ty[i], track.tx[i]))), rise = Math.abs(track.z[j] - track.z[i]) / (step * seg);
    bad[k] = turn * 6 + (turn / (step * seg) > 0.006 ? 1.5 : 0) + rise * 1.2 + (track.tunnel && near(s, track.tunnel, 30) ? 12 : 0) + (track.gap && near(s, track.gap, 130) ? 12 : 0) + (s < 25 || s > L - 25 ? 1.2 : 0);
  }
  let sum = 0, best = 0, bv = Infinity; for (let k = 0; k < M; k++) sum += bad[k % K];
  for (let k = 0; k < K; k++) { if (sum < bv - 1e-9) { bv = sum; best = k; } sum += bad[(k + M) % K] - bad[k]; }
  return track.s[best * step];
}

const A = {}, B = {}, C = {};
export class UltShow {
  // me 내 차 · foes 상대 셋 (js/car.js Car). 만들자마자 자리를 잡음. what: 'ult' 필살기 · 'skill' 발동 능력
  constructor(track, me, foes, kind = me.kind, what = 'ult') {
    const S = (this.S = (what === 'skill' && SKILL_SCENE[kind]) || SCENE[kind] || SCENE.sport); Object.assign(this, { track, me, foes, kind, cars: [me, ...foes], t: 0, a: -S.lead, now: 0, fired: false, ended: -1, cut: -1 });
    this.s0 = showSpot(track, S.len) + 40 + Math.max(0, ...S.foes.map((f) => -f[0]));
    this.X = { on: true, now: 0, t: 0, ev: [], rank: null, prog: null, ok: S.stomp ? (o) => o !== foes[S.stomp - 1] : null, ai: null, fill: () => 0, grab: null, eject: null };
    this.lane = this.cars.map((c, k) => (k ? S.foes[k - 1][1] : S.lane)); this.vel = this.cars.map((c, k) => (k ? S.foes[k - 1][2] : S.v)); this.inp = this.cars.map(() => ({ steer: 0, gas: 0.5, brake: 0, boost: false }));
    const ds = S.foes.map((f) => f[0]); if (S.meet) { const x = S.v * S.lead + 37 * VOLT.charge, far = x + voltFar(track, (this.s0 + x) % track.length, 39, S.meet.at - VOLT.charge); for (const k of [1, 2]) ds[k] = far + S.meet.gap + (k - 1) * 7 - S.foes[k][2] * (S.lead + S.meet.at); } // (폭주가 끝나는 자리에 와 있게)
    this.cars.forEach((c, k) => this._put(c, this.s0 + (k ? ds[k - 1] : 0), this.lane[k], this.vel[k])); track.frost = null;
  }
  _put(c, s, d, v) {
    const p = along(this.track, s, A); c.reset(p.x - p.ty * d, p.y + p.tx * d, p.h, p.z); c.hint = p.i; c.trackS = ((s % this.track.length) + this.track.length) % this.track.length; c.trackD = d; c.dmg.reset(); c.boostReset(0); ultReset(c, 0);
    c.autoReturn = true; c.abs = true; c.remote = c.p2 = false; c.gone = false; c.net = null; c.safeT = c.deadT = 0; c.stats = null; c.passT = 0; c.u = v; c.gear = clamp(Math.round(v / 11), 1, 6); c.step(0, this.inp[0], this.track); c.u = v;
  }
  // 앞을 막은 상대가 있으면 비켜 갈 옆자리
  _dodge() {
    const c = this.me, L = this.track.length, W = (this.track.wallHalf || 8) - 1.7, hit = (d) => { let m = 0; for (const e of this.foes) { if (e.z - c.z > 1.6) continue; let q = e.trackS - c.trackS; q -= Math.round(q / L) * L; const near = 10 + Math.max(0, c.u - e.u) * 1.5; if (q > -3 && q < near) m += Math.max(0, 2.5 - Math.abs(e.trackD - d)) * (1.2 - q / near); } return m; };
    const prey = this._prey(); if (prey) return prey.trackD; let best = this.S.lane, bv = hit(best); if (bv > 0) for (let d = -W; d <= W; d += 0.6) { const v = hit(d) + 0.05 * Math.abs(d - c.trackD) + 0.02 * Math.abs(d - this.S.lane); if (v < bv - 1e-6) { bv = v; best = d; } } return best;
  }
  // 로봇이 지금 밟으러 갈 상대 (밟고 나면 없음)
  _prey() { const c = this.me, o = this.S.stomp ? this.cars[this.S.stomp] : null; return o && c.robotOn && !c.th && !this.crushed && !o.dmg.dead ? o : null; }
  // 길을 따라 몰기 (사람·AI 대신)
  _drive(k, dt) {
    const c = this.cars[k], T = this.track, I = this.inp[k], p = along(T, c.trackS + 9 + c.u * 0.32, B), d = this.lane[k], want = this.vel[k], me = k === 0;
    if (me && (c.volt || (c.bomb && c.bomb.ph === 1))) { I.steer = clamp(-0.7 * (d - c.trackD), -1, 1); I.gas = 1; I.brake = 0; I.boost = false; return I; } // (폭주하거나 나는 동안 핸들은 옆자리만)
    I.steer = clamp(-2.6 * wrap(Math.atan2(p.y + p.tx * d - c.y, p.x - p.ty * d - c.x) - c.heading), -1, 1); const on = me && ultOn(c), g = on ? 1 : clamp(0.5 + (want - c.u) * 0.3, 0, 1); I.gas += clamp(g - I.gas, -4 * dt, 4 * dt); I.brake = !on && c.u > want + 5 ? 0.35 : 0; I.boost = false; // (가속 단추를 부드럽게: 딱딱 끊으면 배기 불꽃이 계속 터짐)
    if (this.S.slide && !me && c.iceU > 0.5) { const w = c.trackS * 0.05 + k * 2.1; I.steer = clamp(I.steer * 0.5 + 1.1 * Math.sin(w + this.t * 2.2), -1, 1); I.brake = Math.sin(this.t * 1.7 + k) > 0.35 ? 0.7 : 0; if (I.brake) I.gas = 0; } // (얼음에서 허둥대는 상대)
    return I;
  }
  step(dt) {
    const L = this.cars, me = this.me, T = this.track, X = this.X; this.t += dt; if ((this.dg = (this.dg || 0) - dt) <= 0) { this.dg = 0.1; this.to = this._dodge(); } this.lane[0] += clamp((this.to ?? this.lane[0]) - this.lane[0], -7 * dt, 7 * dt);
    me.autoReturn = !!me.raid; const M = this.S.meet; if (M && me.volt && this.a > 1 && this.a < M.at - 0.15) for (const k of [2, 3]) { const c = L[k]; if (!c || c.thrown || c.out || c.flung) continue; let q = c.trackS - me.trackS; q -= Math.round(q / T.length) * T.length; const to = clamp(me.u - (q - M.gap - (k - 2) * 7) / (M.at - this.a), ...M.v); this.vel[k] = to; c.u += clamp(to - c.u, -20 * dt, 20 * dt); }
    const F = this.S.stomp && L[this.S.stomp]; if (F && F.dmg.flatT > 0) this.crushed = true; if (this.crushed && F.u > 20) F.u -= 45 * dt; // (밟힌 차는 뒤로 처지고, 던질 차는 그 앞의 차)
    me.passT = this._prey() ? 0 : 0.2; // (장면을 망치지 않게 나는 상대와 안 부딪힘 — 필살기가 닿는 것과는 다른 셈)
    if (!this.fired && this.t >= this.S.lead) { if (this.S.skill) { me.boost.g = 1; me.armReq = true; } else { me.ult.g = 1; me.ult.req = true; } this.fired = true; }
    if (this.S.again && !this.re && this.a >= this.S.again) this.re = me.ult.req = true; if (this.S.toss && !this.re && this.a >= this.S.toss) { this.re = true; me.thrT = 1; }
    if (this.S.end && this.a >= this.S.end && ultOn(me) && !(me.th && me.th.ph < 2)) ultEnd(me);
    for (let k = 0; k < L.length; k++) L[k].step(dt, this._drive(k, dt), T);
    draftAll(L); for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) collideCars(L[a], L[b]);
    for (const c of L) if (c.tow) for (const o of L) if (o !== c) towHit(c, o);
    X.now = X.t = this.now += dt; if (this.S.skill) armAll(L, T, dt, null, null, this.now); ultAll(L, T, dt, X); X.ev.length = 0;
    const on = this.S.skill ? !!me.arm || me.slingT > 0 : ultOn(me); if (on && this.on0 === undefined) this.on0 = this.t; this.a = this.on0 === undefined ? this.t - this.S.lead : this.t - this.on0; if (this.on0 !== undefined && !on && this.ended < 0) this.ended = this.t;
  }
  // 시간이 흐르는 빠르기 (필살기는 컷신이 따로 정함)
  get rate() { const W = this.S.slow; if (!W || this.on0 === undefined) return 1; const a = this.a; let i = 0; while (i + 1 < W.length && a >= W[i + 1][0]) i++; const p = W[i], q = W[i + 1]; return q ? p[1] + (q[1] - p[1]) * sm((a - p[0]) / (q[0] - p[0])) : p[1]; }
  // 다 보여 줬나 (0보다 작으면 아직 이만큼 남음)
  get over() { return this.t > MAX || (this.ended >= 0 && this.t > this.ended + this.S.tail); }

  // 지금 카메라: null이면 게임 안의 카메라 그대로. views: 그려진 자리 [내 것, 상대…] (물리와 화면 사이의 떨림이 안 보이게)
  cam(views) {
    const H = this.S.shots; let n = 0; while (n + 1 < H.length && this.a >= H[n + 1].at) n++; const h = n === 0 && this.a > 0.08 && !this.S.skill ? GAME_CAM : H[n]; if (h !== this.h) { this.h = h; this.h0 = Math.max(this.a, h.at); this.w = null; this.cut++; } // (켠 뒤에는 진짜 컷신과 게임 카메라 — js/ult/cut.js)
    if (h.game) return null; const c = this.cars[h.on], v = views && views[h.on], T = this.track, k = sm((this.a - Math.max(h.at, -this.S.lead)) / h.T); let s = c.trackS;
    if (v) { const p = along(T, s, C); s += (v.x - c.x) * p.tx + (v.y - c.y) * p.ty; }
    if (h.hold) { if (this.w === null) this.w = s; s = this.w; } // (세워 둔 카메라)
    const at = (q, o) => { const p = along(T, s + q[0], A), lim = (T.wallHalf || 8) - 0.5, d = clamp(q[1], -lim, lim); o[0] = p.x - p.ty * d; o[1] = p.z + q[2]; o[2] = -(p.y + p.tx * d); return o; };
    const p = [0, 1, 2].map((i) => h.p[i] + (h.q[i] - h.p[i]) * k), o = h.eye ? v || c : null, look = o ? [o.x, o.z + h.look[2], -o.y] : at(h.look, [0, 0, 0]), pos = at(p, [0, 0, 0]), dx = look[0] - pos[0], dy = look[1] - pos[1], dz = look[2] - pos[2], l = Math.hypot(dx, dz) || 1, D = Math.hypot(l, dy);
    return { pos, look, fov: h.f[0] + (h.f[1] - h.f[0]) * k, key: this.key ? { pos: [pos[0] + (dz / l) * 0.28 * D, pos[1] + 0.32 * D, pos[2] - (dx / l) * 0.28 * D], to: look, i: this.key * (D / 7.5) ** 2 } : null }; // (key: 카메라 왼쪽 위에서 비추는 등)
  }
}
