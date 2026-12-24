// '배터리 과충전' 그림 (RC카 필살기 — 사용자가 고른 것: 시속 400km 폭주 · 스치는 차 감전 · 마지막에 배터리 폭발)
//   충전: 배터리가 부풀어 뚜껑이 들리고(js/ult/pack.js) 차 몸을 타고 전기가 기어 다님 → 폭주: 길과 가드레일로 번개가 튀고(바닥에 닿은 끝은 그 자리에 남아 뒤로 늘어나다 끊어짐), 지나간 길에 나뭇가지 모양으로 지진 자국
//   → 스친 차로 굵은 번개가 건너뛰고 그 차 몸에도 전기가 남음 → 부푼 배터리가 튀어나와 터짐 (불덩이는 오토바이 필살기의 js/ult/boom.js 를 같이 씀)
//   보기의 th(켠 뒤 초)와 자리만 보고 그림 → 남의 것·리플레이도 같은 모습
import * as THREE from 'three';
import { VOLT, voltK, packAt } from './volt.js';
import { along } from './classic.js';
import { Arcs, Pool, Burns } from './arcs.js';
import { Cell } from './pack.js';

const V = THREE.Vector3, R = Math.random, rnd = (a, b) => a + R() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2, D2R = Math.PI / 180;
const _a = new V(), _b = new V(), _c = new V(), _vel = new V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), P = {}, Q = {}, O = {}, UP = new V(0, 1, 0);
const gapTo = (L, a, b) => { const d = a - b; return d - Math.round(d / L) * L; };
const sOf = (v, T) => { const i = v.hint >= 0 ? Math.min(T.count - 1, Math.round(v.hint)) : 0; return T.s[i] + (v.x - T.x[i]) * T.tx[i] + (v.y - T.y[i]) * T.ty[i]; };
// 차에서 전기가 나오는 자리 (차 좌표): 바퀴 넷 · 날개 양 끝 · 앞 범퍼 양 끝 · 뚜껑 · 배터리
const TIPS = [[-0.29, 0.13, -0.35], [0.29, 0.13, -0.35], [-0.29, 0.13, 0.30], [0.29, 0.13, 0.30], [-0.23, 0.33, 0.44], [0.23, 0.33, 0.44], [-0.2, 0.09, -0.47], [0.2, 0.09, -0.47], [0, 0.36, 0.22], [0, 0.24, 0.05]];
const BODY = { rc: [0.3, 0.32, 0.45], runner: [0.25, 1.5, 0.2], bike: [0.3, 1.1, 0.8], horse: [0.35, 1.7, 1.0], sled: [0.5, 1.1, 1.2], car: [0.95, 1.15, 2.1] }; // 전기가 남는 몸 크기 (옆 · 높이 · 앞뒤) m
const bodyOf = (g) => BODY[g.rc ? 'rc' : g.runner ? 'runner' : g.bike ? 'bike' : g.horse ? 'horse' : g.sled ? 'sled' : 'car'];

// ---------- 카메라 ----------
export const VCAM = {
  charge: { back: -1.35, up: -0.60, pitch: 0.09, fov: -12 }, // 충전하는 동안: 낮게 다가감
  run: { back: 0.15, up: -0.34, pitch: 0.05, fov: 15 }, lag: 2.1, // 폭주: 낮고 넓게 · 튀어 나가는 순간 뒤로 처지는 m
  front: { from: 0.05, to: 0.34, near: 2.7, far: 5.4, side: 1.15, up: 0.56, look: 1.0, fov: 84 }, // 배터리가 튀어나오면 차 앞으로 넘어가 폭발을 등지고 빠져나오는 모습을 봄 (끝나기 to초 전에 원래 자리로)
};

