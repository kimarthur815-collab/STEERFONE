// 부품 모양 만드는 작은 도구들 (순수 JS): 격자 면, 돌림체(선반), 상자, 판 돌출, 관
import { v3 } from './math.js';

// 격자 점 pts[i][j], 법선 nrm[i][j] → 삼각형. 감기 방향은 법선을 보고 자동으로 맞춤
// uvs[i][j] (옵션), closeJ: j 방향 끝을 처음과 이음
export function emitGrid(mb, mat, part, pts, nrm, { uvs = null, closeJ = false, col = null } = {}) {
  const ni = pts.length, nj = pts[0].length;
  const id = [];
  for (let i = 0; i < ni; i++) {
    id.push([]);
    for (let j = 0; j < nj; j++) id[i].push(mb.vert(mat, pts[i][j], nrm[i][j], part, uvs ? uvs[i][j] : null, 1, 1, col));
  }
  const J = closeJ ? nj : nj - 1;
  for (let i = 0; i < ni - 1; i++) {
    for (let j = 0; j < J; j++) {
      const j1 = (j + 1) % nj;
      const a = [i, j], b = [i + 1, j], c = [i, j1], d = [i + 1, j1];
      triOriented(mb, mat, pts, nrm, id, a, b, d);
      triOriented(mb, mat, pts, nrm, id, a, d, c);
    }
  }
  return id;
}
function triOriented(mb, mat, pts, nrm, id, a, b, c) {
  const pa = pts[a[0]][a[1]], pb = pts[b[0]][b[1]], pc = pts[c[0]][c[1]];
  const f = v3.cross(v3.sub(pb, pa), v3.sub(pc, pa));
  if (v3.len(f) < 1e-14) return;
  const n = v3.add(v3.add(nrm[a[0]][a[1]], nrm[b[0]][b[1]]), nrm[c[0]][c[1]]);
  if (v3.dot(f, n) >= 0) mb.tri(mat, id[a[0]][a[1]], id[b[0]][b[1]], id[c[0]][c[1]]);
  else mb.tri(mat, id[a[0]][a[1]], id[c[0]][c[1]], id[b[0]][b[1]]);
}

// 평평한(각진) 다각형 면 하나: 점들 (볼록, 순서대로), 법선 n
export function emitFan(mb, mat, part, pts, n, uvFn = null) {
  const id = pts.map((p) => mb.vert(mat, p, n, part, uvFn ? uvFn(p) : null));
  for (let i = 1; i + 1 < pts.length; i++) {
    const f = v3.cross(v3.sub(pts[i], pts[0]), v3.sub(pts[i + 1], pts[0]));
    if (v3.dot(f, n) >= 0) mb.tri(mat, id[0], id[i], id[i + 1]);
    else mb.tri(mat, id[0], id[i + 1], id[i]);
  }
}

// 사각형 면 (네 점, 평평)
export function emitQuad(mb, mat, part, a, b, c, d, n = null, uv = null) {
  if (!n) n = v3.norm(v3.cross(v3.sub(b, a), v3.sub(d, a)));
  const i0 = mb.vert(mat, a, n, part, uv ? uv[0] : [0, 0]), i1 = mb.vert(mat, b, n, part, uv ? uv[1] : [1, 0]);
  const i2 = mb.vert(mat, c, n, part, uv ? uv[2] : [1, 1]), i3 = mb.vert(mat, d, n, part, uv ? uv[3] : [0, 1]);
  const f = v3.cross(v3.sub(b, a), v3.sub(c, a));
  if (v3.dot(f, n) >= 0) { mb.tri(mat, i0, i1, i2); mb.tri(mat, i0, i2, i3); } else { mb.tri(mat, i0, i2, i1); mb.tri(mat, i0, i3, i2); }
}

