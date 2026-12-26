// 필살기 컷신 (v0.248 사용자 "궁쓸 때 애니매이션이랑 카메라 구도 최대한 멋지게 만들자 더 나아보이게" → 고른 것: 짧은 컷신 · 느려지게 · 결정적인 순간에도 짧게)
//   켜는 순간 카메라가 앞이나 옆으로 가서 T초(진짜 시간) 동안 보여 주고, back초에 걸쳐 차 둘레를 돌아 끊김 없이 평소 자리로 돌아옴. 그동안 시간은 time대로 느려지고, 차는 알아서 길을 따라감
//   사용자 "슬로우 모셤같은 거 할 때 온라인이면 그냥 주변 다 느려지게 하자 걍": 온라인·2인용에서도 모두의 시간이 같이 느려짐 (카메라가 바뀌는 건 쓴 사람 화면만)
// 순수 JS (시험도 같이 씀). 자리는 길 기준 [앞으로, 바깥쪽으로, 땅에서 위로] m — '바깥쪽'은 빈 쪽 옆 (cutSide), 왼쪽·오른쪽은 그때그때
import { along } from './classic.js';
import { EJECT } from './bike.js';
import { VOLT } from './volt.js';

const PI2 = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => a - Math.round(a / PI2) * PI2, sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, smm = (x) => { const k = clamp(x, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); }, out3 = (x) => 1 - (1 - clamp(x, 0, 1)) ** 3, mix = (a, b, k) => a + (b - a) * k;

