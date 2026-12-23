// 도시: 차에 치인 길가 물건이 통째로 날아가 구르다 누움, 네온 나무는 쓰러짐 (v0.196 — 예전엔 물건이 사라지고 판때기 조각만 남았음)
//   물건 하나 = 상자 한 덩이의 물리 (모서리마다 바닥에 튕기고 끌림, 기둥과 난간에도 튕김). 다시 치면 또 날아감
import * as THREE from 'three';
import { PROPS } from './cityplan.js';
import { LEDC } from './citygeo.js';

const R = Math.random, TAU = Math.PI * 2, rnd = (a, b) => a + (b - a) * R();
// 전부 임시값. k 차 속도의 몇 배로 · up 위로 초속 m · w 도는 초속 rad · e 튀는 정도 · mu 바닥에 끌림 · 떨어지는 것: glass 유리 · goods 물건 · paper 종이 · wood 판자 · spark 불꽃
const KIND = {
  cone: { k: 1.1, up: 3.4, w: 10, e: 0.42, mu: 0.45 }, trash: { k: 0.8, up: 2.2, w: 6, e: 0.1, mu: 0.8, paper: 9, goods: 7 }, crate: { k: 0.9, up: 2.6, w: 7, e: 0.25, mu: 0.6, wood: 7, goods: 6 }, barrel: { k: 0.95, up: 2.2, w: 7, e: 0.32, mu: 0.4, spark: 12 },
  kiosk: { k: 0.75, up: 1.8, w: 4, e: 0.2, mu: 0.6, glass: 14, spark: 40 }, stall: { k: 0.5, up: 1.6, w: 1.8, e: 0.12, mu: 0.75, wood: 14, goods: 24, paper: 8, spark: 24 }, vending: { k: 0.6, up: 1.3, w: 2.6, e: 0.14, mu: 0.6, glass: 30, goods: 34, spark: 60 },
};
const TREE = { t: 1.15, a: 1.47 }; // 네온 나무가 쓰러지는 초, 눕는 각
const G = 9.81, UP = new THREE.Vector3(0, 1, 0);

