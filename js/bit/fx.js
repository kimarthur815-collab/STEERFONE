// 8비트 이펙트 (v0.163) — js/env/wreck.js car()가 다른 차의 타이어 연기·배기 불꽃·부서진 조각 대신 부름. 연기·먼지·불꽃·빛 꼬리가 전부 차와 같은 크기의 네모
//   · 부딪힘: 닿은 자리 둘레 네모가 물리로 튀어 나갔다가 1초쯤 뒤 돌아와 착착 붙음. 손상으로 없어질 칸(BitLook.lost)은 길에 남아 깜빡이다 사라짐
//   · 글리치(능력): 조각으로 흩어져 앞자리로 날아가 다시 쌓임 · 완전히 부서지면 뼈대만 남고 다 터짐 → 다시 나올 때 길에 널린 네모가 돌아와 새 차로 쌓임
import * as THREE from 'three';
import { S } from './shape.js';
import { BitCubes, LOOSE, BACK, PUFF, SPARK, DASH } from './cubes.js';
import { OFF } from '../damage.js';

// 임시값 (README '임의로 정한 것')
export const BIT_FX = {
  hit: { min: 0.9, full: 24, r: [0.42, 1.55], push: [1.6, 6], up: [1.4, 5], keep: [0.5, 0.95], spin: 16, back: [0.85, 1.25], order: 0.5, fly: [0.24, 0.42], arc: 0.5 }, // 이보다 약하면(%) 안 흩어짐 · full% 넘으면 가장 크게 · r 흩어지는 둘레 m · push·up 튀는 빠르기 · keep 차 빠르기를 물려받는 몫 · back 돌아오기 시작하는 초 + order(가장자리부터) · fly 날아와 붙는 초
  drop: { push: 1.4, up: 1.6, life: [2.6, 4.2] }, // 긁혀서 떨어지는 조각 · 길에 남아 있는 초
  boom: { n: 620, push: [2.5, 9], up: [3, 10], life: 12 }, // 완전히 부서짐: 터져 나가는 네모 수
  build: { wait: 0.65, fly: [0.3, 0.5], r: [2.2, 5], n: 700 }, // 다시 쌓임: 아래 칸부터 wait초에 걸쳐 · 길에 조각이 없으면 이만큼 떨어진 데서 날아옴
  dash: { n: 430, wait: 0.12, fly: [0.16, 0.24], jit: 1.1 }, // 글리치: 조각 수 · 앞칸부터 떠나는 사이 · 날아가는 초 · 옆으로 흔들리는 폭 m
  trail: { v: 34, gap: 0.8, life: 0.34 }, // 빛 꼬리: 이 빠르기(m/s)부터 · 네모 사이 m
  far: 170,
};
const FIRE = [[1, 0.82, 0.25], [1, 0.42, 0.05], [0.85, 0.1, 0.03]], R = Math.random, rnd = (a) => a[0] + R() * (a[1] - a[0]);
const _a = new THREE.Vector3(), _q = new THREE.Quaternion();

function probe(W, x, y, z, o) { // 바닥 높이 + 가드레일까지 남은 거리
  const pd = W.pad; if (pd && Math.hypot(x - pd.x, z - pd.z) < pd.r) { o.wd = 1e9; o.h = pd.y; return; } // (고르기 무대 받침대)
  const tr = W.track, q = tr.closest(x, -z, W._bh ?? -1, y, W._bq || (W._bq = {})); W._bh = q.i; const ad = Math.abs(q.d), lim = (tr.wallAt ? tr.wallAt(q.i) : tr.wallHalf) - 0.1, sg = q.d < 0 ? -1 : 1;
  o.wd = 1e9; if (ad <= lim + 0.4 && y > q.z - 1.5) { o.h = q.z; const RR = tr.rails; if (RR && y < q.z + 1 && !(RR.broken && RR.broken[sg > 0 ? 0 : 1][RR.panelAt(q.s)])) { o.wd = Math.max(0, lim - ad); o.nx = q.nx * sg; o.nz = -q.ny * sg; } return; }
  const g = tr.groundAt ? tr.groundAt(x, -z) : q.z; o.h = g < 0 ? Math.max(g, -1.3) : g;
}
export function bitPool(W) { return W.bits || (W.bits = new BitCubes(W.main, (x, y, z, o) => probe(W, x, y, z, o))); }