// at 이때부터(진짜 초) · p→q 카메라 · look→look2 보는 곳 (탈것 자리 기준) · f 시야 [처음, 끝] · roll 기울기 [처음, 끝] rad · T 이만큼에 걸쳐 (없으면 컷이 끝날 때까지) · ease 'out' 처음에 빠르게, 'in-out', 'line' 고르게
// pass 카메라를 길가에 세워 둠: 탈것이 이만큼(진짜 초) 뒤에 옆을 지나감 (p는 지나가는 자리 기준, v 그동안 더 빨라지면 배율, lag 따라 돌아보는 빠르기) · on 'foe' 상대를 기준으로 · head 머리를 기준으로 (얼굴 가까이) · ahead 이만큼(게임 시간 초) 뒤에 탈것이 있을 자리를 봄 (eye 1이면 그 자리에서 다가오는 탈것을) · flip 반대쪽 옆에서 · air 떠오른 만큼 카메라도
// side 꼭 이쪽 옆에서 (보여 줄 것이 그쪽에 있을 때) · lean 굽은 길이면 몸을 기울이는 쪽에서 · crowd 앞을 막은 차도 그대로 보임 (같이 튕겨 나가는 장면) · dof 아웃포커스 [가장 흐린 반지름(화면 높이의 몇 배), 또렷한 폭 ± m] · time [진짜 초, 시간이 흐르는 빠르기] …
export const CUTS = {
  sport: { T: 1.3, back: 0.5, time: [[0, 0.5], [0.05, 0.28], [1.05, 0.28], [1.7, 1]], shots: [
    { at: 0, p: [-3.5, 2.2, 0.34], q: [-2.6, 2.35, 0.4], look: [-1.0, 0.65, 0.42], look2: [-1.15, 0.7, 0.5], f: [50, 42], roll: [0.09, 0.03], ease: 'out' },
    { at: 0.5, pass: 0.55, p: [0, 2.3, 0.4], q: [0, 2.5, 0.5], look: [0.5, 0, 0.55], look2: [-0.8, 0, 0.6], f: [27, 66], roll: [-0.06, 0.06], ease: 'in' }] },
  classic: { T: 1.7, back: 0.5, time: [[0, 1], [0.8, 1], [0.9, 0.32], [1.12, 0.32], [1.22, 0.45], [1.7, 0.45], [2.15, 1]], shots: [
    { at: 0, p: [7.6, 2.6, 0.55], q: [5.9, 2.0, 0.4], look: [0, 0, 0.8], look2: [0.1, 0, 2.6], f: [38, 60], roll: [0.05, -0.04], ease: 'in-out', dof: [0.010, 2.6] },
    { at: 1.1, head: 1, hz: 4.2, p: [2.5, 1.05, -0.12], q: [1.95, 0.75, -0.06], look: [0, 0, 0.02], look2: [0, 0, 0.0], f: [34, 32], roll: [-0.06, -0.02], ease: 'out', dof: [0.016, 0.8] }] },
  horse: { T: 1.5, back: 0.5, time: [[0, 0.6], [0.05, 0.34], [0.62, 0.34], [0.72, 0.72], [1.5, 0.72], [1.9, 1]], shots: [
    { at: 0, p: [3.4, 4.9, 0.42], q: [2.3, 5.3, 0.34], look: [-0.1, 0, 1.7], look2: [-0.3, 0, 1.95], f: [42, 44], roll: [0.05, -0.02], ease: 'in-out', dof: [0.011, 1.9] },
    { at: 0.62, p: [21, 1.9, 0.95], q: [15, 1.4, 1.1], look: [-4, 0, 1.6], look2: [-2, 0, 1.6], f: [16, 23], roll: [-0.03, 0], ease: 'in-out', dof: [0.013, 4.5] }] },
  sled: { T: 1.4, back: 0.5, time: [[0, 0.5], [0.04, 0.34], [0.5, 0.34], [0.56, 0.42], [1.15, 0.42], [1.75, 1]], shots: [
    { at: 0, p: [3.9, 1.9, 0.26], q: [3.4, 1.7, 0.32], look: [0.3, 0, 1.6], look2: [0.3, 0, 1.36], f: [57, 56], roll: [0.07, 0.03], ease: 'in-out', dof: [0.011, 1.6] },
    { at: 0.5, p: [13.5, 1.3, 0.24], q: [10.5, 1.1, 0.34], look: [0, 0, 1.0], look2: [0, 0, 1.05], f: [18, 28], roll: [-0.04, 0], ease: 'out', dof: [0.009, 4.5] }] },
  runner: { T: 1.25, back: 0.55, time: [[0, 0.3], [0.04, 0.1], [0.95, 0.1], [1.55, 1]], shots: [
    { at: 0, p: [3.4, 1.0, 0.7], q: [1.2, 3.4, 0.95], look: [0, 0, 1.15], look2: [0, 0, 1.1], f: [36, 46], roll: [0.08, -0.04], ease: 'line' }] },
  bit: { T: 1.55, back: 0.55, time: [[0, 1], [0.7, 1], [0.82, 0.36], [1.5, 0.36], [1.95, 1]], shots: [
    { at: 0, p: [6.3, 2.7, 0.6], q: [5.5, 2.3, 0.45], look: [0, 0, 0.7], look2: [0, 0, 1.7], f: [44, 54], roll: [0.06, -0.02], ease: 'in-out', dof: [0.009, 3] },
    { at: 0.74, pass: 0.62, p: [0, 1.0, 0.35], q: [0, 1.0, 0.35], look: [0.4, 0, 0.5], look2: [0, 0, 0.5], f: [30, 78], roll: [-0.06, 0.05], ease: 'in', dof: [0.008, 3] }] },
  rc: { T: 1.5, back: 0.5, time: [[0, 0.92], [0.86, 0.92], [0.95, 0.3], [1.35, 0.3], [1.85, 1]], shots: [
    { at: 0, p: [2.0, 1.25, 0.15], q: [1.2, 0.62, 0.17], look: [0, 0, 0.25], look2: [0, 0, 0.24], f: [42, 44], roll: [0.07, -0.03], ease: 'in-out', T: 0.95, dof: [0.017, 0.42] },
    { at: 1.14, pass: 0.13, v: 1.5, p: [0, 0.95, 0.2], q: [0, 1.1, 0.26], look: [0, 0, 0.2], look2: [0, 0, 0.24], f: [40, 58], roll: [-0.05, 0.05], ease: 'line', lag: 22, dof: [0.012, 0.9] }] },
  bike: { T: 0.86, back: 0.42, side: 1, lean: 1, time: [[0, 0.7], [0.05, 0.5], [0.86, 0.5], [1.25, 1]], shots: [
    { at: 0, p: [3.7, 1.8, 0.5], q: [3.0, 1.45, 0.6], look: [0.1, 0, 0.95], look2: [0.1, 0, 0.98], f: [44, 42], roll: [0.06, 0.02], ease: 'out', dof: [0.012, 1.1] },
    { at: 0.42, head: 1, hz: 1.45, p: [1.15, 1.6, 0.16], q: [0.85, 1.3, 0.1], look: [-0.28, 0.06, -0.26], look2: [-0.24, 0.02, -0.25], f: [36, 33], roll: [-0.05, -0.02], ease: 'out', dof: [0.018, 0.45] }] },
  // 결정적인 순간 (free: 그동안 핸들은 사람 것 그대로 · past: 필살기가 끝나거나 부서져도 마저 보여 줌)
  toss: { T: 1.6, back: 0.4, free: true, name: false, time: [[0, 1], [0.6, 1], [0.76, 0.4], [1.5, 0.4], [1.95, 1]], shots: [
    { at: 0, p: [1.0, 7.0, 0.7], q: [0.2, 7.4, 0.9], look: [1.5, 0, 1.7], look2: [0.5, 0, 3.6], f: [56, 68], roll: [-0.05, 0.03], ease: 'in-out', dof: [0.008, 3.2] },
    { at: 0.93, p: [-10.6, 2.0, 0.6], q: [-12, 2.4, 0.5], look: [0, 0, 4.4], look2: [-2, 0, 4.9], f: [54, 64], roll: [0.05, -0.02], ease: 'line', dof: [0.007, 6] }] },
  bang: { T: 1.25, back: 0.35, free: true, name: false, time: [[0, 1], [0.12, 0.5], [1.15, 0.5], [1.6, 1]], shots: [
    { at: 0, p: [-4.0, 1.0, -0.45], q: [-5.2, 1.4, -0.75], look: [30, 0, 5.4], look2: [30, 0, 5.8], f: [48, 44], roll: [0.06, 0.0], ease: 'out', air: true, dof: [0.006, 3] }] },
  blast: { T: 1.45, back: 0.55, free: true, past: true, name: false, time: [[0, 1], [0.12, 0.6], [0.3, 0.42], [1.2, 0.42], [1.7, 1]], shots: [
    { at: 0, ahead: VOLT.fuse, eye: 1, p: [7.5, 1.5, 0.35], q: [7.0, 1.6, 0.4], look: [0, 0, 0.25], look2: [0, 0, 0.3], f: [9, 40], roll: [-0.05, 0.02], ease: 'in', dof: [0.008, 2] },
    { at: 0.29, ahead: 0, crowd: 1, p: [8.0, 2.4, 0.5], q: [12.5, 3.2, 0.9], look: [0, 0, 0.9], look2: [0, 0, 2.6], f: [56, 60], roll: [0.05, -0.02], ease: 'out', focus: 'look', dof: [0.007, 6] }] },
};
export const cutLen = (D) => D.T + D.back;
// 이때 시간이 흐르는 빠르기 (진짜 초 t)
export function cutTime(D, t) { const H = D.time; if (t <= H[0][0]) return H[0][1]; for (let i = 1; i < H.length; i++) if (t < H[i][0]) return mix(H[i - 1][1], H[i][1], sm((t - H[i - 1][0]) / (H[i][0] - H[i - 1][0]))); return H[H.length - 1][1]; }

