// 덤불·바위 (3D): 도로 둘레 땅(자세한 지형 안)에 심고, 카메라 가까이 것만 그림 (멀면 땅 셰이더의 덤불·바위 무늬가 맡음)
import * as THREE from 'three';
import { makeProp } from './treegen.js';
import { makeBarkMaterial, makeLeafMaterial, makeTreeDepth, toGeometry } from './trees.js';
import { landDist } from './coast.js';

export const PROPS = {
  variants: 4,
  bush: { cell: 4.5, scale: [0.6, 1.3], clear: 1.2 },
  rock: { cell: 7, scale: [0.4, 2.4], clear: 0.8 },
};

function hash2(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + 77777) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 길 가운데까지 거리: 지형 격자점 넷 사이를 이음 (T.roadDist는 가장 가까운 격자점의 값이라 4m까지 틀림 — v0.212, 해안에서 덤불 셋이 난간 안쪽에 들어와 있던 까닭)
function roadDist(T, x, y) {
  const c = T.cell, gx = Math.floor((x - T.x0) / c), gy = Math.floor((y - T.y0) / c), u = (x - T.x0) / c - gx, v = (y - T.y0) / c - gy, d = (i, j) => T.roadDist(T.x0 + (gx + i) * c, T.y0 + (gy + j) * c);
  return (d(0, 0) * (1 - u) + d(1, 0) * u) * (1 - v) + (d(0, 1) * (1 - u) + d(1, 1) * u) * v;
}

// 자세한 지형(T) 안에 덤불·바위 자리 → { n, x, y, z, yaw, s, v }. over: 땅에서 떠 있는 길(점프대·다리)의 점 [x, y, z] — roadDist가 빼고 재므로 따로, 길을 뚫고 올라올 것은 안 심음
export function plantProps(T, wallHalf, kind, over = []) {
  const P = PROPS[kind], C = P.cell;
  const out = { x: [], y: [], z: [], yaw: [], s: [], v: [] };
  const X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
  for (let gy = Math.ceil((T.y0 + 4) / C); gy * C < Y1 - 4; gy++) {
    for (let gx = Math.ceil((T.x0 + 4) / C); gx * C < X1 - 4; gx++) {
      const r1 = hash2(gx, gy), r2 = hash2(gx + 31, gy - 17), r3 = hash2(gx - 5, gy + 9), r4 = hash2(gx + 101, gy + 7);
      const x = (gx + r1) * C, y = (gy + r2) * C;
      const c = landDist(x, y);
      if (c < (kind === 'bush' ? 55 : 45)) continue;
      const h = T.heightAt(x, y);
      const e = 1.5;
      const sl = Math.hypot(T.heightAt(x + e, y) - T.heightAt(x - e, y), T.heightAt(x, y + e) - T.heightAt(x, y - e)) / (2 * e);
      let p;
      if (kind === 'bush') {
        if (sl > 0.75) continue;
        const cl = vnoise(x / 40, y / 40) * 0.7 + vnoise(x / 11, y / 11) * 0.3;
        p = cl > 0.58 ? 0.75 : 0.03;
      } else {
        p = sl > 0.4 ? 0.4 * sstep(0.4, 0.75, sl) + 0.05 : 0.015;
      }
      if (r3 > p) continue;
      if (roadDist(T, x, y) < wallHalf + P.clear + r4 * 2 || over.some(([a, b, c]) => h > c - 2.2 && Math.hypot(x - a, y - b) < wallHalf + P.clear)) continue;
      let s = P.scale[0] + (P.scale[1] - P.scale[0]) * hash2(gx + 7, gy + 11) ** (kind === 'rock' ? 2 : 1);
      if (kind === 'rock' && sl > 0.5) s *= 1.3;
      out.x.push(x); out.y.push(y);
      out.z.push(kind === 'rock' ? h - (0.12 + sl * 0.45) * s : h - 0.05);
      out.yaw.push(r4 * Math.PI * 2);
      out.s.push(s);
      out.v.push(Math.floor(hash2(gx - 13, gy + 29) * PROPS.variants));
    }
  }
  return { n: out.x.length, ...out };
}