export class SurgeView {
  constructor(scene, tier = 'high', eject = null) {
    this.scene = scene; this.low = tier === 'low' || tier === 'min'; this.k = this.low ? 0.55 : tier === 'mid' ? 0.8 : 1; this.eject = eject; this.arcs = new Arcs(scene, this.low ? 56 : 104); this.burns = new Burns(scene, this.low); this.pools = []; this.cells = []; this.cars = new Map(); this.kick = 0; this.near = 0; this.rush = 0; this._w = 0; this.time = 0; // near·rush: 가까운 RC카의 전기·폭주 세기 0~1 (소리)
  }
  get meshes() { return [this.arcs.mesh, this.burns.mesh, ...this.pools.map((p) => p.mesh), ...this.cells.map((c) => c.g)]; }
  set warm(n) { this._w = n; this.arcs.warm = this.burns.warm = n; } get warm() { return this._w; }
  clear() { this.arcs.clear(); this.burns.clear(); for (const E of this.cars.values()) this._drop(E); this.cars.clear(); this.kick = this.near = this.rush = 0; }
  _drop(E) { if (E.pool) { E.pool.use = false; E.pool.mesh.visible = false; E.pool = null; } if (E.cell) { E.cell.use = false; E.cell.g.visible = false; E.cell = null; } if (E.g && E.g.mat) E.g.mat.userData.zap.value.w = 0; }
  _pool() { let p = this.pools.find((q) => !q.use); if (!p) { p = new Pool(this.scene); this.pools.push(p); } p.use = true; return p; }
  _cell() { let c = this.cells.find((q) => !q.use); if (!c) { c = new Cell(); this.scene.add(c.g); this.cells.push(c); } c.use = true; return c; }

  // list = [[그림, 보기]] (js/scene.js), W = js/env/wreck.js, expo = 지금 화면 노출
  update(list, dt, W, expo = 0.387) {
    const T = W.track; this.time += dt; this.kick = Math.max(0, this.kick - dt * 2.6); let nr = 0, rs = 0; const gain = (this.gain = clamp((0.387 / Math.max(0.05, expo)) ** 0.9, 0.12, 1.3)); this.dark = clamp(expo / 0.387, 0.7, 5);
    if (this._w > 0) { this._w--; if (!this.pools.length) this.pools.push(new Pool(this.scene)); if (!this.cells.length) { const c = new Cell(); this.scene.add(c.g); this.cells.push(c); } const p = this.pools[0], c = this.cells[0], on = this._w > 0; if (!p.use) { p.mesh.visible = on; p.K.x = 0; } if (!c.use) { c.g.visible = on; c.g.scale.setScalar(1e-4); c.g.position.set(W.eye.x, W.eye.y - 3, W.eye.z); } }
    list.forEach(([g, v], j) => {
      const th = g && v && g.rc && !v.gone && T && T.length ? v.th || 0 : 0; let E = this.cars.get(j); if (!(th > 0)) { if (E) { this._drop(E); this.cars.delete(j); } return; }
      if (!E || E.g !== g || th < E.th - 0.5) { if (E) this._drop(E); this.cars.set(j, (E = { g, th: th > 0.4 ? th : 0, body: 0, road: 0, rail: 0, sp: 0, trail: 0, tick: 0, fl: 1, hit: new Map(), vic: new Map(), pool: this._pool(), foot: [0, 0, 0], pk: null, cell: null, bang: th > VOLT.run + VOLT.fuse, s: 0 })); }
      this._one(E, g, v, th, j, list, dt, W, T); E.th = th; const q = clamp(1.25 - Math.hypot(v.x - W.view.x, v.y + W.view.z) / 90, 0, 1); nr = Math.max(nr, q * voltK(th)); if (th > VOLT.charge && th < VOLT.run) rs = Math.max(rs, q * clamp((v.u || 0) / VOLT.top, 0.3, 1));
    });
    this.near = nr; this.rush = rs; this.arcs.update(dt, gain); this.burns.update(dt, gain);
  }
  _snd(W, k, v, gain = 1, rate = 1, o = null) { W.sounds.push({ k, x: v.x, y: v.y, gain, rate, ...o }); }

