// 숲: 나무 심기(자리별 종류·무리 지어 '보통'으로) + 거리별로 진짜 모양 / 그림(임포스터) / 땅 색으로 넘기기
// 야자수 = 바닷가·모래사장 뒤, 사이프러스 = 바다가 보이는 비탈·언덕, 해송 = 산 쪽 비탈 (사용자 결정)
import * as THREE from 'three';
import { landDist } from './coast.js';
import { TREE } from './trees.js';
import { SPECIES } from './treegen.js';

export const FOREST = {
  cell: 7, // 후보 격자 (m)
  spacing: { pine: 9, cypress: 15, palm: 19 }, // 무리 안에서 나무 사이 (m)
  clear: { pine: 4, cypress: 7, palm: 2.5 }, // 가드레일 바깥으로 이만큼 떨어져서 (m)
  cluster: 230, // 나무 무리 크기 (m)
  thrCoast: 0.53, thrMount: 0.43, // 무리 문턱 (낮을수록 많이): 해안 → 산 쪽으로 갈수록 많게
  maxSlope: 0.95, // 이보다 가파르면(약 44°) 바위만
  scale: [0.8, 1.15],
  texSize: 1024, texSpan: 24000, // 먼 숲 색 지도 (가운데 기준 24km 사각형)
};

// 결정적 노이즈 (JS 전용)
function hash2(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.03 + 5.1, y * 2.03 - 3.7) * 0.3 + vnoise(x * 4.1 - 2.2, y * 4.1 + 7.3) * 0.15;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const band = (x, a, b, c, d) => sstep(a, b, x) * (1 - sstep(c, d, x));

// 자리별 종류 무게 (c = 해안에서 안쪽 거리 m, h = 높이 m)
export function speciesWeights(c, h) {
  return {
    palm: band(c, 16, 30, 90, 160) * (1 - sstep(18, 32, h)) * 0.8,
    cypress: band(c, 55, 110, 430, 820),
    pine: sstep(160, 420, c) * (1 - sstep(700, 950, h)),
  };
}
// 무리 정도 (0~1): 이 자리에 나무 무리가 있을 확률
export function clusterAt(x, y, c) {
  const m = fbm(x / FOREST.cluster, y / FOREST.cluster);
  const thr = FOREST.thrCoast + (FOREST.thrMount - FOREST.thrCoast) * sstep(150, 900, c);
  return sstep(thr - 0.05, thr + 0.05, m);
}