// 그래픽 카드에 다시 올릴 자리 (아직 안 올린 자리가 있으면 합침 — 올린 뒤에는 three가 비움)
const outBy = (f, x, y, h) => { let m = Infinity; for (const { normal: q, constant: k } of f.planes) m = Math.min(m, q.x * x + q.y * h - q.z * y + k); return m; }; // 화면 안으로 얼마나 들어와 있나 (가장 가까운 면까지 m, 밖이면 −)
function changed(t, a, k) { const [u] = t.updateRanges; if (u) { const e = Math.max(u.start + u.count, a + k); u.start = Math.min(u.start, a); u.count = e - u.start; } else t.addUpdateRange(a, k); t.needsUpdate = true; }
// 가까운 것만 모양별 인스턴스로 (나무 Forest.update와 같은 방식). parts[v] = [{ geo, mat, depth }, ...], bound[v] = [반지름, 높이]
// from: 이보다 가까운 건 안 담음 (가까운 쪽은 자세한 모양 세트가 맡음)
export class NearSet {
  constructor(data, parts, bound, { near, nearMax, tint, from = 0 }) {
    this.data = data; this.near = near; this.nearMax = nearMax; this.bound = bound; this.from2 = from * from;
    this.group = new THREE.Group();
    const n = data.n;
    this.mats = new Float32Array(n * 16);
    this.cols = new Float32Array(n * 3);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      q.setFromAxisAngle(UP, data.yaw[i]);
      M.compose(Pv.set(data.x[i], data.z[i], -data.y[i]), q, S.setScalar(data.s[i]));
      M.toArray(this.mats, i * 16);
      this.cols.set(tint(i), i * 3);
    }
    // 32m 칸으로 묶음 (남북 → 동서 차례): 칸마다 든 것 번호와 다 들어가는 공 (x·y 가로 자리, h 세로 자리, w 가로 반지름, r 공 반지름)
    const G = (this.G = 32), num = (gx, gy) => (gy + 4096) * 8192 + gx + 4096, E = (this.at = new Float64Array(n * 4)); this.num = num; this.grid = new Map();
    for (let i = 0; i < n; i++) {
      const [R, H] = bound[data.v[i]], s = data.s[i]; E.set([data.x[i], data.y[i], data.z[i] + H * 0.5 * s, Math.max(R, H) * s], i * 4);
      const gx = Math.floor(data.x[i] / G), gy = Math.floor(data.y[i] / G); let c = this.grid.get(num(gx, gy)); if (!c) this.grid.set(num(gx, gy), (c = { gx, gy, list: [] })); c.list.push(i);
    }
    this.cells = [...this.grid.values()].sort((a, b) => a.gy - b.gy || a.gx - b.gx);
    for (const c of this.cells) {
      const mid = [0, 1, 2].map((k) => { const L = c.list.map((i) => E[i * 4 + k]); return (Math.min(...L) + Math.max(...L)) / 2; }); [c.x, c.y, c.h] = mid; c.w = c.r = 0;
      for (const i of c.list) { const w = Math.hypot(E[i * 4] - c.x, E[i * 4 + 1] - c.y); c.w = Math.max(c.w, w); c.r = Math.max(c.r, Math.hypot(w, E[i * 4 + 2] - c.h) + E[i * 4 + 3]); }
    }
    this.meshes = parts.map((list) => list.map(({ geo, mat, depth }) => {
      const m = new THREE.InstancedMesh(geo, mat, nearMax);
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nearMax * 3), 3);
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.receiveShadow = true;
      if (depth) { m.castShadow = true; m.customDepthMaterial = depth; }
      this.group.add(m);
      return m;
    }));
    this.some = []; this.last = this.meshes.map(() => new Int32Array(nearMax).fill(-1)); this.n = this.meshes.map(() => 0); this.lo = this.n.slice(); this.hi = this.n.slice(); // 모양마다: 자리에 담긴 것 번호 · 담은 수 · 바뀐 자리 처음·끝
  }
  redo() { for (const L of this.last) L.fill(-1); } // mats를 고쳤으면 (다음 장에 다시 담음)

  // 화면에 드는 것만 골라 담음. (v0.202 빠르게, 담기는 것과 차례는 예전 그대로: 칸째로 먼저 보고, 지난 장에 그 자리에 있던 것이면 그대로 둠.
  //   예전엔 1.5km까지 32m 빈칸 9천 개를 장마다 뒤져서 겨울 맵이 한 장에 6ms를 더 썼음)
  update(camPos, frustum) {
    const G = this.G, reach = this.near + 2, V = [camPos.x, -camPos.z, reach, Math.sqrt(this.from2)], P = frustum ? frustum.any || [frustum] : [], C = this.cells; // (any: 여러 화면 — 하나에라도 들면 담음)
    const x0 = Math.floor((V[0] - reach) / G), x1 = Math.floor((V[0] + reach) / G), y0 = Math.floor((V[1] - reach) / G), y1 = Math.floor((V[1] + reach) / G);
    this.n.fill(0); this.lo.fill(1e9); this.hi.fill(-1);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) < C.length) { for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) { const c = this.grid.get(this.num(gx, gy)); if (c) this._cell(c, V, P); } }
    else for (const c of C) if (c.gx >= x0 && c.gx <= x1 && c.gy >= y0 && c.gy <= y1) this._cell(c, V, P);
    this.meshes.forEach((list, v) => {
      for (const m of list) {
        m.count = this.n[v]; m.visible = m.count > 0; if (this.hi[v] < 0) continue;
        const a = this.lo[v], k = this.hi[v] - a + 1; changed(m.instanceMatrix, a * 16, k * 16); changed(m.instanceColor, a * 3, k * 3);
      }
    });
  }
  _cell(c, [cx, cy, reach, from], P) {
    const D = Math.hypot(c.x - cx, c.y - cy); if (D - c.w > reach || D + c.w < from) return;
    const some = this.some; some.length = 0; let all = !P.length; for (const f of P) { const m = outBy(f, c.x, c.y, c.h); if (m > c.r) all = true; else if (m >= -c.r) some.push(f); } if (!all && !some.length) return; // 칸째로: 다 안 · 걸침 · 다 밖
    const near = D + c.w < reach && D - c.w > from, E = this.at, r2 = reach * reach, vs = this.data.v;
    for (const i of c.list) {
      const o = i * 4, x = E[o], y = E[o + 1]; if (!near) { const dx = x - cx, dy = y - cy, dd = dx * dx + dy * dy; if (dd > r2 || dd < this.from2) continue; }
      if (!all) { let ok = false; for (const f of some) if (outBy(f, x, y, E[o + 2]) >= -E[o + 3]) ok = true; if (!ok) continue; }
      const v = vs[i], k = this.n[v], L = this.last[v]; if (k >= this.nearMax) continue; this.n[v] = k + 1; if (L[k] === i) continue;
      L[k] = i; if (k < this.lo[v]) this.lo[v] = k; if (k > this.hi[v]) this.hi[v] = k; const M = this.mats, C = this.cols;
      for (const m of this.meshes[v]) { const A = m.instanceMatrix.array, B = m.instanceColor.array; for (let e = 0; e < 16; e++) A[k * 16 + e] = M[i * 16 + e]; for (let e = 0; e < 3; e++) B[k * 3 + e] = C[i * 3 + e]; }
    }
  }
}