// 칸 하나를 몸통에서 떼어 흩어진 네모로
function loose(B, L, c, v, o) {
  const K = L.car.kit, col = L.car.pal[K.V[c]]; if (!L.home(c, _a, _q)) return false;
  const i = B.add(LOOSE, _a.x, _a.y, _a.z, v[0], v[1], v[2], S, col, o.life, { look: L, cell: c, q: _q, spin: o.spin, wait: o.wait, arc: o.arc, glow: 0 }); L.on[c] = 0; L.dirty = true; if (i >= 0) L.fly[c] = 1; else if (!L.lost[c]) L._fix = true; return i >= 0;
}

// (v0.176 자리 뺏기) 뺏어 간 8비트가 시간이 다 돼 통째로 네모로 터져 흩어짐 (이 차와 상관없는 조각이라 다시 안 돌아옴)
export function bitScrap(W, L, v, pos, vel) {
  const B = (L.pool = bitPool(W)), K = L.car.kit, E = BIT_FX.boom, P = K.pos, ch = Math.cos(v.heading), sh = Math.sin(v.heading), C = K.cells.filter((c) => L.on[c] && K.shell[c]), step = Math.max(1, C.length / 420);
  for (let t = 0; t < C.length; t += step) { const c = C[Math.floor(t)]; if (!L.home(c, _a, _q)) continue; const lx = P[c * 3], lz = P[c * 3 + 2], l = Math.hypot(lx, lz) || 1, p = rnd(E.push) * (0.4 + l * 0.35), a = (lx / l) * p, b = (-lz / l) * p;
    B.add(LOOSE, _a.x, _a.y, _a.z, vel.x * 0.45 + ch * b + sh * a, rnd(E.up) * (0.5 + P[c * 3 + 1] * 0.5), vel.z * 0.45 - sh * b + ch * a, S, L.car.pal[K.V[c]], 2.2 + R() * 1.6, { wait: -1, spin: 18, q: _q }); }
  W.sounds.push({ k: 'bit-boom', x: v.x, y: v.y, gain: 1, rate: 1 }, { k: 'explosion', x: v.x, y: v.y, gain: 0.45, rate: 1.25 });
  for (let i = 0; i < 60; i++) { const a = R() * 6.283, o = R() * 3; puff(B, pos.x + Math.cos(a) * o * 0.4, pos.y + 0.4 + R(), pos.z + Math.sin(a) * o * 0.4, vel.x * 0.3 + Math.cos(a) * o, 1 + R() * 3, vel.z * 0.3 + Math.sin(a) * o, S, S * (1.5 + ((R() * 3) | 0) * 0.5), 0.1 + 0.16 * R(), 0.7 + R() * 0.8); }
}
export function bitFx(W, L, v, pos, vel, dt, focus) {
  const B = (L.pool = bitPool(W)), F = BIT_FX, dmg = v.dmg, car = L.car, K = car.kit, far = W._far(pos, F.far) || v.gone || !car.visible && !v.blink, ch = Math.cos(v.heading), sh = Math.sin(v.heading), sp = Math.hypot(v.u || 0, v.v || 0), fl = sp * 3.6;
  let hits = null, dents = false, stomp = false, boom = false;
  if (dmg.fx.length) {
    for (const e of dmg.fx) {
      if (e[0] === '0') { if (L.dead && !W._quiet && !far) { L.dead = false; L.rise = true; } else { L.reset(); hits = null; } continue; } // 다시 나옴 (부서졌던 차): 흩어진 조각으로 다시 쌓음 · 새 판: 그냥 멀쩡하게
      if (e[0] === 'h') (hits || (hits = [])).push([e[1], e[2], e[3]]);
      else if (e[0] === 'D') dents = e; else if (e[0] === 'S') stomp = true; else if (e[0] === 'x') boom = true;
      else if (e[0] === 'p' && e[2] === OFF && !far) W.sounds.push({ k: 'bit-drop', x: v.x, y: v.y, gain: 0.8, rate: 0.9 + R() * 0.3 });
    }
    dmg.fx.length = 0;
  }
  if (dents && !hits) { // 온라인 남의 차·리플레이엔 부딪힌 소식이 없어 새로 깊어진 찌그러짐으로 짐작
    const old = L._dn || []; let best = 0; for (let i = 1; i + 7 < dents.length; i += 8) { const d = dents[i + 7], o = old.find((p) => Math.hypot(p[0] - dents[i], p[2] - dents[i + 2]) < 0.8), g = d - (o ? o[3] : 0); if (g > best + 0.004) { best = g; hits = [[-dents[i + 2], -dents[i], Math.min(30, (d / 0.016) ** (1 / 0.65))]]; } }
  }
  if (dents) { L._dn = []; for (let i = 1; i + 7 < dents.length; i += 8) L._dn.push([dents[i], dents[i + 1], dents[i + 2], dents[i + 7]]); }
  const was = L.dead, ch0 = L.sync(dmg); if (stomp) (hits || (hits = [])).push([0, 0, 99]);
  if (far) { if (L.dirty || ch0 || L.hide) { for (const c of K.cells) { L.on[c] = L.lost[c] ? 0 : 1; } B.drop(L); L.fly.fill(0); L.hide = 0; L.dirty = true; } L.rise = false; L.animate(dt, fl, W.t); return; }

  // --- 완전히 부서짐: 다 터져 나감 ---
  if (boom || (L.dead && !was)) {
    const E = F.boom, C = K.cells.filter((c) => L.on[c] && L.lost[c]), step = Math.max(1, C.length / E.n);
    for (let t = 0; t < C.length; t++) { const c = C[t]; if (Math.floor(t / step) === Math.floor((t - 1) / step) && t) { L.on[c] = 0; continue; }
      const P = K.pos, lx = P[c * 3], ly = P[c * 3 + 1], lz = P[c * 3 + 2], l = Math.hypot(lx, lz) || 1, p = rnd(E.push) * (0.4 + l * 0.35), a = (lx / l) * p, b = (-lz / l) * p; // 차 가운데에서 바깥으로 (b 앞 · a 오른쪽)
      loose(B, L, c, [vel.x * 0.45 + ch * b + sh * a, rnd(E.up) * (0.5 + ly * 0.5), vel.z * 0.45 - sh * b + ch * a], { life: E.life, wait: -1, spin: 18 }); }
    L.dirty = true; W.sounds.push({ k: 'bit-boom', x: v.x, y: v.y, gain: 1, rate: 1 }, { k: 'explosion', x: v.x, y: v.y, gain: 0.45, rate: 1.25 });
    for (let i = 0; i < 90; i++) { const a = R() * 6.283, o = 1 + R() * 6, c = FIRE[(R() * 3) | 0]; B.add(SPARK, pos.x + (R() - 0.5) * 1.6, pos.y + 0.3 + R(), pos.z + (R() - 0.5) * 1.6, vel.x * 0.4 + Math.cos(a) * o, 2 + R() * 7, vel.z * 0.4 + Math.sin(a) * o, S * (0.8 + 0.4 * ((R() * 3) | 0)), c, 0.35 + R() * 0.5, { glow: 3, s1: S * 0.4, side: 0.5, gy: pos.y }); }
    for (let i = 0; i < 64; i++) { const a = R() * 6.283, o = R() * 3; puff(B, pos.x + Math.cos(a) * o * 0.4, pos.y + 0.4 + R(), pos.z + Math.sin(a) * o * 0.4, vel.x * 0.3 + Math.cos(a) * o, 1 + R() * 3, vel.z * 0.3 + Math.sin(a) * o, S, S * (1.5 + ((R() * 3) | 0) * 0.5), 0.1 + 0.16 * R(), 0.7 + R() * 0.8); }
    hits = null; L.boomT = W.t;
  }
  // --- 부딪힘: 닿은 자리 둘레가 흩어짐 ---
  if (hits && !L.dead && !L.hide) for (const [lx, ly, amt] of hits) {
    const H = F.hit; if (amt < H.min) continue; const s = Math.min(1, amt / H.full), r = amt > 90 ? 9 : H.r[0] + (H.r[1] - H.r[0]) * Math.sqrt(s), hx = -ly, hz = -lx, P = K.pos; let n = 0, first = 1e9;
    for (const c of K.cells) {
      if (!L.on[c] || !K.can[c] || (!K.shell[c] && !L.lost[c])) continue; const dx = P[c * 3] - hx, dy = (P[c * 3 + 1] - 0.5) * 0.7, dz = P[c * 3 + 2] - hz, d = Math.hypot(dx, dy, dz); if (d > r * (0.8 + 0.2 * K.pri[c]) && amt < 90) continue;
      const e = 1 - d / r, a = P[c * 3] * 0.8 + (R() - 0.5) * 1.5, b = -P[c * 3 + 2] * 0.35 + (R() - 0.5) * 1.5, l = Math.hypot(a, b) || 1, p = (H.push[0] + (H.push[1] - H.push[0]) * s) * (0.5 + 0.8 * Math.max(0, e)), k = rnd(H.keep), ok = !L.lost[c];
      const life = ok ? rnd(H.back) + H.order * Math.max(0, Math.min(1, amt > 90 ? R() : e)) : rnd(F.drop.life) + 1;
      if (loose(B, L, c, [vel.x * k + ch * (b / l) * p + sh * (a / l) * p, (H.up[0] + (H.up[1] - H.up[0]) * s) * (0.35 + R() * 0.9), vel.z * k - sh * (b / l) * p + ch * (a / l) * p], { life, wait: ok ? rnd(H.fly) : -1, arc: H.arc * (0.4 + R()), spin: H.spin })) { n++; if (ok) first = Math.min(first, life); }
    }
    if (n) { car.flash = Math.max(car.flash, 0.25 * s); W.sounds.push({ k: 'bit-hit', x: v.x, y: v.y, gain: 0.45 + 0.55 * s, rate: 1.25 - 0.4 * s }); if (first < 1e8) L.backT = L.backT > 0 ? Math.min(L.backT, first) : first; }
    for (let i = 0; i < 5 + 12 * s; i++) { const g = 0.3 + 0.3 * R(); puff(B, pos.x + ch * lx - sh * ly + (R() - 0.5) * 0.6, pos.y + 0.3 + R() * 0.5, pos.z - sh * lx - ch * ly + (R() - 0.5) * 0.6, vel.x * 0.5 + (R() - 0.5) * 3, 0.6 + R() * 1.6, vel.z * 0.5 + (R() - 0.5) * 3, S * 0.7, S * (1 + ((R() * 2) | 0) * 0.5), g, 0.3 + R() * 0.3); }
  }
  if (L.backT > 0 && (L.backT -= dt) <= 0) { L.backT = 0; W.sounds.push({ k: 'bit-back', x: v.x, y: v.y, gain: 0.8, rate: 1 }); }
  // --- 손상으로 없어질 칸: 툭 떨어져 길에 남음 · 고쳐진 칸: 길에 남은 조각(없으면 둘레)에서 날아와 붙음 ---
  if (ch0 && L.hide) L._fix = true;
  if (!L.hide && (ch0 || L.rise || L._fix)) {
    let back = null, need = 0; const D = F.drop, A = F.build, rise = L.rise; L._fix = false;
    for (const c of K.cells) {
      if (L.lost[c]) { if (L.on[c]) { if (!K.shell[c] || L.dead) { L.on[c] = 0; L.dirty = true; continue; } const P = K.pos, a = P[c * 3] * 1.2 + (R() - 0.5), b = -P[c * 3 + 2] * 0.5; loose(B, L, c, [vel.x * 0.8 + (ch * b + sh * a) * D.push * 0.6, R() * D.up, vel.z * 0.8 - (sh * b - ch * a) * D.push * 0.6], { life: rnd(D.life), wait: -1, spin: 8 }); } continue; }
      if (L.on[c]) continue; if (L.fly[c] && !back) back = B.of(L); const i = back ? back.get(c) : undefined;
      const P = K.pos, w = rise ? A.wait * (P[c * 3 + 1] / 1.2) * 0.75 + R() * A.wait * 0.35 : R() * 0.35;
      if (i !== undefined) { if (B.mode[i] === LOOSE && B.wait[i] < 0) { B.rest[i] = 0; B.call(i, w, rnd(A.fly), 0.4 + R()); need++; } continue; }
      if (!K.shell[c] || (need > A.n && rise)) { if (rise) (L.later || (L.later = new Map())).set(c, w + A.fly[0] + (K.shell[c] ? 0 : 0.1)); else { L.on[c] = 1; L.dirty = true; } continue; } // (조각이 없는 칸은 제 차례에 그냥 생김)
      if (!L.home(c, _a, _q)) continue; const a = R() * 6.283, o = rnd(A.r), col = car.pal[K.V[c]], j = B.add(BACK, pos.x + Math.cos(a) * o, pos.y + 0.06, pos.z + Math.sin(a) * o, 0, 0, 0, S, col, rnd(A.fly), { look: L, cell: c, wait: w, arc: 0.6 + R() });
      if (j < 0) { L.on[c] = 1; L.dirty = true; } else { B.rest[j] = 1; L.fly[c] = 1; need++; }
    }
    if (rise) { W.sounds.push({ k: 'bit-build', x: v.x, y: v.y, gain: 1, rate: 1 }); L.flashT = A.wait + A.fly[1] + 0.08; L.riseT = 0; } else if (need > 6) W.sounds.push({ k: 'bit-back', x: v.x, y: v.y, gain: 0.7, rate: 1.1 }); L.rise = false;
  }
  if (L.later && L.later.size) { L.riseT += dt; for (const [c, t] of L.later) if (L.riseT >= t) { L.later.delete(c); if (!L.lost[c]) { L.on[c] = 1; L.dirty = true; } } }
  if (L.flashT > 0 && (L.flashT -= dt) <= 0) car.flash = 0.6; // 다 쌓이면 번쩍
  // --- 글리치: 조각으로 흩어져 앞자리로 ---
  const gl = !!v.gl; if (gl && !L.glWas && !L.hide) {
    const E = F.dash, C = K.cells.filter((c) => L.on[c] && K.shell[c]), step = Math.max(1, C.length / E.n), P = K.pos; L.hide = 1; L.hideT = 0;
    for (let t = 0; t < C.length; t += step) { const c = C[Math.floor(t)]; if (!L.home(c, _a, _q)) break; const f = (P[c * 3 + 2] + 2.2) / 4.4, j = (((R() * 5) | 0) - 2) * 0.5 * E.jit; B.add(DASH, _a.x, _a.y, _a.z, 0, 0, 0, S * 1.5, car.pal[K.V[c]], rnd(E.fly), { look: L, cell: c, q: _q, wait: E.wait * (0.25 * R() + 0.75 * f), side: j }); }
    W.sounds.push({ k: 'bit-glitch', x: v.x, y: v.y, gain: 1, rate: 1 });
  } L.glWas = gl;
  if (L.hide) { L.hideT += dt; if (!gl && L.hideT > F.dash.wait + F.dash.fly[1] + 0.03) { L.hide = 0; car.flash = 0.5; } }

  // --- 달릴 때: 타이어 연기 · 바퀴 자국 · 흙먼지 · 배기 · 빛 꼬리 · 고장 연기 ---
  run(W, B, L, v, pos, vel, dt, ch, sh, sp, focus); L.animate(dt, fl, W.t);
}
function puff(B, x, y, z, vx, vy, vz, s0, s1, g, life, col) { const j = 0.94 + R() * 0.12; return B.add(PUFF, x, y, z, vx, vy, vz, s0, col ? [col[0] * j, col[1] * j, col[2] * j] : [g * j, g * j, g * j * 1.03], life, { s1 }); }

