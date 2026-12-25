// 네모 세상 난간: 스테이지마다 다른 울타리 (초원 흰 나무 · 사막 돌담 · 바다 흰 기둥 · 눈산 통나무 · 밤 도시 네온 벽). 판 한 장(4m)이 물건 하나 — 세게 박으면 네모로 흩어짐
//   쓰는 법은 가드레일과 같음 (js/env/railview.js): apply(e) · update(dt) · cull()
import * as THREE from 'three';
import { stageAt } from '../block.js';
import { AIRS } from '../block/air.js';
import { Vox, meshVox } from '../block/vox.js';
import { COL as C } from '../block/models.js';
import { voxGeometry, voxMaterial } from './blockmat.js';

// 판 한 장: x 길이 방향 32칸(4m) · y 위 · z 바깥쪽(+). 한 칸 0.125m
const PANEL = [
  (v) => { for (const x of [0, 16]) v.box(x, 0, 1, x + 1, 8, 2, C.white); for (const y of [3, 6]) v.box(0, y, 0, 31, y + 1, 0, (x) => ((x >> 3) & 1 ? C.white : C.off)); },
  (v) => { for (let k = 0; k < 4; k++) { const h = k & 1 ? 5 : 6; v.box(k * 8, 0, 0, k * 8 + 7, h, 3, (x, y) => (y === h ? C.sand : x % 8 === 7 || y === 2 ? C.sandX : k & 1 ? C.sandD : C.sand)); } },
  (v) => { v.box(0, 0, 0, 31, 2, 2, C.white); for (const x of [0, 8, 16, 24]) v.box(x, 3, 1, x + 1, 7, 1, C.white); v.box(0, 8, 0, 31, 8, 2, C.blue); v.box(0, 5, 1, 31, 5, 1, C.sky); },
  (v) => { for (const x of [0, 16]) { v.box(x, 0, 1, x + 2, 8, 3, C.logD); v.box(x, 9, 1, x + 2, 9, 3, C.snow); } for (const y of [2, 6]) { v.box(0, y, 0, 31, y + 1, 1, (x) => ((x >> 2) % 3 ? C.log : C.logD)); v.box(0, y + 2, 0, 31, y + 2, 1, (x) => (((x * 7) >> 3) % 4 ? C.snow : 0)); } },
  (v) => { v.box(0, 0, 0, 31, 1, 4, C.t4); v.box(0, 2, 0, 31, 6, 3, (x, y) => (((x + y) >> 2) & 1 ? C.t1b : C.t4)); v.box(0, 7, 0, 31, 7, 3, C.neonC); v.box(0, 2, 0, 31, 2, 0, C.neonP); },
];
const MAT = 32; // 덩어리: 판 서른두 장
export class BlockRail {
  constructor(track, rails, bits, { K = 1 } = {}) {
    this.track = track; this.rails = rails; this.bits = bits; this.K = K; this.group = new THREE.Group(); this.group.name = 'block-rail'; this.n = rails.n; this.len = rails.len; this.W = track.wallHalf; this.S = []; this.chunks = []; this.mats = [0.125, 0.25].map((u) => { const m = voxMaterial({ inst: true, u }); m.defines.RAIL = 1; return m; });
    this.V = PANEL.map((f) => { const v = new Vox(32, 11, 5); f(v); return v; }); const geo = new Map();
    for (const side of [0, 1]) for (let k0 = 0; k0 < this.n; k0 += MAT) { // 같은 스테이지 · 같은 해 쪽끼리
      const k1 = Math.min(this.n, k0 + MAT), run = []; for (let k = k0; k < k1; k++) { const st = stageAt((k + 0.5) * this.len, track.length), a = this._at(side, k), A = AIRS[st].dir, az = Math.atan2(A[2], A[0]) + a.yaw, sec = ((Math.round((az / (2 * Math.PI)) * 8) % 8) + 8) % 8, key = `${st}|${sec}`; const g = run.find((r) => r.key === key); if (g) g.L.push(k); else run.push({ key, st, sec, L: [k] }); }
      for (const r of run) { if (!geo.has(r.key)) { const A = AIRS[r.st].dir, h = Math.hypot(A[0], A[2]), t = (r.sec / 8) * 2 * Math.PI, sun = [Math.cos(t) * h, A[1], Math.sin(t) * h], v = this.V[r.st]; geo.set(r.key, [[v, 0.125, [16, 0, 0]], [v.half(), 0.25, [8, 0, 0]]].map(([q, u, org]) => voxGeometry(meshVox(q, { u, sun, org })))); }
        const P = new THREE.InstancedBufferAttribute(new Float32Array(r.L.length * 4), 4), R = new THREE.InstancedBufferAttribute(new Float32Array(r.L.length * 4), 4), me = geo.get(r.key).map((s, q) => { const g = new THREE.InstancedBufferGeometry(); for (const a of ['position', 'normal', 'aC', 'aE']) g.setAttribute(a, s.attributes[a]); g.setIndex(s.index); g.setAttribute('iP', P); g.setAttribute('iR', R); g.instanceCount = r.L.length; const m = new THREE.Mesh(g, this.mats[q]); m.renderOrder = 2; m.visible = !q; this.group.add(m); return m; }), c = { side, L: r.L, st: r.st, P, R, me };
        r.L.forEach((k, i) => this._put(c, i)); const b = new THREE.Sphere(); { const i0 = 0, i1 = (r.L.length - 1) * 4, p = P.array; b.center.set((p[i0] + p[i1]) / 2, (p[i0 + 1] + p[i1 + 1]) / 2, (p[i0 + 2] + p[i1 + 2]) / 2); let R2 = 0; for (let i = 0; i <= i1; i += 4) R2 = Math.max(R2, Math.hypot(p[i] - b.center.x, p[i + 1] - b.center.y, p[i + 2] - b.center.z)); b.radius = R2 + 4; } for (const m of me) m.geometry.boundingSphere = b; c.b = b; this.chunks.push(c); }
    }
  }
  // 판 k의 가운데·돌림·길이·기울기 (찌그러지면 그만큼 바깥으로)
  _at(side, k) {
    const T = this.track, sg = side ? -1 : 1, N = T.count, end = (s) => { const f = ((((s % T.length) + T.length) % T.length) / T.seg), i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f), l = (A) => A[i] + (A[j] - A[i]) * u, e = this.rails.offsetAt(side, ((s % T.length) + T.length) % T.length), d = sg * (this.W + 0.02 + e); return [l(T.x) - l(T.ty) * d, l(T.y) + l(T.tx) * d, l(T.z)]; }, a = end(k * this.len), b = end((k + 1) * this.len), p = side ? b : a, q = side ? a : b, dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); // 길이 방향(+x)은 바깥(+z)이 맞게: 왼쪽은 가는 쪽, 오른쪽은 오는 쪽
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, yaw: Math.atan2(dy, dx) + Math.PI, L, g: (q[2] - p[2]) / L };
  }
  _put(c, i) { const k = c.L[i], a = this._at(c.side, k), o = i * 4, gone = this.rails.broken[c.side][k], P = c.P.array, R = c.R.array; P[o] = a.x; P[o + 1] = gone ? a.z - 50 : a.z; P[o + 2] = -a.y; P[o + 3] = a.L / 4; R[o] = Math.cos(a.yaw); R[o + 1] = Math.sin(a.yaw); R[o + 2] = 1; R[o + 3] = -a.g; }
  apply(e) {
    if (e.t === 'reset') { for (const c of this.chunks) { c.L.forEach((_, i) => this._put(c, i)); c.P.needsUpdate = c.R.needsUpdate = true; } return; }
    if (e.t === 'break') { const c = this.chunks.find((q) => q.side === e.side && q.L.includes(e.k)), a = this._at(e.side, e.k), sg = e.side ? -1 : 1, i = this.track.closest(a.x, a.y, -1, null, {}); if (c) this.bits.burst(this.V[c.st], 0.125, [16, 0, 0], [a.x, a.z, -a.y], a.yaw, [(e.vx || 0) * 0.45 + i.nx * sg * 2.5, 2, -(e.vy || 0) * 0.45 - i.ny * sg * 2.5], 34); if (this.onBreak) this.onBreak(a.x, a.y); }
    for (let j = e.k - 2; j <= e.k + 2; j++) { const k = this.rails.wrap(j), c = this.chunks.find((q) => q.side === e.side && q.L.includes(k)); if (!c) continue; this._put(c, c.L.indexOf(k)); c.P.needsUpdate = c.R.needsUpdate = true; }
  }
  update() {}
  cull(cam) { const n = 62 * this.K; for (const c of this.chunks) { const near = c.b.center.distanceTo(cam) - c.b.radius < n; c.me[0].visible = near; c.me[1].visible = !near; } }
}