// 게임 시간 g초가 되는 때 (켠 뒤 진짜 초) — 소리를 느려진 그림에 맞출 때 씀
export function cutReal(D, g) { let r = 0; for (let s = 0; r < 6; r += 0.005) { s += cutTime(D, r) * 0.005; if (s >= g) break; } return r; }
// 진짜 시간 a초에서 b초까지 흐르는 게임 시간
export function flow(D, a, b) { const n = Math.max(1, Math.ceil((b - a) / 0.02)); let g = 0; for (let i = 0; i < n; i++) g += cutTime(D, a + ((i + 0.5) * (b - a)) / n); return (g * (b - a)) / n; }

// 카메라가 갈 옆 (+1 왼쪽, -1 오른쪽): 벽까지 넓은 쪽, 앞뒤 가까이에 다른 차가 없는 쪽
export function cutSide(c, cars, track) {
  const L = track.length, d = c.trackD || 0; let v = -d * 0.35; for (const o of cars) { if (o === c || o.gone) continue; let q = o.trackS - c.trackS; q -= Math.round(q / L) * L; if (q < -7 || q > 14) continue; const e = (o.trackD || 0) - d; v -= Math.sign(e || 1) * Math.max(0, 1 - Math.abs(e) / 5) * 1.6; } return v >= 0 ? 1 : -1;
}
const A = {}, B = {};
const ease = (n, k) => (n === 'out' ? out3(k) : n === 'line' ? clamp(k, 0, 1) : n === 'in' ? clamp(k, 0, 1) ** 2 : sm(k));