// 나무 심기: 영역 [x0, x1] × [y0, y1] (물리 좌표). heightAt(x, y), roadDist(x, y) → 반환 { n, x, y, z, yaw, s, v, tint }
// coastDist(옵션, v0.044 서킷): 해안에서 안쪽 거리 대신 쓸 함수 (서킷은 바다가 없어 늘 내륙 — 해송·사이프러스)
// keep(x, y): 거짓이면 그 자리엔 안 심음 (v0.081 점프대 둘레 — js/scene.js)
export function plant({ x0, x1, y0, y1 }, heightAt, roadDist, wallHalf, coastDist = landDist, keep = null) {
  const C = FOREST.cell;
  const out = { x: [], y: [], z: [], yaw: [], s: [], v: [] };
  const [wx, wz] = TREE.windDir;
  const yawIn = Math.atan2(-wz, wx), yawSea = Math.atan2(wz, -wx);
  for (let gy = Math.floor(y0 / C); gy <= Math.ceil(y1 / C); gy++) {
    for (let gx = Math.floor(x0 / C); gx <= Math.ceil(x1 / C); gx++) {
      const r1 = hash2(gx, gy), r2 = hash2(gx + 917, gy - 331), r3 = hash2(gx - 77, gy + 1201), r4 = hash2(gx + 3, gy + 5);
      const x = (gx + r1) * C, y = (gy + r2) * C;
      const c = coastDist(x, y);
      if (c < 16) continue;
      const cl = clusterAt(x, y, c);
      if (cl <= 0) continue;
      const h = heightAt(x, y);
      const w = speciesWeights(c, h);
      const tot = w.palm + w.cypress + w.pine;
      if (tot <= 0.02) continue;
      // 종류 고르기 (무게 비율)
      let pick = r3 * tot, sp = 'pine';
      if ((pick -= w.palm) < 0) sp = 'palm';
      else if ((pick -= w.cypress) < 0) sp = 'cypress';
      // 무리 안 밀도: 격자 칸 / 나무 간격 넓이
      const p = cl * Math.min(1, tot) * (C / FOREST.spacing[sp]) ** 2;
      if (r4 > p) continue;
      if (sp !== 'palm' && c < 50) continue; // 모래사장엔 야자수만
      const e = 2;
      const sl = Math.hypot(heightAt(x + e, y) - heightAt(x - e, y), heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
      if (sl > FOREST.maxSlope) continue;
      if (roadDist(x, y) < wallHalf + FOREST.clear[sp] + r1 * 3) continue;
      if (keep && !keep(x, y)) continue;
      const k = SPECIES.indexOf(sp) * TREE.variants + Math.floor(hash2(gx * 7 + 1, gy * 13 - 5) * TREE.variants);
      const base = sp === 'palm' ? yawSea : yawIn;
      const spread = sp === 'palm' ? 1.2 : 0.7;
      out.x.push(x); out.y.push(y); out.z.push(h);
      out.yaw.push(base + (hash2(gx - 19, gy + 23) - 0.5) * spread);
      out.s.push(FOREST.scale[0] + (FOREST.scale[1] - FOREST.scale[0]) * hash2(gx + 41, gy + 43));
      out.v.push(k);
    }
  }
  return { n: out.x.length, ...out };
}

// 먼 숲 색 지도 (R8): 나무 무리가 얼마나 덮었나 (땅 셰이더가 먼 곳에서 숲 색으로 칠함)
export function forestDensityTexture(cx, cy, coastDist = landDist) {
  const N = FOREST.texSize, span = FOREST.texSpan;
  const data = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = cx + ((i + 0.5) / N - 0.5) * span, y = cy + ((j + 0.5) / N - 0.5) * span;
      const c = coastDist(x, y);
      if (c < 16) continue;
      const w = speciesWeights(c, 0);
      const tot = Math.min(1, w.palm * 0.5 + w.cypress * 0.8 + w.pine);
      data[j * N + i] = Math.round(255 * clusterAt(x, y, c) * tot);
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ---------- 숲 (화면): 가까운 나무는 모양마다 인스턴스로 매 프레임 골라 넣고, 그림은 512m 덩어리로 늘 그려 둠(셰이더가 거리로 고름) ----------
export class Forest {
  // opts: near = 자세한 모양 끝, mid = 중간(간단한 3D) 모양 끝, far = 그림 끝 (각각 섞이는 폭 band·midBand·farBand), nearMax·midMax = 모양마다 최대 개수
  constructor(kit, data, { near = 90, band = 18, mid = 450, midBand = 60, far = 2000, farBand = 300, nearMax = 160, midMax = 400 } = {}) {
    this.kit = kit;
    this.data = data;
    this.near = near; this.band = band; this.mid = mid; this.far = far;
    this.group = new THREE.Group();
    const n = data.n;
    // 나무마다 행렬·색 (한 번 계산)
    this.mats = new Float32Array(n * 16);
    this.cols = new Float32Array(n * 3);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      q.setFromAxisAngle(UP, data.yaw[i]);
      const s = data.s[i];
      M.compose(P.set(data.x[i], data.z[i] - 0.25 * s, -data.y[i]), q, S.set(s, s, s));
      M.toArray(this.mats, i * 16);
      const h = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const t = 0.9 + 0.2 * Math.abs(h);
      this.cols.set([t, t * (0.97 + 0.06 * Math.abs(h)), t * 0.95], i * 3);
    }
    // 가까운 나무 찾기용 격자 (64m 칸)
    this.G = 64;
    this.grid = new Map();
    for (let i = 0; i < n; i++) {
      const key = `${Math.floor(data.x[i] / this.G)},${Math.floor(data.y[i] / this.G)}`;
      let a = this.grid.get(key);
      if (!a) this.grid.set(key, (a = []));
      a.push(i);
    }
    // 가까운 나무(자세한 모양)·중간 나무(간단한 3D 모양): 모양마다 줄기·잎 InstancedMesh
    // 잎은 깊이만 먼저(pre) 그리고 같은 깊이 픽셀만 칠함 → 같은 인스턴스 행렬을 같이 씀
    const meshes = (geoB, matB, geoL, matL, matPre, max, order) => {
      const bark = new THREE.InstancedMesh(geoB, matB, max);
      const leaf = new THREE.InstancedMesh(geoL, matL, max);
      for (const m of [bark, leaf]) {
        m.count = 0;
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.group.add(m);
      }
      // 그리는 순서: (잎 깊이) → 줄기 → 잎 색 (가까운 나무 → 중간 나무 → 그림 나무 → 땅·하늘)
      let pre = { count: 0 };
      if (matPre) {
        pre = new THREE.InstancedMesh(geoL, matPre, max);
        pre.instanceMatrix = leaf.instanceMatrix;
        pre.count = 0;
        pre.frustumCulled = false;
        pre.renderOrder = order - 2;
        this.group.add(pre);
      }
      bark.renderOrder = order - 1; leaf.renderOrder = order;
      // 화면 패스는 그 화면에 보이는 나무만(nDraw), 그림자 패스는 고른 나무 다(nAll) — layout()이 정함
      for (const m of [bark, leaf, pre]) {
        if (!m.isInstancedMesh) continue;
        m.userData.nDraw = 0; m.userData.nAll = 0;
        m.onBeforeRender = () => { m.count = m.userData.nDraw; };
        m.onBeforeShadow = () => { m.count = m.userData.nAll; };
      }
      return { bark, leaf, pre, max };
    };
    this.nearMeshes = kit.variants.map((v) => meshes(v.bark, v.barkMat, v.leaf, v.leafMat, v.leafPre, nearMax, -6));
    this.midMeshes = kit.variants.map((v) => meshes(v.bark1, v.barkMat1, v.leaf1, v.leafMat1, null, midMax, -3));
    kit.uniforms.uFade.value.set(-2, -1, near - band, near);
    kit.uniforms1.uFade.value.set(near - band, near, mid - midBand, mid);
    // 그림(임포스터): 512m 덩어리마다 하나 (화면 밖 덩어리는 three가 건너뜀)
    this.impLod = { uImpLod: { value: new THREE.Vector4(mid, midBand, far, farBand) } };
    this.impMat = kit.impostorMaterial(kit.uniforms, this.impLod);
    const impGeo = new THREE.PlaneGeometry(1, 1);
    impGeo.translate(0, 0.5, 0);
    const chunks = new Map();
    const CH = 512;
    for (let i = 0; i < n; i++) {
      const key = `${Math.floor(data.x[i] / CH)},${Math.floor(data.y[i] / CH)}`;
      let a = chunks.get(key);
      if (!a) chunks.set(key, (a = []));
      a.push(i);
    }
    this.impMeshes = [];
    for (const list of chunks.values()) {
      const g = impGeo.clone();
      const vv = new Float32Array(list.length);
      list.forEach((i, k) => { vv[k] = data.v[i]; });
      g.setAttribute('aVar', new THREE.InstancedBufferAttribute(vv, 1));
      const m = new THREE.InstancedMesh(g, this.impMat, list.length);
      const cols = new Float32Array(list.length * 3);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      list.forEach((i, k) => {
        m.instanceMatrix.array.set(this.mats.subarray(i * 16, i * 16 + 16), k * 16);
        cols.set(this.cols.subarray(i * 3, i * 3 + 3), k * 3);
        minX = Math.min(minX, data.x[i]); maxX = Math.max(maxX, data.x[i]);
        minY = Math.min(minY, data.y[i]); maxY = Math.max(maxY, data.y[i]);
        minZ = Math.min(minZ, data.z[i]); maxZ = Math.max(maxZ, data.z[i]);
      });
      m.instanceColor = new THREE.InstancedBufferAttribute(cols, 3);
      // 덩어리 경계 구 (나무 높이·폭 여유)
      const c = new THREE.Vector3((minX + maxX) / 2, (minZ + maxZ) / 2 + 8, -(minY + maxY) / 2);
      const rad = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ + 16) / 2 + 20;
      g.boundingSphere = new THREE.Sphere(c, rad);
      m.boundingSphere = g.boundingSphere;
      m.renderOrder = -1;
      this.impMeshes.push(m);
      this.group.add(m);
    }
  }

  // 매 프레임: 카메라 근처 나무 중 화면 안(시야 절두체)에 드는 것만, 거리에 따라 자세한/중간 모양으로 나눠 담음 (섞이는 폭에선 둘 다)
  // frustum 하나만 주면 예전처럼 그 안에 드는 것을 다 담음
  update(camPos, frustum = null) {
    this.select(camPos, frustum, null);
    this.layout('main');
  }

  // v0.029 최적화 (모습 그대로): 고르기는 한 번, 담기는 패스마다
  //   main: 앞 화면 안 나무를 먼저 담고(앞 화면은 그것만 그림) 거울에만 보이는 나무는 뒤에 담음(그림자는 다 그림 — 예전과 같은 그림자)
  //   rear: 거울·후방 카메라에 보이는 나무만 (거울 그리기 전에)
  // 고르기: 앞 화면(main) 또는 거울 시야(rear) 안에 드는 나무 + 어느 쪽에 드는지
  select(camPos, main = null, rear = null) {
    const sph = this._sph || (this._sph = new THREE.Sphere());
    const d = this.data, G = this.G, reach = this.mid + 2;
    const cx = camPos.x, cy = -camPos.z;
    const g0x = Math.floor((cx - reach) / G), g1x = Math.floor((cx + reach) / G);
    const g0y = Math.floor((cy - reach) / G), g1y = Math.floor((cy + reach) / G);
    const r2 = reach * reach;
    const cand = this._cand || (this._cand = []); // [거리², 나무 번호, 어디 보임(1 앞·2 거울)] 셋씩
    cand.length = 0;
    for (let gy = g0y; gy <= g1y; gy++) {
      for (let gx = g0x; gx <= g1x; gx++) {
        const list = this.grid.get(`${gx},${gy}`);
        if (!list) continue;
        for (const i of list) {
          const dx = d.x[i] - cx, dy = d.y[i] - cy, dd = dx * dx + dy * dy;
          if (dd > r2) continue;
          let seen = 3;
          if (main || rear) {
            const kv = this.kit.variants[d.v[i]];
            sph.center.set(d.x[i], d.z[i] + kv.height * 0.45 * d.s[i], -d.y[i]);
            sph.radius = Math.max(kv.radius, kv.height * 0.6) * d.s[i];
            seen = (main && main.intersectsSphere(sph) ? 1 : 0) | (rear && rear.intersectsSphere(sph) ? 2 : 0);
            if (!seen) continue;
          }
          cand.push(dd, i, seen);
        }
      }
    }
    // 가까운 것부터 그리면(앞에서 뒤로) 가려진 잎을 그래픽 카드가 일찍 건너뜀
    const order = this._order || (this._order = []);
    order.length = 0;
    for (let k = 0; k < cand.length; k += 3) order.push(k);
    order.sort((a, b) => cand[a] - cand[b]);
    // 그림 나무 덩어리: 다 3D로 보이는 가까운 덩어리·그림 끝보다 먼 덩어리는 아예 안 그림 (정점 계산 절약)
    for (const m of this.impMeshes) {
      const bs = m.boundingSphere;
      const dc = Math.hypot(bs.center.x - camPos.x, bs.center.z - camPos.z);
      m.visible = dc + bs.radius > this.mid - 60 && dc - bs.radius < this.far;
    }
  }

  // 고른 나무를 인스턴스로 담음. mode 'main': 앞 화면에 보이는 것 먼저(nDraw개) + 거울에만 보이는 것(그림자용, nAll개까지)
  // 'rear': 거울에 보이는 것만. 그릴 때 그림자 패스는 nAll개, 화면 패스는 nDraw개
  layout(mode = 'main') {
    const d = this.data, cand = this._cand || [], order = this._order || [];
    const nearIn = this.near + 1, midFrom = this.near - this.band - 1;
    const sets = this._sets || (this._sets = [...this.nearMeshes, ...this.midMeshes]);
    for (const set of sets) { set.n = 0; set.nDraw = 0; }
    const put = (set, i) => {
      const k = set.n;
      if (k >= set.max) return;
      const M = this.mats, C = this.cols, A = set.bark.instanceMatrix.array, B = set.leaf.instanceMatrix.array;
      const AC = set.bark.instanceColor.array, BC = set.leaf.instanceColor.array; // (subarray 없이 바로 복사 — 새 물건이 안 생기게)
      for (let e = 0; e < 16; e++) { const v = M[i * 16 + e]; A[k * 16 + e] = v; B[k * 16 + e] = v; }
      for (let e = 0; e < 3; e++) { const v = C[i * 3 + e]; AC[k * 3 + e] = v; BC[k * 3 + e] = v; }
      set.n = k + 1;
    };
    const pass = (want) => {
      for (const k of order) {
        if (!(cand[k + 2] & want)) continue;
        if (want === 2 && mode === 'main' && cand[k + 2] & 1) continue; // 앞 화면 것은 이미 담음
        const i = cand[k + 1], dist = Math.sqrt(cand[k]);
        if (dist < nearIn) put(this.nearMeshes[d.v[i]], i);
        if (dist > midFrom) put(this.midMeshes[d.v[i]], i);
      }
    };
    if (mode === 'rear') { pass(2); for (const set of sets) set.nDraw = set.n; }
    else { pass(1); for (const set of sets) set.nDraw = set.n; pass(2); }
    for (const set of sets) {
      for (const x of [set.bark, set.leaf, set.pre]) { x.count = set.n; x.visible = set.n > 0; if (x.userData) { x.userData.nDraw = set.nDraw; x.userData.nAll = set.n; } }
      for (const x of [set.bark, set.leaf]) {
        if (!x.count) continue;
        x.instanceMatrix.clearUpdateRanges();
        x.instanceMatrix.addUpdateRange(0, x.count * 16);
        x.instanceMatrix.needsUpdate = true;
        x.instanceColor.clearUpdateRanges();
        x.instanceColor.addUpdateRange(0, x.count * 3);
        x.instanceColor.needsUpdate = true;
      }
    }
  }
}