  _one(E, g, v, th, j, list, dt, W, T) {
    const O2 = VOLT, K = voltK(th), run = th >= O2.charge && th < O2.run, u = v.u || 0, s = sOf(v, T), d = v.d || 0, far = Math.hypot(v.x - W.view.x, v.y + W.view.z) > 230, was = E.th, k = this.k, over = (t) => was < t && th >= t; g.updateMatrixWorld(true); const M = g.matrixWorld, loc = (p) => (o) => o.set(p[0], p[1], p[2]).applyMatrix4(M), q = along(T, s, P), vel = _vel.set(q.tx * u, 0, -q.ty * u); E.s = s;
    if (was < 0.02) this._snd(W, 'volt-charge', v); if (over(O2.charge)) { this._snd(W, 'volt-go', v); if (!far) this._go(E, v, s, d, u, vel, W, T, loc); } if (over(O2.run)) { this._snd(W, 'volt-pop', v); E.pk = { s, d, u: Math.max(20, u * 0.9), dd: 0 }; }
    // 배터리가 이미 나가 있던 채로 처음 봄 (끼어든 리플레이): 자리만 어림
    if (!E.pk && th >= O2.run && !E.bang) E.pk = { s: s - u * (th - O2.run), d, u: Math.max(20, u), dd: 0 };
    if (E.pk && !E.bang) this._pack(E, th - O2.run, dt, W, T, far); if (!E.bang && th >= O2.run + O2.fuse) { E.bang = true; this._bang(E, v, th, j, list, W, T, far); }
    if (far) { E.pool.mesh.visible = false; if (g.mat) g.mat.userData.zap.value.w = 0; return; }
    // 깜빡임: 1초에 스무 번쯤 세기와 비추는 쪽이 바뀜
    E.tick -= dt; if (E.tick <= 0) { E.tick = rnd(0.028, 0.07); E.fl = R() < 0.16 ? rnd(0.05, 0.3) : rnd(0.6, 1.25); if (g.mat) { const a = R() * TAU, z = g.mat.userData.zap.value; z.x = Math.cos(a) * 0.8; z.y = Math.sin(a) * 0.6 + 0.2; z.z = 0.45; } }
    if (g.mat) { const z = g.mat.userData.zap.value, C = g.mat.userData.zapC.value; if (th < O2.run + 0.3) { z.w = K * E.fl * 0.85 * this.gain * Math.min(2.2, this.dark); C.setRGB(0.66, 0.78, 1); } // (번개가 비춘 빛)
      if (th >= O2.run) { const n = clamp((this.dark - 1.2) / 1.6, 0, 1), tb = th - O2.run - O2.fuse, fire = tb > 0 ? 1.5 * Math.exp(-tb * 1.6) : 0; if (fire > 0) { z.x = 0.45; z.y = 0.62; z.z = 0.3; C.setRGB(1, 0.62, 0.30); } z.w = Math.max(z.w * (tb > 0 ? 0 : 1), (0.45 + fire) * n * this.gain * 1.6 + fire * 0.35 * this.gain); } } // (밤에는 뒤에서 터지는 불빛이 차를 비춤)
    // 몸을 타고 기어 다니는 전기
    if (K > 0.03) { E.body += dt * (16 + 40 * K) * k; while (E.body >= 1) { E.body -= 1; const a = Math.floor(R() * TIPS.length); let b = Math.floor(R() * TIPS.length); if (b === a) b = (a + 3) % TIPS.length; this.arcs.add({ a: loc(TIPS[a]), b: loc(TIPS[b]), w: rnd(0.0035, 0.0065), k: K * rnd(0.6, 1.2), j: 0.34, br: 1, len: 0.3, life: rnd(0.05, 0.11), re: 0.03 }); } }
    // 바닥으로 튀는 번개: 닿은 자리는 길에 남고 차만 지나감 → 뒤로 늘어나다 끊어짐
    const RX = (T.wallAt ? T.wallAt(q.i) : T.wallHalf) - 0.12; if (K > 0.12) { E.road += dt * (run ? 25 : 16 * K) * k; while (E.road >= 1) { E.road -= 1; this._strike(E, s, d, u, run ? 0.9 + 3.6 * R() ** 2.2 : rnd(0.35, 0.5 + 1.1 * K), run ? rnd(0.055, 0.10) : rnd(0.06, 0.12), rnd(0.006, 0.011), K * rnd(0.7, 1.25), T, loc, RX, W, vel); } }
    // 가드레일로 건너뛰는 굵은 번개
    if (run) { E.rail -= dt; if (E.rail <= 0) { E.rail = rnd(0.14, 0.34) / k; const sd = Math.abs(d) < 1.5 ? (R() < 0.5 ? 1 : -1) : R() < 0.75 ? Math.sign(d) : -Math.sign(d); if (RX - d * sd < 9.5) this._rail(E, s, d, u, sd, RX, T, loc, W, vel); } }
    // 스친 차로 건너뜀 · 맞은 차 몸에 남은 전기
    if (run) this._zaps(E, v, th, j, s, d, list, W, T, loc); for (const [i, V0] of E.vic) { const [og, ov] = list[i] || []; if (!og || !ov || ov.gone || (V0.t += dt) > 1.25) { E.vic.delete(i); continue; } V0.e += dt * 24 * k * (1 - V0.t / 1.3); while (V0.e >= 1) { V0.e -= 1; this._crawl(og, 1 - V0.t / 1.6); } }
    // 길을 비추는 빛 + 지나간 자리에 지진 자국
    const PL = E.pool, L = PL.L; PL.put(T, s, d, Q); PL.K.x = 1.5 * Math.min(3.4, this.dark ** 1.2); L[0].set(0, 0.1, 0.62, K * E.fl * 1.5); E.foot[2] *= Math.exp(-dt * 16); E.foot[1] -= u * dt; L[1].set(E.foot[0], E.foot[1], 0.8, E.foot[2] * E.fl); if (!(K > 0)) PL.mesh.visible = false;
    if (run && dt > 0) { E.trail += u * dt; while (E.trail > 0) { E.trail -= rnd(3.6, 7.5) / k; this.burns.add(T, s - rnd(0.2, 2.2), d + rnd(-0.9, 0.9), rnd(0.8, 1.9), rnd(0.45, 0.95), Q); } }
    // 바닥을 긁는 불꽃
    if (dt > 0 && run) { const fx = W.fx.main; E.sp += dt * 52 * k; while (E.sp >= 1) { E.sp -= 1; const t = TIPS[Math.floor(R() * 4)], h = R(), f = R() * dt, w = rnd(0.35, 0.85); _a.set(t[0], 0.03, t[2]).applyMatrix4(M); fx.spark.emit(_a.x - vel.x * f, _a.y, _a.z - vel.z * f, vel.x * w + rnd(-3.5, 3.5), rnd(0.5, 3.2), vel.z * w + rnd(-3.5, 3.5), rnd(0.10, 0.32), rnd(0.008, 0.016), 0.004, 13 + 8 * h, 13 + 7 * h, 18, 1, 1, q.z); } }
  }
  // 길 위의 한 점으로 튀는 번개 하나 (r: 옆으로 m, life 초)
  _strike(E, s, d, u, r, life, w, k, T, loc, RX, W, vel) {
    const a = R() * TAU, side = Math.cos(a) * r, lead = u * life * rnd(0.25, 0.75) + Math.sin(a) * r * 0.7, d1 = clamp(d + side, -RX, RX), q = along(T, s + lead, Q); if (T.gap && T.inGap(s + lead)) return; const x = q.x - q.ty * d1, z = -(q.y + q.tx * d1), y = q.z, t = TIPS[side < 0 ? (R() < 0.5 ? 1 : 3) : R() < 0.5 ? 0 : 2]; _b.set(x, y + 0.02, z);
    this.arcs.add({ a: loc(R() < 0.75 ? t : TIPS[4 + Math.floor(R() * 5)]), b: _b, w, k, j: 0.22, br: r > 1.6 ? 3 : 1, len: 0.4, life, re: 0.034, y: [P.z, y] }); if (R() < 0.5) { E.foot[0] = -(d1 - d); E.foot[1] = lead; E.foot[2] = k * 1.6; }
    if (r > 1.4 && R() < 0.6 * this.k) this.burns.add(T, s + lead, d1, rnd(0.35, 0.8), 0.9, O); if (R() < 0.6) this._spit(x, y + 0.03, z, 3, vel, W, y);
  }
  _rail(E, s, d, u, sd, RX, T, loc, W, vel) {
    const life = rnd(0.08, 0.14), lead = u * life * rnd(0.35, 0.7), d1 = sd * RX, q = along(T, s + lead, Q); if (T.gap && T.inGap(s + lead)) return; const x = q.x - q.ty * d1, z = -(q.y + q.tx * d1), y = q.z + rnd(0.45, 0.75); _b.set(x, y, z); this.arcs.add({ a: loc(TIPS[sd > 0 ? 4 : 5]), b: _b, w: rnd(0.012, 0.019), k: rnd(0.9, 1.4), j: 0.17, br: 3, len: 0.3, life, re: 0.036, y: [P.z, q.z] });
    E.foot[0] = -(d1 - d) * 0.8; E.foot[1] = lead; E.foot[2] = 2.4; this._spit(x, y, z, 9, vel, W, q.z);
  }
  // 닿은 자리에서 튀는 불꽃
  _spit(x, y, z, n, vel, W, y0) { const fx = W.fx.main; for (let i = 0; i < n * this.k; i++) { const h = R(); fx.spark.emit(x, y, z, vel.x * rnd(0, 0.25) + rnd(-4, 4), rnd(0.8, 5), vel.z * rnd(0, 0.25) + rnd(-4, 4), rnd(0.15, 0.45), rnd(0.012, 0.024), 0.004, 14 + 8 * h, 13 + 8 * h, 17 + 3 * h, 1, 1, y0); } }
  // 차 몸 위의 두 점 사이로 기는 전기
  _crawl(og, k) { const B = bodyOf(og), pt = () => { const p = [rnd(-1, 1) * B[0], rnd(0.12, 1) * B[1], rnd(-1, 1) * B[2]], f = Math.floor(R() * 3); if (f === 0) p[0] = Math.sign(p[0]) * B[0]; else if (f === 1) p[2] = Math.sign(p[2]) * B[2]; else p[1] = B[1]; return p; }, a = pt(), b = pt(), at = (p) => (o) => o.set(p[0], p[1], p[2]).applyMatrix4(og.matrixWorld); this.arcs.add({ a: at(a), b: at(b), w: rnd(0.006, 0.011), k: k * rnd(0.6, 1.1), j: 0.3, br: 2, len: 0.35, life: rnd(0.05, 0.12), re: 0.035 }); }
  _zaps(E, v, th, j, s, d, list, W, T, loc) {
    const Z = VOLT.zap, L = T.length; for (let i = 0; i < list.length; i++) {
      const [og, o] = list[i] || []; if (i === j || !og || !o || o.gone || o.robot || o.big || (o.dmg && o.dmg.dead) || (o.th > 0 && og.rc) || th - (E.hit.get(i) ?? -9) < Z.again) continue; const B = bodyOf(og); if (Math.abs(gapTo(L, sOf(o, T), s)) > Z.s + B[2] || Math.abs((o.d || 0) - d) > Z.d || Math.abs(o.z - v.z) > 3) continue;
      E.hit.set(i, th); E.vic.set(i, { t: 0, e: 6 }); og.updateMatrixWorld(true); this._snd(W, 'volt-zap', o, 1, rnd(0.92, 1.08)); const at = (p) => (e) => e.set(p[0], p[1], p[2]).applyMatrix4(og.matrixWorld); for (let n = 0; n < 4; n++) this.arcs.add({ a: loc(TIPS[4 + n]), b: at([rnd(-0.7, 0.7) * B[0], rnd(0.3, 0.9) * B[1], rnd(-0.6, 0.6) * B[2]]), w: n ? 0.016 : 0.030, k: n ? 1.2 : 1.7, j: 0.2, br: 3, len: 0.42, life: rnd(0.2, 0.34), re: 0.04 });
      const c = _c.set(0, B[1] * 0.6, 0).applyMatrix4(og.matrixWorld); this._spit(c.x, c.y, c.z, 34, _a.set(Math.cos(o.heading) * (o.u || 0) * 2.4, 0, -Math.sin(o.heading) * (o.u || 0) * 2.4), W, o.z); E.foot[0] = -((o.d || 0) - d); E.foot[1] = gapTo(L, sOf(o, T), s); E.foot[2] = 4; this.kick = Math.max(this.kick, clamp(0.5 - Math.hypot(o.x - W.view.x, o.y + W.view.z) / 120, 0, 0.42));
    }
  }
  // 튀어 나가는 순간: 둘레로 뻗는 번개 + 크게 지진 자국 + 타이어 연기
  _go(E, v, s, d, u, vel, W, T, loc) {
    const RX = (T.wallAt ? T.wallAt(P.i) : T.wallHalf) - 0.12, n = Math.round(12 * this.k), fx = W.fx.main, y0 = P.z; for (let i = 0; i < n; i++) { const a = ((i + R() * 0.7) / n) * TAU, r = rnd(2.2, 6.4), d1 = clamp(d + Math.cos(a) * r, -RX, RX), q = along(T, s + Math.sin(a) * r + 1.5, Q); _b.set(q.x - q.ty * d1, q.z + 0.02, -(q.y + q.tx * d1)); this.arcs.add({ a: loc(TIPS[i % 4]), b: _b, w: rnd(0.010, 0.018), k: rnd(0.8, 1.3), j: 0.2, br: 3, life: rnd(0.12, 0.24), re: 0.04, y: [y0, q.z] }); }
    this.burns.add(T, s, d, 3.4, 1, Q); this.burns.add(T, s + 0.6, d, 2.1, 1, Q); E.foot = [0, 0, 7]; this.kick = Math.max(this.kick, clamp(0.75 - Math.hypot(v.x - W.view.x, v.y + W.view.z) / 60, 0, 0.7)); this._spit(v.x, y0 + 0.08, -v.y, 60, vel, W, y0);
    for (let i = 0; i < 20 * this.k; i++) { const sd = i % 2 ? 1 : -1, z = rnd(0.7, 1.5), o = rnd(2, 8), g0 = rnd(0.42, 0.55); fx.smoke.emit(v.x - q0(T, sd, 0.3, 'x'), y0 + 0.2 + z * 0.22, -v.y - q0(T, sd, 0.3, 'z'), vel.x * rnd(0.05, 0.4) - P.ty * sd * o, rnd(0.2, 1.1), vel.z * rnd(0.05, 0.4) - P.tx * sd * o, rnd(0.35, 0.8), 0.2, z, g0, g0, g0 * 1.05, 0.055, 0.01); }
  }
  // 튀어나온 배터리: 부풀며 돌고, 옆구리에서 흰 연기와 불꽃이 샘
  _pack(E, t, dt, W, T, far) {
    if (!E.cell) { E.cell = this._cell(); E.cell.g.scale.setScalar(1); E.cell.g.visible = !far; E.jet = [0, 1, 2].map(() => new V(rnd(-1, 1), rnd(-0.3, 0.5), rnd(-1, 1)).normalize()); E.je = 0; if (!far) this._spit(E.g.position.x, E.g.position.y + 0.3, E.g.position.z, 30, _vel, W, P.z); }
    const p = packAt(E.pk, Math.min(t, VOLT.fuse), O), q = along(T, p.s, Q), k = clamp(t / VOLT.fuse, 0, 1), c = E.cell, x = q.x - q.ty * p.d, z = -(q.y + q.tx * p.d), y = q.z + p.h; c.shape(1 + k ** 1.5); c.hot(0.35 + 0.75 * k); c.g.position.set(x, y, z); c.g.rotation.set(-3.4 * t, q.h - Math.PI / 2 + 1.6 * t, 0.8 * t, 'YXZ'); c.g.visible = !far && t < VOLT.fuse; if (far || !(dt > 0) || t >= VOLT.fuse) return;
    const fx = W.fx.main, vx = q.tx * E.pk.u * 0.8, vz = -q.ty * E.pk.u * 0.8; E.je += dt * 150 * this.k; while (E.je >= 1) { E.je -= 1; const J = _a.copy(E.jet[Math.floor(R() * 3)]).applyQuaternion(c.g.quaternion), o = rnd(5, 11), r = 0.14 * (1 + k), f = R() * dt, g0 = rnd(0.7, 0.9); fx.smoke.emit(x + J.x * r - vx * f, y + J.y * r, z + J.z * r - vz * f, vx + J.x * o, J.y * o + 0.8, vz + J.z * o, rnd(0.3, 0.7), 0.09, rnd(0.5, 1.1), g0, g0, g0, 0.20, 0); if (R() < 0.45) fx.flame.emit(x + J.x * r, y + J.y * r, z + J.z * r, vx + J.x * o, J.y * o, vz + J.z * o, rnd(0.08, 0.18), 0.20, 0.10, 3.4, 3.1, 2.8, 0.9, 0); }
    E.body += dt * 46 * this.k; while (E.body >= 1) { E.body -= 1; const a = R() * TAU, r = rnd(0.6, 2.6), g1 = along(T, p.s + Math.sin(a) * r, O); _b.set(g1.x - g1.ty * (E.pk.d + Math.cos(a) * r), g1.z + 0.02, -(g1.y + g1.tx * (E.pk.d + Math.cos(a) * r))); const at = c.g.position; this.arcs.add({ a: (o) => o.copy(at), b: _b, w: rnd(0.008, 0.015), k: 0.6 + k, j: 0.26, br: 2, life: rnd(0.05, 0.1), re: 0.03 }); }
  }
  // 터짐: 불덩이 + 사방으로 뻗는 번개 + 흰 연기
  _bang(E, v, th, j, list, W, T, far) {
    const p = packAt(E.pk || { s: E.s, d: v.d || 0, u: v.u || 20, dd: 0 }, VOLT.fuse, O), q = along(T, p.s, Q), x = q.x - q.ty * p.d, z = -(q.y + q.tx * p.d), y0 = q.z, s0 = p.s, d0 = p.d, k = this.k; if (E.cell) { E.cell.use = false; E.cell.g.visible = false; E.cell = null; } this._snd(W, 'eject-boom', { x, y: -z }, 1, 1.12, { far: 320, hear: 70 }); this._snd(W, 'volt-zap', { x, y: -z }, 1, 0.55, { far: 200 }); this.kick = Math.max(this.kick, clamp(1.1 - Math.hypot(x - W.view.x, z - W.view.z) / 120, 0, 1)); if (far) return;
    _vel.set(q.tx * (v.u || 0) * 0.34, 0, -q.ty * (v.u || 0) * 0.34); if (this.eject) this.eject.boom.fire(_a.set(x, y0, z), _vel, W, 1.12, 0.34);
    const RX = (T.wallAt ? T.wallAt(q.i) : T.wallHalf) - 0.12, n = Math.round(24 * k), src = new V(x, y0 + 1.1, z); for (let i = 0; i < n; i++) { const a = ((i + R() * 0.8) / n) * TAU, r = rnd(6, 19), d1 = clamp(d0 + Math.cos(a) * r, -RX, RX), g1 = along(T, s0 + Math.sin(a) * r, O); _b.set(g1.x - g1.ty * d1, g1.z + (Math.abs(d1) >= RX - 0.01 ? 0.6 : 0.02), -(g1.y + g1.tx * d1)); this.arcs.add({ a: src, b: _b, w: rnd(0.02, 0.045), k: rnd(1.1, 1.9), j: 0.19, br: 3, life: rnd(0.16, 0.42), re: 0.045, y: [y0, g1.z] }); }
    this.burns.add(T, s0, d0, 6.2, 1, O); this.burns.add(T, s0, d0, 4.4, 1, O); for (let i = 0; i < 9 * k; i++) { const a = R() * TAU, r = rnd(4, 13); this.burns.add(T, s0 + Math.sin(a) * r, clamp(d0 + Math.cos(a) * r, -RX, RX), rnd(0.8, 2), 0.9, O); }
    const fx = W.fx.main; for (let i = 0; i < 26 * k; i++) { const a = R() * TAU, o = rnd(5, 17), z1 = rnd(1.6, 3.6), g0 = rnd(0.62, 0.8); fx.smoke.emit(x + Math.cos(a) * 0.8, y0 + 0.9, z + Math.sin(a) * 0.8, _vel.x + Math.cos(a) * o, rnd(1.5, 7), _vel.z + Math.sin(a) * o, rnd(0.8, 1.8), 0.5, z1, g0, g0, g0, 0.13, 0.05); }
    for (let i = 0; i < list.length; i++) { const [og, o] = list[i] || []; if (i === j || !og || !o || o.gone) continue; if (Math.hypot(o.x - x, o.y + z) < VOLT.r) { E.vic.set(i, { t: 0, e: 5 }); og.updateMatrixWorld(true); const B = bodyOf(og); this.arcs.add({ a: src, b: (e) => e.set(0, B[1] * 0.6, 0).applyMatrix4(og.matrixWorld), w: 0.03, k: 1.6, j: 0.16, br: 3, life: rnd(0.2, 0.34), re: 0.045 }); } }
  }
  // 땅울림 (화면 떨림): 폭주하는 동안 잔잔하게
  get shake() { return Math.max(this.kick, this.rush * 0.24); }