// 한 번의 컷신: c 쓴 차, D 위의 표, foe 결정적인 순간의 상대
export class Cut {
  constructor(D, c, cars, track, foe = null) { const W = (track.wallHalf || 8) - 0.6, s = c.trackS || 0, turn = D.lean ? wrap(along(track, s + 26, B).h - along(track, s, A).h) : 0, want = D.lean && Math.abs(turn) > 0.05 ? Math.sign(turn) : D.side; Object.assign(this, { D, c, track, foe, t: 0, side: want && Math.abs((c.trackD || 0) + want * 1.9) < W ? want : cutSide(c, cars, track), n: -1, cut: 0, off: -1, last: null, w: null }); }
  get over() { return this.t >= this.D.T + this.D.back; }
  get back() { return this.t > this.D.T ? smm((this.t - this.D.T) / this.D.back) : 0; }
  // 아웃포커스 [가장 흐린 반지름(화면 높이에 대한 몫), 맞춘 거리 m, 또렷한 폭 m]. 돌아오기 시작하면 곧 풀림
  get dof() { const h = this.h, q = (h && h.dof) || this.D.dof || [0.011, 2.4], k = 1 - sm(this.back * 2.2); return this.D0 ? [Math.max(3e-4, q[0] * k), this.D0, q[1]] : null; }
  get wantHead() { const t = Math.min(this.t, this.D.T); return this.D.shots.some((h, n, H) => h.head && t >= h.at && !(H[n + 1] && t >= H[n + 1].at)); } // 지금 장면이 머리 자리를 씀
  get out() { return this.D.T > 0 && this.back < 0.86; } // 카메라가 아직 밖에 있음 (1인칭 손과 계기판은 안 그림)
  // 그만두고 바로 돌아가기 (들려 가거나 부서졌을 때)
  stop() { if (this.t < this.D.T) this.t = this.D.T; }
  // 지금 장면의 카메라 → { x, y, z(높이) 코스 좌표, lx, ly, lz 보는 곳, f, roll }. v: 그려진 자리 (js/main.js viewOf), fv: 상대의 그려진 자리
  shot(v, fv) {
    const D = this.D, H = D.shots, t = Math.min(this.t, D.T); let n = 0; while (n + 1 < H.length && t >= H[n + 1].at) n++; const h = H[n]; if (n !== this.n) { this.n = n; this.cut++; this.w = this.aim = null; } this.h = h;
    const T = this.track, foe = h.on === 'foe' && this.foe, c = foe || this.c, V0 = foe ? fv || foe : v || this.c, end = n + 1 < H.length ? H[n + 1].at : D.T, k = ease(h.ease, (t - h.at) / (h.T || end - h.at)), sd = this.side * (h.flip ? -1 : 1);
    let p = along(T, c.trackS, A), s = c.trackS + (V0.x - c.x) * p.tx + (V0.y - c.y) * p.ty; p = along(T, s, A); let d = -(V0.x - p.x) * p.ty + (V0.y - p.y) * p.tx, g = p.z; const lim = (T.wallHalf || 8) - 0.45, hop = h.ahead !== undefined ? 0 : clamp((V0.z ?? p.z) - p.z, 0, 6);
    // 길가에 세워 둔 카메라: pass = 탈것이 pass초 뒤에 옆을 지나감 · ahead = 탈것이 ahead초(게임 시간) 뒤에 있을 자리를 봄 (거기서 터짐)
    let sp = s, dp = d, sl = s, dl = d; if (h.pass || h.ahead !== undefined) { if (!this.w) { const u = Math.max(0, c.vAlong || c.u || 0); this.w = [s + (h.pass ? clamp(u * (h.v || 1) * flow(D, h.at, h.at + h.pass), 3.2, h.far || 17) : u * h.ahead), d]; } [sp, dp] = this.w; if (h.ahead !== undefined && !h.eye) { sl = sp; dl = dp; } }
    const at = (q, o, add, s0, d0) => { const e = along(T, s0 + q[0], B), y = clamp(d0 + q[1] * sd, -lim, lim); o.x = e.x - e.ty * y; o.y = e.y + e.tx * y; o.z = e.z + q[2] + add; return o; }, q3 = (a, b, i) => mix(a[i], (b || a)[i], k);
    if (h.head) { const e = along(T, s, B), Z = this.head || { x: V0.x, y: V0.y, z: (V0.z ?? g) + (h.hz || 1.5) }, g3 = (a, b, o) => { const x = q3(a, b, 0), y = q3(a, b, 1) * sd; o.x = Z.x + e.tx * x - e.ty * y; o.y = Z.y + e.ty * x + e.tx * y; o.z = Z.z + q3(a, b, 2); return o; }, P1 = g3(h.p, h.q, (this.P ||= {})), L1 = g3(h.look, h.look2, (this.L ||= {})); return { x: P1.x, y: P1.y, z: P1.z, lx: L1.x, ly: L1.y, lz: L1.z, f: mix(h.f[0], h.f[1], k), roll: h.roll ? mix(h.roll[0], h.roll[1], k) * sd : 0 }; } // (얼굴 가까이: 머리를 기준으로)
    const P = at([q3(h.p, h.q, 0), q3(h.p, h.q, 1), q3(h.p, h.q, 2)], (this.P ||= {}), h.pass ? 0 : h.air ? hop : hop * 0.6, sp, dp), L = at([q3(h.look, h.look2, 0), q3(h.look, h.look2, 1), q3(h.look, h.look2, 2)], (this.L ||= {}), hop, sl, dl);
    return { x: P.x, y: P.y, z: P.z, lx: L.x, ly: L.y, lz: L.z, f: mix(h.f[0], h.f[1], k), roll: h.roll ? mix(h.roll[0], h.roll[1], k) * sd : 0 };
  }
  // chase: 평소 카메라 { x, y, z, yaw 보는 쪽(코스 좌표 각), pitch, f, roll }, o: 탈것의 그려진 자리. → { x, y, z, yaw, pitch, f, roll }
  cam(v, fv, chase, aspect = 1.78) {
    const S = this.shot(v, fv), t = this.time || 0, w = 0.006, dx = S.lx - S.x, dy = S.ly - S.y, dz = S.lz - S.z, l = Math.hypot(dx, dy) || 1e-6; let Y = Math.atan2(dy, dx), X = Math.atan2(dz, l); const far = (o) => { const h = this.h, w = h.focus === 'look' && !(this.back > 0) ? { x: S.lx, y: S.ly, z: S.lz } : h.head && this.head ? this.head : { x: v.x, y: v.y, z: (v.z ?? 0) + 0.8 }; this.D0 = Math.hypot(w.x - o.x, w.y - o.y, w.z - o.z); return o; }; // (맞출 거리: 지금 카메라에서 주인공까지 — 돌아오는 동안에도)
    if (this.h.pass) { const a = this.aim, dt = clamp(t - (this.at ?? t), 0, 0.1); if (!a) this.aim = [Y, X]; else { const e = 1 - Math.exp(-dt * (this.h.lag || 15)); a[0] += wrap(Y - a[0]) * e; a[1] += (X - a[1]) * e; [Y, X] = a; } } this.at = t; // (지나가는 탈것을 따라 휙 돌아봄)
    const H = { x: S.x, y: S.y, z: S.z, yaw: Y + w * Math.sin(t * 5.1), pitch: X + w * 0.8 * Math.sin(t * 6.7 + 1), f: fitFov(S.f, aspect), roll: S.roll + ((chase && chase.view) || 0) }; const k = this.back; if (!(k > 0) || !chase) return far(H); // (손으로 든 듯 아주 조금 흔들림)
    // 돌아오기: 탈것 둘레를 지금 있는 쪽으로 돌아서 (각·거리·높이 따로), 보는 쪽도 같은 만큼 돎
    const ox = v.x, oy = v.y, a0 = Math.atan2(H.y - oy, H.x - ox), a1 = Math.atan2(chase.y - oy, chase.x - ox), r0 = Math.hypot(H.x - ox, H.y - oy), r1 = Math.hypot(chase.x - ox, chase.y - oy); let da = wrap(a1 - a0);
    const h = v.heading ?? 0, rel = wrap(a0 - h); if (Math.abs(da) > 0.6) { const sgn = Math.sign(rel || this.side); if (Math.sign(da) !== sgn && Math.abs(da) > 2.2) da += sgn * PI2; } // (앞에서 왼쪽에 있었으면 왼쪽으로 돎)
    const e0 = wrap(H.yaw - (a0 + Math.PI)), e1 = wrap(chase.yaw - (a1 + Math.PI)), a = a0 + da * k, r = mix(r0, r1, k), O = { yaw: a + Math.PI + mix(e0, e1, k), pitch: mix(H.pitch, chase.pitch, k), f: mix(H.f, chase.f, k), roll: mix(H.roll, chase.roll || 0, k), x: ox + Math.cos(a) * r, y: oy + Math.sin(a) * r, z: mix(H.z, chase.z, k) };
    const T = this.track, q = along(T, this.c.trackS, A), lim = mix((T.wallHalf || 8) - 0.45, 99, sm((k - 0.8) / 0.2)), d = -(O.x - q.x) * q.ty + (O.y - q.y) * q.tx, over = d - clamp(d, -lim, lim); if (over) { O.x += over * q.ty; O.y -= over * q.tx; } return far(O); // (벽 안쪽으로)
  }
}