// 돌림체: 옆모양 prof = [[r, a], ...] (r 반지름, a 축 방향), 축 = frame.ax (단위벡터), 가운데 frame.c
// 각 th0~th1을 seg 칸으로. smooth = true면 옆모양을 따라 법선을 부드럽게, 아니면 마디마다 각지게
export function lathe(mb, mat, part, prof, frame, seg, { th0 = 0, th1 = Math.PI * 2, smooth = true, uv = null, col = null, flip = false } = {}) {
  const { c, ax, u, v } = frame; // u, v: 축에 수직인 두 방향 (θ = 0 → u)
  // 닫힌 돌림체도 이음매에 정점을 한 줄 더 둠 (같은 자리, uv만 끝값): 텍스처가 이음매 한 칸에 몰리지 않게
  const closed = false;
  const nj = seg + 1;
  // 옆모양 접선 → (r, a) 평면 법선
  const pn = prof.map((p, i) => {
    const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)];
    const dr = b[0] - a[0], da = b[1] - a[1];
    const l = Math.hypot(dr, da) || 1;
    return flip ? [-da / l, dr / l] : [da / l, -dr / l];
  });
  const rows = smooth ? prof.map((p, i) => [p, pn[i]]) : null;
  const build = (list) => {
    const pts = [], nrm = [], uvs = [];
    list.forEach(([p, n], i) => {
      pts.push([]); nrm.push([]); uvs.push([]);
      for (let j = 0; j < nj; j++) {
        const th = th0 + ((th1 - th0) * j) / seg;
        const cs = Math.cos(th), sn = Math.sin(th);
        const rd = [u[0] * cs + v[0] * sn, u[1] * cs + v[1] * sn, u[2] * cs + v[2] * sn];
        pts[i].push([c[0] + rd[0] * p[0] + ax[0] * p[1], c[1] + rd[1] * p[0] + ax[1] * p[1], c[2] + rd[2] * p[0] + ax[2] * p[1]]);
        nrm[i].push(v3.norm([rd[0] * n[0] + ax[0] * n[1], rd[1] * n[0] + ax[1] * n[1], rd[2] * n[0] + ax[2] * n[1]]));
        uvs[i].push(uv ? uv(i, j / seg, p) : [j / seg, i / (list.length - 1)]);
      }
    });
    emitGrid(mb, mat, part, pts, nrm, { uvs, closeJ: closed, col });
  };
  if (smooth) build(rows);
  else {
    for (let i = 0; i + 1 < prof.length; i++) {
      const a = prof[i], b = prof[i + 1];
      const dr = b[0] - a[0], da = b[1] - a[1], l = Math.hypot(dr, da) || 1;
      const n = flip ? [-da / l, dr / l] : [da / l, -dr / l];
      build([[a, n], [b, n]]);
    }
  }
}

// 축 방향 ax에서 서로 수직인 두 방향
export function basisFor(ax) {
  const a = v3.norm(ax);
  const t = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = v3.norm(v3.cross(t, a));
  const v = v3.cross(a, u);
  return { ax: a, u, v };
}

// 상자: 가운데 c, 크기 s = [sx, sy, sz], 방향 = 세 축 (기본 xyz)
export function box(mb, mat, part, c, s, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], col = null) {
  const [X, Y, Z] = axes, h = s.map((v) => v / 2);
  const P = (i, j, k) => [0, 1, 2].map((q) => c[q] + X[q] * h[0] * i + Y[q] * h[1] * j + Z[q] * h[2] * k);
  const faces = [
    [X, [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)]], [X.map((v) => -v), [P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)]],
    [Y, [P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)]], [Y.map((v) => -v), [P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1)]],
    [Z, [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)]], [Z.map((v) => -v), [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)]],
  ];
  for (const [n, q] of faces) {
    const i = q.map((p) => mb.vert(mat, p, n, part, null, 1, 1, col));
    const f = v3.cross(v3.sub(q[1], q[0]), v3.sub(q[2], q[0]));
    if (v3.dot(f, n) >= 0) { mb.tri(mat, i[0], i[1], i[2]); mb.tri(mat, i[0], i[2], i[3]); } else { mb.tri(mat, i[0], i[2], i[1]); mb.tri(mat, i[0], i[3], i[2]); }
  }
}