export class CityProps {
  // brk: 조각·가루 (js/env/citybreak.js) · ground: 땅 (js/terrain.js makeGround)
  constructor(towers, track, brk) { this.T = towers; this.tr = track; this.brk = brk; this.L = []; this.g = {}; this.q = {}; this.near = []; this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3(); this.M = new THREE.Matrix4(); this.D = new THREE.Quaternion(); }
  // p가 속도 (vx, vy)인 차에 치임 (게임 좌표). side: 차 가운데에서 옆으로 비낀 정도 −1(오른쪽)~1(왼쪽)
  hit(p, vx, vy, side) {
    const M = p.item.mesh, old = this.L.find((o) => o.p === p), K = KIND[p.k], sp = Math.hypot(vx, vy); if (old && old.tree) return;
    let o = old; if (!o) { const m0 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(); M.getMatrixAt(p.item.id, m0); m0.decompose(P, Q, S); o = { p, m0, P, Q, S, t: 0 }; this.L.push(o); this.T.loose(p.item, true); this.T.mark(p, p.k !== 'cone' && p.k !== 'trash'); } // (불 켜진 것은 깜빡거림)
    if (!K) { o.tree = true; o.ax = new THREE.Vector3(vx, 0, -vy).normalize(); o.ax.set(o.ax.z, 0, -o.ax.x); this._burst(p, vx, vy, { glass: 0, goods: 0, spark: 40, neon: 26 }); return; }
    if (!old) { const B = M.getBoundingBoxAt(p.item.L.find((id) => id >= 0), new THREE.Box3()), h = B.getSize(new THREE.Vector3()).multiply(o.S).multiplyScalar(0.5); o.o = B.getCenter(new THREE.Vector3()).multiply(o.S); o.c = o.o.clone().applyQuaternion(o.Q).add(o.P); o.v = new THREE.Vector3(); o.w = new THREE.Vector3(); o.K = K; o.I = ((h.x * h.x + h.y * h.y + h.z * h.z) * 2) / 9; o.hy = h.y; o.r = Math.max(h.x, h.z); // I: 도는 데 드는 힘 (세 축 평균)
      o.pt = p.k === 'cone' ? [[1, -1, 1], [1, -1, -1], [-1, -1, 1], [-1, -1, -1], [0, 1, 0]] : p.k === 'barrel' ? [1, -1].flatMap((y) => Array.from({ length: 8 }, (_, i) => [Math.cos((i * TAU) / 8), y, Math.sin((i * TAU) / 8)])) : [1, -1].flatMap((x) => [1, -1].flatMap((y) => [[x, y, 1], [x, y, -1]])); o.pt = o.pt.map((q) => new THREE.Vector3(...q).multiply(h)); }
    const k = (K.k * rnd(0.85, 1.1) * (old ? 0.8 : 1) * (sp > 26 ? 26 + (sp - 26) * 0.3 : sp)) / (sp || 1), /* (아주 빠르면 조금 덜 — 저 앞으로 사라지지 않게) */ dx = vx / (sp || 1), dy = vy / (sp || 1), s = side * sp * 0.38 * k; o.t = 0; o.still = 0; o.again = 0.3;
    o.v.set(vx * k - dy * s, K.up * rnd(0.7, 1.15) + Math.min(3, sp * 0.05), -(vy * k + dx * s)); // (범퍼에 밀려 앞으로, 비껴 맞은 쪽으로)
    const lift = Math.max(-1, Math.min(1, (0.5 - (o.c.y - p.z)) / o.hy)), w = K.w * Math.min(1.4, 0.35 + sp / 26); o.w.set(-dy * lift * w, 0, -dx * lift * w).addScaledVector(UP, -side * w * 0.6); o.w.x += rnd(-0.25, 0.25) * w; o.w.y += rnd(-0.3, 0.3) * w; o.w.z += rnd(-0.25, 0.25) * w; // 무게 가운데보다 아래를 맞으면 뒤로 넘어가며 돎
    if (!old) this._burst(p, vx, vy, K);
  }
  // 떨어져 나오는 것들
  _burst(p, vx, vy, K) {
    const br = this.brk, k = br.k, t = br.U.uTime.value, S = PROPS[p.k], at = (u, h0, h1) => { const a = R() * TAU, r = S.r * 0.7 * R(); return { x: p.x + Math.cos(a) * r, y: p.z + Math.min(p.h, 2.6) * rnd(h0, h1), z: -(p.y + Math.sin(a) * r), vx: vx * u + Math.cos(a) * rnd(0.5, 3), vy: rnd(0.8, 3.6), vz: -(vy * u + Math.sin(a) * rnd(0.5, 3)), f: p.z }; }, many = (n) => Math.round((n || 0) * k);
    for (let i = 0; i < many(K.glass); i++) { const s = rnd(0.04, 0.24); br.bits.add({ ...at(rnd(0.2, 0.7), 0.35, 0.9), s: [s, s * rnd(0.5, 1), 0.01], c: [0.1, 0.14, 0.2], a: 0.5 }); }
    for (let i = 0; i < many(K.goods); i++) { const c = LEDC[Math.floor(R() * 10)]; br.bits.add({ ...at(rnd(0.3, 0.9), 0.2, 0.8), s: [rnd(0.07, 0.12), rnd(0.07, 0.16), rnd(0.06, 0.1)], c: c.map((q) => 0.05 + q * 0.22), a: 1 }); }
    for (let i = 0; i < many(K.wood); i++) br.bits.add({ ...at(rnd(0.3, 0.9), 0.2, 0.9), s: [rnd(0.3, 0.7), rnd(0.07, 0.14), 0.025], c: [0.07, 0.066, 0.078].map((q) => q * rnd(0.6, 1.5)), a: 1 });
    for (let i = 0; i < many(K.paper); i++) br.bits.add({ ...at(rnd(0.1, 0.5), 0.3, 1), s: [0.2, 0.27, 0.006], c: [0.6, 0.6, 0.62], a: 0.8 });
    for (let i = 0; i < many(K.neon); i++) { const c = LEDC[Math.floor((R() < 0.6 ? p.hue : p.hue2) * 10) % 10], o = at(rnd(0.1, 0.5), 0.2, 1); o.y += rnd(0, 2.4); br.bits.add({ ...o, s: [rnd(0.05, 0.2), 0.04, 0.04], c: c.map((q) => q * 1.5), a: 1 }); }
    for (let i = 0; i < many(K.spark); i++) { const o = at(rnd(0.2, 0.8), 0.2, 0.8); br.dust.add(o.x, o.y, o.z, t + (i % 3) * rnd(0, 0.35), o.vx, o.vy, o.vz, p.z, rnd(0.008, 0.014), 1.2, 1); }
  }
  _floor(o) { const g = this.tr.ground, q = this.tr.closest(o.c.x, -o.c.z, o.i ?? -1, o.c.y, this.q); o.i = q.i; q.px = o.c.x; q.py = -o.c.z; q.bridge = this.tr.bridge[q.i] === 1; q.gapS = null; return g ? g.at(o.c.x, -o.c.z, q, this.g, o.c.y - 0.3).h : o.p.z; }
  // 한 화면: 날아가는 것들 (cars: 다시 치는지 봄)
  step(dt, cars) {
    if (!(dt > 0)) return; for (const o of this.L) { o.t += dt;
      if (o.tree) { if (o.t < TREE.t + 0.9) this._fall(o); continue; }
      if (o.again > 0) o.again -= dt; else for (const c of cars) { if (!c || c.gone || c.sky > 0.4) continue; const dx = o.c.x - c.x, dy = -o.c.z - c.y; if (dx * dx + dy * dy > 26 || o.c.y - o.hy > c.z + 1.1 || o.c.y < c.z - 1) continue; const ch = Math.cos(c.heading), sh = Math.sin(c.heading), f = dx * ch + dy * sh, l = -dx * sh + dy * ch, r = o.r * 0.7; if (Math.abs(f) > c.p.halfLength + r || Math.abs(l) > c.p.halfWidth + r) continue; const vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch; if ((vx - o.v.x) * dx + (vy + o.v.z) * dy < 1.5) continue; this.hit(o.p, vx, vy, Math.max(-1, Math.min(1, l / (c.p.halfWidth + r)))); break; }
      if (o.still > 0.5) continue; const n = Math.max(1, Math.ceil(dt * 90)), h = Math.min(dt, 0.1) / n; for (let i = 0; i < n; i++) this._sub(o, h); const a = this.a.copy(o.o).applyQuaternion(o.Q); o.p.item.mesh.setMatrixAt(o.p.item.id, this.M.compose(this.b.copy(o.c).sub(a), o.Q, o.S)); }
  }
  _sub(o, h) {
    const K = o.K, v = o.v, w = o.w, c = o.c, r = this.a, vp = this.b, x = this.c; v.y -= G * h; v.multiplyScalar(Math.exp(-0.12 * h)); w.multiplyScalar(Math.exp(-0.35 * h)); c.addScaledVector(v, h); const W = w.length(); if (W > 1e-4) o.Q.premultiply(this.D.setFromAxisAngle(x.copy(w).divideScalar(W), W * h)).normalize();
    const f = this._floor(o); let deep = 0, on = 0;
    for (const q of o.pt) { r.copy(q).applyQuaternion(o.Q); const d = f - (c.y + r.y); if (d <= 0) continue; on++; deep = Math.max(deep, d); vp.copy(w).cross(r).add(v); // 닿은 모서리의 속도
      if (vp.y < -2.2 && !o.thud) { o.thud = true; if (this.thud) this.thud(c.x, -c.z, o.p.k); }
      if (vp.y < 0) { const j = (-(1 + (vp.y < -0.8 ? K.e : 0)) * vp.y) / (1 + (r.x * r.x + r.z * r.z) / o.I); v.y += j; w.add(x.copy(r).cross(UP).multiplyScalar(j / o.I)); vp.copy(w).cross(r).add(v); vp.y = 0; const s = vp.length(); if (s > 1e-3) { const jt = Math.min(K.mu * j + 0.004, s / (1 + r.lengthSq() / o.I)); vp.multiplyScalar(-jt / s); v.add(vp); w.add(x.copy(r).cross(vp).divideScalar(o.I)); } } }
    if (on) { c.y += deep * 0.7; w.multiplyScalar(Math.exp(-3.2 * h)); const e = Math.exp(-0.9 * h); v.x *= e; v.z *= e; o.still = v.lengthSq() < 0.09 && w.lengthSq() < 0.4 ? o.still + h : 0; if (o.still > 0) { v.multiplyScalar(Math.exp(-9 * h)); w.multiplyScalar(Math.exp(-9 * h)); } }
    // 기둥(건물 벽)과 난간에 튕김
    const X = c.x, Y = -c.z, tr = this.tr; if (tr.obstacles && v.x * v.x + v.z * v.z > 0.3) for (const b of tr.obstacles.near(X, Y, o.r * 0.8, this.near)) { if (c.y < b.z || c.y > b.z + b.h) continue; const dx = X - b.x, dy = Y - b.y, l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l, vn = v.x * nx - v.z * ny; if (vn < 0) { v.x -= 1.35 * vn * nx; v.z += 1.35 * vn * ny; w.multiplyScalar(0.7); } }
    const q = this.q, ad = Math.abs(q.d), side = ad < tr.wallHalf ? 1 : 2; if (o.side && side !== o.side && c.y - o.hy < q.z + 0.95 && c.y > q.z - 0.5 && !(tr.rails && tr.rails.broken[q.d >= 0 ? 0 : 1][tr.rails.panelAt(q.s)])) { const sg = Math.sign(q.d), vn = (v.x * q.nx - v.z * q.ny) * sg; if (o.side === 1 ? vn > 0 : vn < 0) { v.x -= 1.4 * vn * q.nx * sg; v.z += 1.4 * vn * q.ny * sg; } } else o.side = side;
  }
  // 네온 나무: 밑동에서 꺾여 점점 빠르게 넘어가고, 땅에 닿으며 한 번 들썩
  _fall(o) {
    const u = o.t / TREE.t, a = u < 1 ? TREE.a * u ** 2.4 : TREE.a - 0.07 * Math.abs(Math.sin((u - 1) * 7)) * Math.exp(-(u - 1) * 5), P = o.P; o.p.item.mesh.setMatrixAt(o.p.item.id, this.M.makeTranslation(P.x, P.y, P.z).multiply(new THREE.Matrix4().makeRotationAxis(o.ax, a)).multiply(new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z)).multiply(o.m0));
    if (u >= 1 && !o.land) { o.land = true; if (this.thud) this.thud(P.x + o.p.h * 0.4 * -o.ax.z, -(P.z + o.p.h * 0.4 * o.ax.x), o.p.k); const br = this.brk, p = o.p, t = br.U.uTime.value, dx = -o.ax.z, dz = o.ax.x; for (let i = 0; i < 30 * br.k; i++) { const s = rnd(0.4, 1) * p.h, e = rnd(-1, 1) * p.w * 0.25, x = P.x + dx * s - dz * e, z = P.z + dz * s + dx * e, c = LEDC[Math.floor((R() < 0.6 ? p.hue : p.hue2) * 10) % 10]; br.bits.add({ x, y: p.z + 0.4, z, vx: rnd(-2.4, 2.4), vy: rnd(1, 3.4), vz: rnd(-2.4, 2.4), s: [rnd(0.05, 0.22), 0.04, 0.04], c: c.map((q) => q * 1.4), a: 1, f: p.z }); br.dust.add(x, p.z + 0.3, z, t, rnd(-3, 3), rnd(1, 4), rnd(-3, 3), p.z, 0.012, 1.2, 1); } }
  }
  // 지금 있는 자리 (안 치였으면 처음 자리)
  at(p) { const o = this.L.find((e) => e.p === p); return o && o.c ? { x: o.c.x, y: -o.c.z } : p; }
  // 제자리로 (둘레에 차가 없을 때 cityworld.js가 부름)
  back(p) { const i = this.L.findIndex((o) => o.p === p); if (i < 0) return; p.item.mesh.setMatrixAt(p.item.id, this.L[i].m0); this.T.mark(p, false); this.T.loose(p.item, false); this.L.splice(i, 1); }
  clear() { for (const o of this.L.slice()) this.back(o.p); }
}