// 컷신 동안 사람 대신 몰기: 켰을 때의 옆자리로 길을 따라가고, 앞차가 가까우면 비켜 가고, 급한 굽이 앞에서는 줄임
export function cutDrive(c, cars, track, mem) {
  const L = track.length, W = (track.wallHalf || 8) - 1.9; if (mem.d === undefined || mem.c !== c) { mem.c = c; mem.d = clamp(c.trackD || 0, -W, W); }
  let to = mem.d; for (const o of cars) { if (o === c || o.gone || o.dmg.dead) continue; let q = o.trackS - c.trackS; q -= Math.round(q / L) * L; if (q < 1 || q > 10 + Math.max(0, c.u - o.u) * 1.3) continue; const e = o.trackD - to; if (Math.abs(e) < 2.5) { const a = o.trackD - 2.7, b = o.trackD + 2.7; to = a < -W ? b : b > W ? a : Math.abs(a - mem.d) < Math.abs(b - mem.d) ? a : b; } }
  mem.o = (mem.o ?? c.trackD) + clamp(to - (mem.o ?? c.trackD), -0.12, 0.12); const d = clamp(mem.o, -W, W);
  if (c.volt || (c.bomb && c.bomb.ph === 1) || c.raid) return { steer: clamp(-0.7 * (d - c.trackD), -1, 1), gas: 1, brake: 0 }; // (폭주하거나 나는 동안 핸들은 옆자리만)
  const p = along(track, c.trackS + 9 + c.u * 0.32, A), st = clamp(-2.6 * wrap(Math.atan2(p.y + p.tx * d - c.y, p.x - p.ty * d - c.x) - c.heading), -1, 1);
  let v = 99; const m = 10; for (let x = 0; x < 110; x += 12) { const a = along(track, c.trackS + x, A), h0 = a.h, b = along(track, c.trackS + x + m, B), k = Math.abs(wrap(b.h - h0)) / m; if (k > 2e-4) v = Math.min(v, Math.sqrt(11.5 / k + 2 * 7 * Math.max(0, x - 6))); }
  return { steer: st, gas: c.u > v ? 0 : 1, brake: c.u > v + 2 ? clamp((c.u - v) / 8, 0.2, 1) : 0 };
}