// 덤불 + 바위 묶음. kit = TreeKit (잎 텍스처·바람·카메라 위치 uniform을 같이 씀)
// 거리 [가까운 모양 끝, 먼 모양 끝]: 가까이는 자세한 모양, 그 뒤는 간단한 모양(덤불 = 잎 덩어리 카드, 바위 = 면 1/4),
// 먼 끝에선 넓은 폭(끝 거리의 25%)에 걸쳐 점점이 나타남 → 갑자기 생기지 않게
export class Props {
  constructor(kit, T, wallHalf, { bush = [45, 180], rock = [70, 260], max = [200, 600], leafDensity = 1, a2c = false, shadows = true, over = [] }) {
    const base = kit.uniforms;
    const band0 = 10;
    const uni = (fade) => ({ uTime: base.uTime, uWindDir: base.uWindDir, uViewPos: base.uViewPos, uFade: { value: new THREE.Vector4(...fade) } });
    const fades = ([n0, n1]) => [[-2, -1, n0 - band0, n0], [n0 - band0, n0, n1 * 0.75, n1]];
    this.materials = [];
    const lods = (kind, dist) => fades(dist).map((fade, lod) => {
      const u = uni(fade);
      const mats = kind === 'bush'
        ? [makeBarkMaterial('cypress', u), makeLeafMaterial('cards', lod ? kit.tex.clumps : kit.tex.cards, u, { a2c })]
        : [makeBarkMaterial('rock', u)];
      if (kind === 'rock') mats[0].roughness = 0.95;
      this.materials.push(...mats);
      const depth = !shadows ? [] : kind === 'bush'
        ? [makeTreeDepth(null, u, `bush-bark-${lod}`), makeTreeDepth(lod ? kit.tex.clumps : kit.tex.cards, u, `bush-leaf-${lod}`)]
        : [makeTreeDepth(null, u, `rock-${lod}`)];
      const parts = [], bound = [];
      for (let i = 0; i < PROPS.variants; i++) {
        const t = makeProp(kind, i, { leafDensity, lod });
        const geos = kind === 'bush' ? [t.bark, t.leaf] : [t.bark];
        parts.push(geos.map((g, k) => ({ geo: toGeometry(g), mat: mats[k], depth: depth[k] || null })));
        bound.push([t.radius, t.height]);
      }
      return { parts, bound };
    });
    const tint = (k) => (i) => { const h = hash2(i, k); const t = 0.85 + 0.3 * h; return [t, t * (0.96 + 0.06 * hash2(k, i)), t * 0.92]; };
    this.group = new THREE.Group();
    this.sets = [];
    for (const [kind, dist, k] of [['bush', bush, 1], ['rock', rock, 2]]) {
      const data = plantProps(T, wallHalf, kind, over);
      const [l0, l1] = lods(kind, dist);
      const near = new NearSet(data, l0.parts, l0.bound, { near: dist[0], nearMax: max[0], tint: tint(k) });
      const far = new NearSet(data, l1.parts, l1.bound, { near: dist[1], nearMax: max[1], tint: tint(k), from: dist[0] - band0 - 1 });
      this.sets.push(near, far);
      this.group.add(near.group, far.group);
      if (kind === 'bush') this.bushes = near; else this.rocks = near;
      (this.counts || (this.counts = [])).push(data.n);
    }
  }

  update(camPos, frustum) {
    for (const s of this.sets) s.update(camPos, frustum);
  }
}