  // ---------- 카메라 (js/scene.js, 화면마다) ----------
  // 평소 뒤 카메라에 얹음: 충전 = 낮게 다가감, 튀어 나감 = 뒤처졌다 따라붙음, 폭주 = 낮고 넓게. 배터리가 튀어나오면 차 앞으로 자리를 바꿔 폭발을 봄. 돌려줌: 앞에서 보는 중 1
  cam(w, g, v, dt) {
    const Z = w._vlt || (w._vlt = { b: 0, u: 0, p: 0, f: 0, s: 1, on: false }), T = w.track, th = g && v ? v.th || 0 : 0, C = VCAM, V0 = VOLT, live = th > 0 && T && T.length; if (!live && Math.abs(Z.f) + Math.abs(Z.u) + Math.abs(Z.b) < 0.004) { Z.b = Z.u = Z.p = Z.f = 0; Z.on = false; return 0; }
    const F = C.front; if (live && th > V0.run + F.from && th < V0.dur - F.to) { this._front(w, g, v, th, Z, T); return 1; } if (Z.on) { Z.on = false; Z.b = Z.u = Z.p = Z.f = 0; }
    const c = live && th < V0.charge ? sm(th / 0.55) : 0, r = live && th >= V0.charge && th < V0.run + F.from ? 1 : 0, t1 = th - V0.charge, lag = r ? C.lag * Math.exp(-t1 * 3.4) * sm(t1 / 0.16) : 0, e = 1 - Math.exp(-dt * (r ? 7 : 5)), to = (k) => C.charge[k] * c + C.run[k] * r;
    Z.b += (to('back') - Z.b) * e; Z.u += (to('up') - Z.u) * e; Z.p += (to('pitch') - Z.p) * e; Z.f += (to('fov') - Z.f) * e; w.cam.position.z += Z.b + lag; w.cam.position.y += Z.u + lag * 0.16; w.cam.rotation.x += Z.p;
    if (Math.abs(Z.f) > 0.05) { const h0 = w._hNow > 0 ? w._hNow : 90; w._applyFov(h0 + Z.f, 92); w._hNow = -1; const hz = w.post.haze.uniforms; hz.uBlur.value *= 1 - 0.5 * Math.max(r, clamp(Z.f / C.run.fov, 0, 1)); } return 0; // (흐림이 길면 가는 번개가 빗살로 갈라져 보임)
  }
  _front(w, g, v, th, Z, T) {
    const F = VCAM.front, V0 = VOLT, k = clamp((th - V0.run - F.from) / (V0.dur - F.to - V0.run - F.from), 0, 1), s = sOf(v, T), d = v.d || 0; if (!Z.on) { Z.on = true; Z.s = d > T.wallHalf - 2.4 ? -1 : 1; } // (차가 화면 왼쪽, 터지는 자리가 그 오른쪽 — 오른쪽 아래 속도계에 안 가리게)
    const q = along(T, s + mix(F.near, F.far, sm(k)), P), d1 = clamp(d + Z.s * F.side, 1 - T.wallHalf, T.wallHalf - 1); _b.set(q.x - q.ty * d1, q.z + F.up + 0.35 * k, -(q.y + q.tx * d1)); const c = along(T, s - 1.5, Q); _c.set(c.x - c.ty * d, v.z + F.look, -(c.y + c.tx * d)); _q.setFromRotationMatrix(_m.lookAt(_b, _c, UP));
    w.car.updateMatrixWorld(true); w.cam.quaternion.copy(w.car.getWorldQuaternion(_q2).invert().multiply(_q)); w.cam.position.copy(w.car.worldToLocal(_b)); w._camLift = 0; const as = w.camera.aspect || 1.7, vf = as < 1.25 ? 66 : 54, HF = (2 * Math.atan(Math.tan((vf * D2R) / 2) * as)) / D2R; w._applyFov(HF, 100); w._hNow = -1; const hz = w.post.haze.uniforms; hz.uBlur.value *= 0.15;
  }
}
// 길의 옆쪽으로 m만큼 (sd ±1)
function q0(T, sd, m, k) { return k === 'x' ? P.ty * sd * m : P.tx * sd * m; }