// 다각형 판 돌출: 2D 점들 poly (볼록·오목 다 됨 — 귀 자르기), 평면 frame {o, u, v} (u, v: 판 위 두 방향), 두께 th (판 법선 쪽으로)
// round: 옆면 법선을 부드럽게. uvScale: uv = 판 위 좌표 × 이 값
export function plate(mb, mat, part, poly, frame, th, { uvScale = 1, sides = true, col = null } = {}) {
  const { o, u, v } = frame;
  const n = v3.norm(v3.cross(u, v));
  const P = (p, k) => [0, 1, 2].map((q) => o[q] + u[q] * p[0] + v[q] * p[1] + n[q] * th * k);
  // 다각형이 반시계(판 법선 기준)가 되게
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const pp = area < 0 ? [...poly].reverse() : poly;
  const tris = earcut2(pp);
  for (const [k, nn] of [[1, n], [0, n.map((x) => -x)]]) {
    const id = pp.map((p) => mb.vert(mat, P(p, k), nn, part, [p[0] * uvScale, p[1] * uvScale], 1, 1, col));
    for (const [a, b, c] of tris) { if (k) mb.tri(mat, id[a], id[b], id[c]); else mb.tri(mat, id[a], id[c], id[b]); }
  }
  if (!sides) return;
  for (let i = 0; i < pp.length; i++) {
    const a = pp[i], b = pp[(i + 1) % pp.length];
    const e = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...e) || 1;
    const sn = [e[1] / l, -e[0] / l]; // 바깥쪽 (반시계 다각형)
    const nn = v3.norm([0, 1, 2].map((q) => u[q] * sn[0] + v[q] * sn[1]));
    emitQuad(mb, mat, part, P(a, 0), P(b, 0), P(b, 1), P(a, 1), nn, [[0, 0], [l * uvScale, 0], [l * uvScale, th * uvScale], [0, th * uvScale]]);
  }
}

// 귀 자르기 삼각분할 (반시계 다각형)
export function earcut2(P) {
  const n = P.length, idx = [...Array(n).keys()], out = [];
  const cross = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  const inside = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i - 1 + idx.length) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cross(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const k of idx) if (k !== a && k !== b && k !== c && inside(k, a, b, c)) { ok = false; break; }
      if (!ok) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

// 관: 점들을 따라 반지름 r, 둘레 seg칸 (끝은 막지 않음)
export function tube(mb, mat, part, pts, r, seg = 8, col = null) {
  const rows = [], nrm = [];
  let prevU = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const t = v3.norm(v3.sub(b, a));
    let u;
    if (!prevU) u = basisFor(t).u;
    else { u = v3.norm(v3.sub(prevU, v3.scale(t, v3.dot(prevU, t)))); }
    prevU = u;
    const v = v3.cross(t, u);
    rows.push([]); nrm.push([]);
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
      const d = [u[0] * cs + v[0] * sn, u[1] * cs + v[1] * sn, u[2] * cs + v[2] * sn];
      rows[i].push(v3.add(pts[i], v3.scale(d, r)));
      nrm[i].push(d);
    }
  }
  emitGrid(mb, mat, part, rows, nrm, { closeJ: true, col });
}

// 부드러운 점열 (Catmull-Rom 비슷하게 각 구간 n등분)
export function smoothPath(pts, n = 6) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const s = k / n, s2 = s * s, s3 = s2 * s;
      out.push([0, 1, 2].map((q) => 0.5 * (2 * p1[q] + (-p0[q] + p2[q]) * s + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * s2 + (-p0[q] + 3 * p1[q] - 3 * p2[q] + p3[q]) * s3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