function run(W, B, L, v, pos, vel, dt, ch, sh, sp, focus) {
  const E = L._e || (L._e = { sm: 0, du: 0, ex: 0, tr: 0, bad: 0, gear: 1, fire: 0, keys: ['rl', 'rr', 'fl', 'fr'].map((k) => ({ k })) }), lat = Math.abs(v.v || 0), on = !v.out && !v.gone && !v.air && !L.hide && !L.dead && !(v.th > 0), road = on && !v.off && !v.offmap, T = W.track;
  const at = (f, l, h, o) => o.set(v.x + ch * f - sh * l, v.z + h, -(v.y + sh * f + ch * l));
  const rear = !on || sp < 3 ? 0 : v.hb ? Math.min(1, sp / 18) * Math.min(1, lat / (0.3 * sp)) : Math.max(0, Math.min(1, (lat - 2.5) / 6)), bk = !on || sp < 3 ? 0 : (v.brk || 0);
  for (let i = 0; i < 4; i++) { const s = road ? (i < 2 ? Math.max(rear, bk) : bk) : 0, k = E.keys[i]; if (s <= 0.05) { W.skids.cut(k); continue; } at(i < 2 ? -1.25 : 1.25, i & 1 ? -0.87 : 0.87, 0, _a); W.skids.add(k, _a.x, _a.y, _a.z, Math.min(1, 0.35 + s), sp * dt * 2 + 0.5); }
  if (rear > 0.05 && road) { E.sm += rear * Math.min(80, 20 + sp * 1.5) * dt; while (E.sm >= 1) { E.sm--; at(-1.3 + (R() - 0.5) * 0.3, R() < 0.5 ? 0.85 : -0.85, 0.12, _a); puff(B, _a.x, _a.y, _a.z, vel.x * 0.25 + (R() - 0.5) * 1.6, 0.5 + R() * 1.3, vel.z * 0.25 + (R() - 0.5) * 1.6, S * 0.8, S * (1.5 + ((R() * 3) | 0) * 0.5), 0.42 + R() * 0.2, 0.4 + R() * 0.5); } }
  if (on && !road && sp > 3) { // 흙·모래·눈·풀: 땅 색 네모가 바퀴 뒤로
    const c = T.desert ? [0.42, 0.17, 0.075] : T.winter ? [0.82, 0.88, 0.97] : T.edge ? (R() < 0.5 ? [0.1, 0.2, 0.05] : [0.24, 0.17, 0.1]) : [0.6, 0.5, 0.33]; E.du += Math.min(60, 8 + sp * 1.3) * dt; let wet = false; if (v.wc) for (const w of v.wc) if (w && w.kind === 3) wet = true;
    if (wet) W._offFx(L, v, pos, vel, dt); else while (E.du >= 1) { E.du--; const f = R() < 0.7, big = R() < 0.4; at(f ? -1.4 : 1.2, R() < 0.5 ? 0.85 : -0.85, 0.1, _a); if (big) puff(B, _a.x, _a.y, _a.z, vel.x * 0.3 + (R() - 0.5) * 1.4, 0.5 + R(), vel.z * 0.3 + (R() - 0.5) * 1.4, S * 0.8, S * (1.5 + ((R() * 3) | 0) * 0.5), 0, 0.45 + R() * 0.5, c); else B.add(SPARK, _a.x, _a.y, _a.z, vel.x * (0.2 + R() * 0.3) + (R() - 0.5) * 3, 1.5 + R() * 3.4, vel.z * (0.2 + R() * 0.3) + (R() - 0.5) * 3, S, c, 0.5 + R() * 0.4, { s1: S * 0.5, side: 0.9, gy: pos.y }); }
  } else if (v.offmap) W._offFx(L, v, pos, vel, dt);
  // 배기: 변속 때 톡, 출발 부스트·글리치 뒤엔 네모 불꽃
  const gas = v.inGas || 0, gear = v.gear || 1; if (on && gear > E.gear && gear >= 2 && sp > 8) { for (let i = 0; i < 5; i++) flame(B, at(-2.2, (i & 1 ? 0.18 : -0.18), 0.2, _a), vel, ch, sh, 1); if (focus) W.sounds.push({ k: 'bit-shift', x: v.x, y: v.y, gain: 0.5, rate: 0.9 + gear * 0.07 }); } E.gear = gear;
  if (on && v.boost) { E.ex += 70 * dt; while (E.ex >= 1) { E.ex--; flame(B, at(-2.2, R() < 0.5 ? 0.18 : -0.18, 0.2, _a), vel, ch, sh, 1.3); } } else if (on && gas > 0.4 && sp < 16) { E.ex += 9 * dt; while (E.ex >= 1) { E.ex--; at(-2.25, R() < 0.5 ? 0.18 : -0.18, 0.2, _a); puff(B, _a.x, _a.y, _a.z, vel.x * 0.6 - ch * 1.2, 0.3 + R() * 0.4, vel.z * 0.6 + sh * 1.2, S * 0.75, S * 1.5, 0.5, 0.35 + R() * 0.2); } }
  // 빛 꼬리: 뒷등 자리에 빨간 네모를 일정한 간격으로 남김
  const TR = BIT_FX.trail; if (on && sp > TR.v) { E.tr += sp * dt; const k = Math.min(1, (sp - TR.v) / 22); while (E.tr >= TR.gap) { E.tr -= TR.gap; for (const l of [0.56, -0.56]) { at(-2.3 - E.tr, l, 0.5, _a); B.add(SPARK, _a.x, _a.y, _a.z, vel.x * 0.12, 0, vel.z * 0.12, S * (focus ? 0.85 : 1.15), [1, 0.05, 0.04], TR.life * (0.6 + 0.6 * k), { glow: 1.6 * k + 0.5, s1: S * 0.3, side: 0, gy: -1e9 }); } } }
  // 고장 연기 · 부서진 뼈대의 불
  const lv = Math.max(v.dmg.smoke, v.pen ? 2 : 0); if (lv > 0 && !v.gone) { E.bad += [0, 8, 18, 34][lv] * dt + (lv < 3 ? Math.min(0.4, sp * 0.006) : 0); const g = [0, 0.62, 0.34, 0.07][lv]; while (E.bad >= 1) { E.bad--; at(L.dead ? -0.4 + R() * 1.4 : 1.3, (R() - 0.5) * 0.9, 0.75, _a); puff(B, _a.x, _a.y, _a.z, vel.x * 0.2 + (R() - 0.5) * 0.6, 1.1 + R() * 1.2, vel.z * 0.2 + (R() - 0.5) * 0.6, S * 0.8, S * (1.3 + ((R() * (1 + lv)) | 0) * 0.5), g * 0.7, 0.6 + R() * 0.8); } }
  if (L.dead && W.t - L.boomT < 4 && !v.gone) { E.fire += 26 * dt; while (E.fire >= 1) { E.fire--; at((R() - 0.5) * 2.2, (R() - 0.5) * 1.1, 0.4, _a); B.add(SPARK, _a.x, _a.y, _a.z, vel.x * 0.3 + (R() - 0.5) * 0.5, 1.2 + R() * 1.6, vel.z * 0.3 + (R() - 0.5) * 0.5, S * (0.7 + 0.5 * ((R() * 2) | 0)), FIRE[(R() * 3) | 0], 0.3 + R() * 0.35, { glow: 2.4, s1: S * 0.4, side: -0.05, gy: -1e9 }); } }
}
function flame(B, p, vel, ch, sh, k) { const o = 2 + R() * 3; B.add(SPARK, p.x, p.y, p.z, vel.x * 0.94 - ch * o + (R() - 0.5), 0.2 + R() * 0.6, vel.z * 0.94 + sh * o + (R() - 0.5), S * (0.8 + 0.6 * R()) * k, FIRE[(R() * 3) | 0], 0.1 + R() * 0.1, { glow: 3.2, s1: S * 0.3, side: 0, gy: -1e9 }); }
