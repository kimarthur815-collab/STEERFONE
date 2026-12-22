// 차 몸통 그물 만들기: 매개변수 겉면(surface.js)을 촘촘한 격자로 → 구멍·유리·등·패널을 2D 거리 함수(features.js)로 정함
// 경계 가까운 정점은 경계 위로 끌어다 붙여서(뉴턴) 구멍·창 테두리가 깔끔하게. 패널 사이 틈은 그물을 자르고 셰이더가 그림
import { BodySurface } from './surface.js';
import { MeshBuilder } from './mesh.js';
import { PART } from './partlist.js';
import { run } from '../steps.js';

const T_MULT = [1, 1, 1, 1, 1, 1, 1, 1, 1.3, 1.8, 3.2]; // 단면 구간별 격자 간격 배수 (바퀴집·바닥은 성기게)

export const buildBody = (o) => run(bodySteps(o));
export function* bodySteps({ h = 0.025, features = [], surface = null } = {}) { // (yield: 여기서 쉬어도 됨 — js/scene.js가 화면이 안 멈추게 나눠 돌림)
  const S = surface || new BodySurface();
  const tmp = [0, 0], tmp3 = [0, 0, 0];

  // ---------- 1) 격자 값 ----------
  const T = [];
  const stations = [-1.7, -1.45, -1.2, -0.9, -0.5, 0.0, 0.5, 0.9, 1.2, 1.4, 1.7, 1.95];
  for (let seg = 0; seg < 11; seg++) {
    let len = 0;
    for (const z of stations) {
      let l = 0, px = 0, py = 0;
      for (let k = 0; k <= 16; k++) {
        S.sec(z, seg + k / 16, tmp);
        if (k) l += Math.hypot(tmp[0] - px, tmp[1] - py);
        px = tmp[0]; py = tmp[1];
      }
      len = Math.max(len, l);
    }
    const n = Math.max(1, Math.ceil(len / (h * T_MULT[seg])));
    for (let k = 0; k < n; k++) T.push(seg + k / n);
  }
  T.push(11);
  const W = [];
  const zoneLen = (w0, w1) => {
    let len = 0;
    for (let ti = 0; ti <= 22; ti++) {
      const t = ti / 2;
      let l = 0, p = S.point(t, w0).slice();
      for (let k = 1; k <= 20; k++) {
        const q = S.point(t, w0 + ((w1 - w0) * k) / 20);
        l += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        p = q.slice();
      }
      len = Math.max(len, l);
    }
    return len;
  };
  for (let zone = 0; zone < 5; zone++) {
    const n = Math.max(2, Math.ceil(zoneLen(zone, zone + 1) / h));
    for (let k = 0; k < n; k++) W.push(zone + k / n);
  }
  W.push(5);
  const nt = T.length, nw = W.length, N = nt * nw;

  // ---------- 2) 정점 ----------
  const tw = new Float64Array(N * 2), P = new Float64Array(N * 3), Nn = new Float64Array(N * 3);
  const fixT = new Uint8Array(N); // 가운데 선(좌우 대칭) 위: t 고정
  const pole = new Uint8Array(N);
  const setV = (k, t, w) => {
    tw[k * 2] = t; tw[k * 2 + 1] = w;
    const p = S.point(t, w, tmp3);
    P[k * 3] = p[0]; P[k * 3 + 1] = p[1]; P[k * 3 + 2] = p[2];
    const n = S.normal(t, w, tmp3);
    Nn[k * 3] = n[0]; Nn[k * 3 + 1] = n[1]; Nn[k * 3 + 2] = n[2];
  };
  for (let j = 0; j < nw; j++) {
    yield;
    for (let i = 0; i < nt; i++) {
      const k = j * nt + i;
      setV(k, T[i], W[j]);
      if (i === 0 || i === nt - 1) fixT[k] = 1;
      if (j === 0 || j === nw - 1) pole[k] = 1;
    }
  }
  const idx = (i, j) => j * nt + i;
  const probe = (t, w) => {
    const p = S.point(t, w, [0, 0, 0]);
    return { x: p[0], y: p[1], z: p[2], t, w };
  };
  const probeV = (k) => ({ x: P[k * 3], y: P[k * 3 + 1], z: P[k * 3 + 2], t: tw[k * 2], w: tw[k * 2 + 1], nx: Nn[k * 3], ny: Nn[k * 3 + 1], nz: Nn[k * 3 + 2] });

  // ---------- 3) 경계에 붙이기 ----------
  const F = features;
  const snapped = Array.from({ length: N }, () => null);
  const spacing = (i, j) => {
    const k = idx(i, j);
    let m = 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nt || b >= nw) continue;
      const q = idx(a, b);
      m = Math.max(m, Math.hypot(P[k * 3] - P[q * 3], P[k * 3 + 1] - P[q * 3 + 1], P[k * 3 + 2] - P[q * 3 + 2]));
    }
    return m;
  };
  const D = (f, t, w) => f.sd(probe(t, w));
  // 매개변수 1만큼이 3D로 몇 m인지 (t·w 눈금이 달라서, 3D로 가장 짧게 움직이는 걸음을 고르려고)
  const scales = (t, w) => {
    const e = 1e-3;
    const a = S.point(Math.max(0, t - e), w, [0, 0, 0]), b = S.point(Math.min(11, t + e), w, [0, 0, 0]);
    const c = S.point(t, Math.max(0, w - e), [0, 0, 0]), d = S.point(t, Math.min(5, w + e), [0, 0, 0]);
    const lt = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (Math.min(11, t + e) - Math.max(0, t - e));
    const lw = Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2]) / (Math.min(5, w + e) - Math.max(0, w - e));
    return [Math.max(lt, 1e-4), Math.max(lw, 1e-4)];
  };
  const solve1 = (f, t, w, lockT) => {
    for (let it = 0; it < 12; it++) {
      const d = D(f, t, w);
      if (Math.abs(d) < 2e-5) return [t, w];
      const et = 1e-4, ew = 1e-4;
      const gt = lockT ? 0 : (D(f, Math.min(11, t + et), w) - D(f, Math.max(0, t - et), w)) / (Math.min(11, t + et) - Math.max(0, t - et));
      const gw = (D(f, t, Math.min(5, w + ew)) - D(f, t, Math.max(0, w - ew))) / (Math.min(5, w + ew) - Math.max(0, w - ew));
      const [lt, lw] = scales(t, w);
      // 3D 거리로 가장 짧은 걸음: Δ = −d · M⁻¹∇d / (∇dᵀ M⁻¹ ∇d), M ≈ diag(lt², lw²)
      const at = gt / (lt * lt), aw = gw / (lw * lw);
      const den = gt * at + gw * aw;
      if (!(den > 1e-14)) return null;
      t = Math.min(11, Math.max(0, t - (d * at) / den));
      w = Math.min(5, Math.max(0, w - (d * aw) / den));
    }
    return Math.abs(D(f, t, w)) < 2e-4 ? [t, w] : null;
  };
  const solve2 = (f1, f2, t, w) => {
    for (let it = 0; it < 12; it++) {
      const d1 = D(f1, t, w), d2 = D(f2, t, w);
      if (Math.abs(d1) < 2e-5 && Math.abs(d2) < 2e-5) return [t, w];
      const et = 1e-4, ew = 1e-4;
      const a = (D(f1, t + et, w) - D(f1, t - et, w)) / (2 * et), b = (D(f1, t, w + ew) - D(f1, t, w - ew)) / (2 * ew);
      const c = (D(f2, t + et, w) - D(f2, t - et, w)) / (2 * et), d = (D(f2, t, w + ew) - D(f2, t, w - ew)) / (2 * ew);
      const det = a * d - b * c;
      if (Math.abs(det) < 1e-12) return null;
      t = Math.min(11, Math.max(0, t - (d * d1 - b * d2) / det));
      w = Math.min(5, Math.max(0, w - (-c * d1 + a * d2) / det));
    }
    return Math.abs(D(f1, t, w)) < 2e-4 && Math.abs(D(f2, t, w)) < 2e-4 ? [t, w] : null;
  };
  if (F.length) {
    // (가) 정점마다 가까운 경계 찾기 (움직이기 전 위치로)
    const nearOf = new Array(N);
    const dOf = (fi, k) => {
      const f = F[fi], q = probeV(k);
      if (f.gate && !f.gate(q)) return Infinity;
      return f.sd(q);
    };
    for (let j = 1; j < nw - 1; j++) {
      yield;
      for (let i = 0; i < nt; i++) {
        const k = idx(i, j);
        const thr = 0.6 * spacing(i, j);
        const q = probeV(k);
        let near = null;
        for (let fi = 0; fi < F.length; fi++) {
          const f = F[fi];
          if (f.snap === false) continue;
          if (f.gate && !f.gate(q)) continue;
          const d = f.sd(q);
          if (Math.abs(d) < thr) (near || (near = [])).push([fi, Math.abs(d)]);
        }
        nearOf[k] = near;
      }
    }
    // (나) 이웃 넷 중 경계에 가장 가까운 정점만 붙임 (여러 정점이 한 점으로 뭉치지 않게)
    const chosen = new Array(N);
    for (let j = 1; j < nw - 1; j++) {
      yield;
      for (let i = 0; i < nt; i++) {
        const k = idx(i, j), near = nearOf[k];
        if (!near) continue;
        // 경계를 가로지르는 모서리(양끝 부호가 다름)마다 더 가까운 쪽 끝 하나만
        const keep = near.filter(([fi]) => {
          const dv = dOf(fi, k);
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
            const a = i + di, b = j + dj;
            if (a < 0 || b < 0 || a >= nt || b >= nw) continue;
            const u = idx(a, b);
            const du = dOf(fi, u);
            if (!Number.isFinite(du) || (du < 0) === (dv < 0)) continue;
            if (Math.abs(dv) < Math.abs(du) || (Math.abs(dv) === Math.abs(du) && k < u)) return true;
          }
          return false;
        });
        if (keep.length) chosen[k] = keep.sort((x, y) => x[1] - y[1]);
      }
    }
    // (다) 붙이기
    for (let k = 0; k < N; k++) {
      const near = chosen[k];
      if (!near) continue;
      const i = k % nt, j = (k / nt) | 0;
      const thr = 0.6 * spacing(i, j);
      const q = probeV(k);
      const t0 = tw[k * 2], w0 = tw[k * 2 + 1];
      let res = null, used = null;
      if (near.length >= 2 && !fixT[k]) {
        res = solve2(F[near[0][0]], F[near[1][0]], t0, w0);
        if (res) used = [near[0][0], near[1][0]];
      }
      if (!res) {
        res = solve1(F[near[0][0]], t0, w0, !!fixT[k]);
        if (res) used = [near[0][0]];
      }
      if (!res) continue;
      const p = S.point(res[0], res[1], [0, 0, 0]);
      const mv = Math.hypot(p[0] - q.x, p[1] - q.y, p[2] - q.z);
      if (mv > 1.3 * thr) continue;
      setV(k, res[0], res[1]);
      snapped[k] = used;
    }
  }

  // ---------- 4) 삼각형 나누기·분류 ----------
  const share = (a, b) => snapped[a] && snapped[b] && snapped[a].some((x) => snapped[b].includes(x));
  const tris = []; // [a, b, c, featureIndex(-1 기본), mat, part]
  const area = (a, b, c) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  };
  const classify = (a, b, c) => {
    const t = (tw[a * 2] + tw[b * 2] + tw[c * 2]) / 3, w = (tw[a * 2 + 1] + tw[b * 2 + 1] + tw[c * 2 + 1]) / 3;
    const q = probe(t, w);
    for (let fi = 0; fi < F.length; fi++) {
      const f = F[fi];
      if (f.gate && !f.gate(q)) continue;
      if (f.sd(q) < 0) return fi;
    }
    return -1;
  };
  const defaultMat = (a, b, c) => {
    const t = (tw[a * 2] + tw[b * 2] + tw[c * 2]) / 3, w = (tw[a * 2 + 1] + tw[b * 2 + 1] + tw[c * 2 + 1]) / 3;
    if (w > 1 && w < 4 && t > 8) return 'black'; // 바퀴집·바닥 (코·꼬리 앞뒷면은 아래 끝까지 페인트)
    return 'paint';
  };
  const addTri = (a, b, c) => {
    if (area(a, b, c) < 1e-9) return;
    const fi = classify(a, b, c);
    tris.push([a, b, c, fi]);
  };
  for (let j = 0; j < nw - 1; j++) {
    yield;
    for (let i = 0; i < nt - 1; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i, j + 1), d = idx(i + 1, j + 1);
      let ad;
      const sAD = share(a, d), sBC = share(b, c);
      if (sAD && !sBC) ad = true;
      else if (sBC && !sAD) ad = false;
      else {
        const dAD = Math.hypot(P[a * 3] - P[d * 3], P[a * 3 + 1] - P[d * 3 + 1], P[a * 3 + 2] - P[d * 3 + 2]);
        const dBC = Math.hypot(P[b * 3] - P[c * 3], P[b * 3 + 1] - P[c * 3 + 1], P[b * 3 + 2] - P[c * 3 + 2]);
        ad = dAD <= dBC;
      }
      if (ad) { addTri(a, c, d); addTri(a, d, b); } else { addTri(a, c, b); addTri(b, c, d); }
    }
  }

  // ---------- 5) 내보내기 ----------
  const mb = new MeshBuilder();
  const maps = new Map();
  const cutAt = new Float32Array(N).fill(1);
  const lineF = F.filter((f) => f.line);
  for (let k = 0; k < N; k++) {
    if (!lineF.length) break;
    if (k % 1500 === 0) yield;
    const q = probeV(k);
    let m = 1;
    for (const f of lineF) {
      if (f.gate && !f.gate(q)) continue;
      m = Math.min(m, Math.abs(f.sd(q)));
    }
    cutAt[k] = m;
  }
  const emit = (mat, part, k, edge = 1) => {
    const key = mat + '|' + part;
    let m = maps.get(key);
    if (!m) { m = new Map(); maps.set(key, m); }
    let v = m.get(k);
    if (v === undefined) {
      v = mb.vert(mat, [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], [Nn[k * 3], Nn[k * 3 + 1], Nn[k * 3 + 2]], part, [tw[k * 2], tw[k * 2 + 1]], cutAt[k], edge);
      m.set(k, v);
    }
    return v;
  };
  const regions = new Map(); // 주머니(구멍 안쪽 벽·바닥)를 만들 삼각형 모음
  let n5 = 0;
  for (const [a, b, c, fi] of tris) {
    if (++n5 % 1500 === 0) yield;
    const f = fi >= 0 ? F[fi] : null;
    if (f && f.pocket) {
      if (!regions.has(fi)) regions.set(fi, []);
      regions.get(fi).push([a, b, c]);
    }
    if (f && f.kind === 'hole') continue;
    const mat = f && f.mat ? f.mat : defaultMat(a, b, c);
    const part = f && f.part ? PART[f.part] : PART.body;
    if (f && f.edge) {
      const ed = (k) => Math.abs(f.sd(probeV(k)));
      mb.tri(mat, emit(mat, part, a, ed(a)), emit(mat, part, b, ed(b)), emit(mat, part, c, ed(c)));
    } else mb.tri(mat, emit(mat, part, a), emit(mat, part, b), emit(mat, part, c));
  }

  yield;
  // ---------- 6) 주머니: 구멍·렌즈 뒤 벽과 바닥 ----------
  // (v0.038) 떨어지는 판(보닛·문·트렁크·범퍼)의 둘레 벽: 맞은편 삼각형이 같이 떨어지는 것(pocket.keep — 판 안 구멍·문 유리)이면 벽 없음,
  //   판끼리 맞닿은 곳은 한 번만 (번호가 작은 쪽)
  const ekN = (u, v) => (u < v ? u * N + v : v * N + u);
  const owners = new Map();
  for (const [a, b, c, fi] of tris) for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = ekN(u, v), l = owners.get(k); if (l) l.push(fi); else owners.set(k, [fi]); }
  const partOf = (fo) => (fo >= 0 ? (F[fo].pocket && F[fo].pocket.part && F[fo].kind !== 'panel' ? F[fo].pocket.part : F[fo].part || 'body') : 'body');
  const skipPanelEdge = (fi, u, v) => {
    const f = F[fi];
    if (f.kind !== 'panel') return false;
    const fo = (owners.get(ekN(u, v)) || []).find((x) => x !== fi);
    if (fo === undefined) return false;
    if (f.pocket.keep && f.pocket.keep.includes(partOf(fo))) return true;
    return fo >= 0 && F[fo].kind === 'panel' && F[fo].pocket && fo < fi;
  };
  for (const [fi, list] of regions) {
    const f = F[fi], pk = f.pocket;
    const depth = pk.depth;
    const part = PART[pk.part || f.part || 'body'];
    const off = (k) => [P[k * 3] - Nn[k * 3] * depth, P[k * 3 + 1] - Nn[k * 3 + 1] * depth, P[k * 3 + 2] - Nn[k * 3 + 2] * depth];
    // 바닥 (안쪽으로 밀어 넣은 같은 모양)
    if (pk.back) {
      const vm = new Map();
      const bv = (k) => {
        let v = vm.get(k);
        if (v === undefined) {
          const p = off(k);
          const uv = pk.uv === 'top' ? [p[0], p[2]] : pk.uv === 'side' ? [p[2], p[1]] : [p[0], p[1]];
          v = mb.vert(pk.back, p, [Nn[k * 3], Nn[k * 3 + 1], Nn[k * 3 + 2]], part, uv);
          vm.set(k, v);
        }
        return v;
      };
      for (const [a, b, c] of list) mb.tri(pk.back, bv(a), bv(b), bv(c));
    }
    if (pk.back2) {
      const vm = new Map(), d2 = pk.back2.depth;
      const bv = (k) => {
        let v = vm.get(k);
        if (v === undefined) {
          const p = [P[k * 3] - Nn[k * 3] * d2, P[k * 3 + 1] - Nn[k * 3 + 1] * d2, P[k * 3 + 2] - Nn[k * 3 + 2] * d2];
          v = mb.vert(pk.back2.mat, p, [Nn[k * 3], Nn[k * 3 + 1], Nn[k * 3 + 2]], part);
          vm.set(k, v);
        }
        return v;
      };
      for (const [a, b, c] of list) mb.tri(pk.back2.mat, bv(a), bv(b), bv(c));
    }
    // 벽: 한 번만 쓰인 모서리 = 테두리 (가운데 선 위 모서리는 빼고)
    const cnt = new Map();
    const ek = (u, v) => (u < v ? u * N + v : v * N + u);
    for (const [a, b, c] of list) for (const [u, v] of [[a, b], [b, c], [c, a]]) cnt.set(ek(u, v), (cnt.get(ek(u, v)) || 0) + 1);
    for (const [a, b, c] of list) {
      for (const [u, v] of [[a, b], [b, c], [c, a]]) {
        if (cnt.get(ek(u, v)) !== 1) continue;
        if (fixT[u] && fixT[v]) continue;
        if (skipPanelEdge(fi, u, v)) continue;
        const pu = [P[u * 3], P[u * 3 + 1], P[u * 3 + 2]], pv = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
        const qu = off(u), qv = off(v);
        // 면 법선 (구멍 안쪽을 봄)
        const e1 = [pv[0] - pu[0], pv[1] - pu[1], pv[2] - pu[2]], e2 = [qv[0] - pu[0], qv[1] - pu[1], qv[2] - pu[2]];
        let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
        const l = Math.hypot(nx, ny, nz) || 1;
        const n = [nx / l, ny / l, nz / l];
        const m = pk.wall;
        const i0 = mb.vert(m, pu, n, part, [0, 0]), i1 = mb.vert(m, pv, n, part, [1, 0]);
        const i2 = mb.vert(m, qv, n, part, [1, 1]), i3 = mb.vert(m, qu, n, part, [0, 1]);
        mb.tri(m, i0, i1, i2);
        mb.tri(m, i0, i2, i3);
      }
    }
  }
  return { mb, surface: S, grid: { nt, nw, T, W }, regions, P, Nn, tw, F };
}
