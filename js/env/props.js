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

// 자세한 지형(T) 안에 덤불·바위 자리 → { n, x, y, z, yaw, s, v }
export function plantProps(T, wallHalf, kind) {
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
      if (T.roadDist(x, y) < wallHalf + P.clear + r4 * 2) continue;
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
    this.G = 32;
    this.grid = new Map();
    for (let i = 0; i < n; i++) {
      const key = `${Math.floor(data.x[i] / this.G)},${Math.floor(data.y[i] / this.G)}`;
      let a = this.grid.get(key);
      if (!a) this.grid.set(key, (a = []));
      a.push(i);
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
    this._sph = new THREE.Sphere();
  }

  update(camPos, frustum) {
    const d = this.data, G = this.G, reach = this.near + 2;
    const cx = camPos.x, cy = -camPos.z, r2 = reach * reach, sph = this._sph;
    for (const list of this.meshes) for (const m of list) m.count = 0;
    for (let gy = Math.floor((cy - reach) / G); gy <= Math.floor((cy + reach) / G); gy++) {
      for (let gx = Math.floor((cx - reach) / G); gx <= Math.floor((cx + reach) / G); gx++) {
        const list = this.grid.get(`${gx},${gy}`);
        if (!list) continue;
        for (const i of list) {
          const dx = d.x[i] - cx, dy = d.y[i] - cy, dd = dx * dx + dy * dy;
          if (dd > r2 || dd < this.from2) continue;
          const [R, H] = this.bound[d.v[i]];
          if (frustum) {
            sph.center.set(d.x[i], d.z[i] + H * 0.5 * d.s[i], -d.y[i]);
            sph.radius = Math.max(R, H) * d.s[i];
            if (!frustum.intersectsSphere(sph)) continue;
          }
          const ms = this.meshes[d.v[i]];
          const k = ms[0].count;
          if (k >= this.nearMax) continue;
          const M = this.mats, C = this.cols;
          for (const m of ms) { // (v0.029: subarray 없이 바로 복사 — 매 프레임 새 물건이 안 생기게)
            const A = m.instanceMatrix.array, B = m.instanceColor.array;
            for (let e = 0; e < 16; e++) A[k * 16 + e] = M[i * 16 + e];
            B[k * 3] = C[i * 3]; B[k * 3 + 1] = C[i * 3 + 1]; B[k * 3 + 2] = C[i * 3 + 2];
            m.count = k + 1;
          }
        }
      }
    }
    for (const list of this.meshes) {
      for (const m of list) {
        m.visible = m.count > 0;
        if (!m.count) continue;
        m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
        m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true;
      }
    }
  }
}

// 덤불 + 바위 묶음. kit = TreeKit (잎 텍스처·바람·카메라 위치 uniform을 같이 씀)
// 거리 [가까운 모양 끝, 먼 모양 끝]: 가까이는 자세한 모양, 그 뒤는 간단한 모양(덤불 = 잎 덩어리 카드, 바위 = 면 1/4),
// 먼 끝에선 넓은 폭(끝 거리의 25%)에 걸쳐 점점이 나타남 → 갑자기 생기지 않게
export class Props {
  constructor(kit, T, wallHalf, { bush = [45, 180], rock = [70, 260], max = [200, 600], leafDensity = 1, a2c = false, shadows = true }) {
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
      const data = plantProps(T, wallHalf, kind);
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
