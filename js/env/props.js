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
class NearSet {
  constructor(data, parts, bound, { near, nearMax, tint }) {
    this.data = data; this.near = near; this.nearMax = nearMax; this.bound = bound;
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
          const dx = d.x[i] - cx, dy = d.y[i] - cy;
          if (dx * dx + dy * dy > r2) continue;
          const [R, H] = this.bound[d.v[i]];
          if (frustum) {
            sph.center.set(d.x[i], d.z[i] + H * 0.5 * d.s[i], -d.y[i]);
            sph.radius = Math.max(R, H) * d.s[i];
            if (!frustum.intersectsSphere(sph)) continue;
          }
          const ms = this.meshes[d.v[i]];
          const k = ms[0].count;
          if (k >= this.nearMax) continue;
          for (const m of ms) {
            m.instanceMatrix.array.set(this.mats.subarray(i * 16, i * 16 + 16), k * 16);
            m.instanceColor.array.set(this.cols.subarray(i * 3, i * 3 + 3), k * 3);
            m.count = k + 1;
          }
        }
      }
    }
    for (const list of this.meshes) {
      for (const m of list) {
        if (!m.count) continue;
        m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
        m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true;
      }
    }
  }
}

// 덤불 + 바위 묶음. kit = TreeKit (잎 텍스처·바람·카메라 위치 uniform을 같이 씀)
export class Props {
  constructor(kit, T, wallHalf, { bushNear = 60, rockNear = 100, nearMax = 160, leafDensity = 1, a2c = false, shadows = true }) {
    const base = kit.uniforms;
    const uni = (near) => ({ uTime: base.uTime, uWindDir: base.uWindDir, uViewPos: base.uViewPos, uFade: { value: new THREE.Vector4(-2, -1, near - Math.min(14, near * 0.2), near) } });
    const ub = uni(bushNear), ur = uni(rockNear);
    const bushBark = makeBarkMaterial('cypress', ub), bushLeaf = makeLeafMaterial('cards', kit.tex.cards, ub, { a2c });
    const rockMat = makeBarkMaterial('rock', ur);
    rockMat.roughness = 0.95;
    const bd = shadows ? makeTreeDepth(null, ub, 'bush-bark') : null, ld = shadows ? makeTreeDepth(kit.tex.cards, ub, 'bush-leaf') : null;
    const rd = shadows ? makeTreeDepth(null, ur, 'rock') : null;
    this.materials = [bushBark, bushLeaf, rockMat];
    const bushes = [], bushB = [], rocks = [], rockB = [];
    for (let i = 0; i < PROPS.variants; i++) {
      const b = makeProp('bush', i, { leafDensity });
      bushes.push([{ geo: toGeometry(b.bark), mat: bushBark, depth: bd }, { geo: toGeometry(b.leaf), mat: bushLeaf, depth: ld }]);
      bushB.push([b.radius, b.height]);
      const r = makeProp('rock', i);
      rocks.push([{ geo: toGeometry(r.bark), mat: rockMat, depth: rd }]);
      rockB.push([r.radius, r.height]);
    }
    const bushData = plantProps(T, wallHalf, 'bush'), rockData = plantProps(T, wallHalf, 'rock');
    const tint = (k) => (i) => { const h = hash2(i, k); const t = 0.85 + 0.3 * h; return [t, t * (0.96 + 0.06 * hash2(k, i)), t * 0.92]; };
    this.bushes = new NearSet(bushData, bushes, bushB, { near: bushNear, nearMax, tint: tint(1) });
    this.rocks = new NearSet(rockData, rocks, rockB, { near: rockNear, nearMax, tint: tint(2) });
    this.group = new THREE.Group();
    this.group.add(this.bushes.group, this.rocks.group);
    this.counts = [bushData.n, rockData.n];
  }

  update(camPos, frustum) {
    this.bushes.update(camPos, frustum);
    this.rocks.update(camPos, frustum);
  }
}