// 결정적인 순간: 이 순간을 막 지나면 짧은 컷 하나 (표는 CUTS.<이름>). on(c) 지금 그 순간인가, foe(c) 상대
export const MOMENT = {
  classic: { cut: 'toss', on: (c) => !!c.th && c.th.ph >= 1 && !(c.th.ph === 2), foe: (c) => c.th.o || null },
  bike: { cut: 'bang', on: (c) => !!c.bomb && c.bomb.ph === 1 && c.bomb.t >= EJECT.rev + EJECT.boom - 0.16 },
  rc: { cut: 'blast', on: (c) => !!c.volt && c.volt.t >= VOLT.run && c.volt.t < VOLT.dur },
};
const ONCE = new Set(['bike', 'rc']);

// 이 기기의 컷신을 모두 맡음 (js/main.js가 프레임마다 tick). slot[0·1] 1P·2P 화면에 도는 컷신, slow 지금 흐르는 느린 시간들, born 막 시작한 화면, far 막 시간을 느리게 한 다른 화면의 사람 [차, 표]
export class Cuts {
  constructor() { this.slot = [null, null]; this.mem = [{}, {}]; this.slow = []; this.was = new Map(); this.born = []; this.far = []; }
  clear() { this.slot[0] = this.slot[1] = null; this.slow.length = 0; this.was.clear(); this.born.length = 0; }
  // 진짜 시간 rdt초. cars 모든 차 · me [1P, 2P] 이 화면에서 모는 차 (없으면 null) · o { human(c) 사람이 모는 차인가, show(c) 이 화면에서 컷을 보여 줘도 되나 }. 돌려줌: 게임 시간이 흐르는 빠르기 (누가 켜든 모두에게 같음)
  tick(rdt, cars, me, track, o) {
    this.born.length = this.far.length = 0;
    for (const c of cars) {
      const U = c.ult; if (!U) continue; let w = this.was.get(c); if (!w) this.was.set(c, (w = { n: U.n, m: false, mn: -1 }));
      const human = o.human(c), on = U.t > 0; if (U.n !== w.n) { w.n = U.n; if (on && human) this._go(CUTS[c.kind], c, cars, me, track, o, null); }
      const M = MOMENT[c.kind], m = !!M && (on || c.volt) && human && !c.gone && M.on(c); if (m && !w.m && !(ONCE.has(c.kind) && w.mn === U.n)) { w.mn = U.n; this._go(CUTS[M.cut], c, cars, me, track, o, M.foe ? M.foe(c) : null); } w.m = m;
    }
    let k = 1; for (let i = this.slow.length - 1; i >= 0; i--) { const S = this.slow[i]; S.t += rdt; const H = S.D.time; if (S.t >= H[H.length - 1][0]) { this.slow.splice(i, 1); continue; } k = Math.min(k, cutTime(S.D, S.t)); }
    for (let i = 0; i < 2; i++) {
      const C = this.slot[i]; if (!C) continue; const c = C.c; C.time = (C.time || 0) + rdt; if (me[i] !== c || c.gone) { this.slot[i] = null; continue; }
      if (!o.show(c) || (!C.D.past && (c.held || c.thrown || (c.out && !c.out.upright) || c.dmg.dead || !(c.ult && c.ult.t > 0)))) C.stop(); // (들려 가거나 부서지거나 완주함: 바로 돌아감)
      C.t += rdt; if (C.over) this.slot[i] = null;
    }
    return k;
  }
  _go(D, c, cars, me, track, o, foe) {
    if (!D) return; this.slow.push({ D, t: 0 }); const i = me[0] === c ? 0 : me[1] === c ? 1 : -1; if (i < 0) this.far.push([c, D]); if (i < 0 || !o.show(c) || (c.out && !c.out.upright)) return;
    const was = this.slot[i]; this.slot[i] = new Cut(D, c, cars, track, foe); this.slot[i].time = was ? was.time : Math.random() * 9; this.mem[i] = {}; this.born.push(i);
  }
  // 그 화면의 컷이 조종을 대신하는 몫 0~1 (돌아오는 동안 사람에게 넘김)
  hands(i) { const C = this.slot[i]; return !C || C.D.free ? 0 : C.t <= C.D.T ? 1 : 1 - sm((C.t - C.D.T) / (C.D.back * 0.8)); }
}
// 화면 모양에 맞춘 세로 시야: 좁은 화면(2인용 반쪽)에서도 탈것이 옆으로 안 잘리게
export const fitFov = (f, aspect) => (aspect >= 1.6 ? f : Math.min(88, (Math.atan(Math.tan((f * Math.PI) / 360) * Math.min(1.75, 1.6 / Math.max(0.5, aspect))) * 360) / Math.PI));
