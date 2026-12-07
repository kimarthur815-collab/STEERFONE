// 운전석 소품용 모양 (v0.022 핸들·거울 후보, 순수 JS): 모서리를 둥글게 깎은 판, 단면이 바뀌는 관(손잡이·테), 톱니 다이얼
import { emitGrid, earcut2 } from './geom.js';
import { v3 } from './math.js';

// 판: 2D 외곽선 poly (frame {o, u, v} 위, 법선 n = u×v), 깊이 c0(뒤) ~ c1(앞), 앞·뒤 모서리를 반지름 bf·bb로 둥글게
// uvScale: uv = 판 위 좌표 × 이 값 (탄소는 차 좌표로 무늬를 읽어서 상관없음)
export function slab(mb, mat, part, poly, frame, c0, c1, { bf = 0.003, bb = 0.0015, seg = 3, col = null, uvScale = 1, back = true } = {}) {
  const { o, u, v } = frame;
  const n = v3.norm(v3.cross(u, v));
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const P = area < 0 ? [...poly].reverse() : poly;
  const N = P.length;
  // 꼭짓점마다 바깥 방향 (2D) + 안쪽으로 줄일 때 배율
  const out = P.map((p, i) => {
    const a = P[(i - 1 + N) % N], b = P[(i + 1) % N];
    const e0 = [p[0] - a[0], p[1] - a[1]], e1 = [b[0] - p[0], b[1] - p[1]];
    const l0 = Math.hypot(...e0) || 1, l1 = Math.hypot(...e1) || 1;
    const n0 = [e0[1] / l0, -e0[0] / l0], n1 = [e1[1] / l1, -e1[0] / l1];
    let m = [n0[0] + n1[0], n0[1] + n1[1]];
    const lm = Math.hypot(...m) || 1;
    m = [m[0] / lm, m[1] / lm];
    const k = 1 / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    return [m[0], m[1], k];
  });
  const at = (i, inset, depth) => {
    const p = P[i], q = out[i];
    const x = p[0] - q[0] * q[2] * inset, y = p[1] - q[1] * q[2] * inset;
    return [o[0] + u[0] * x + v[0] * y + n[0] * depth, o[1] + u[1] * x + v[1] * y + n[1] * depth, o[2] + u[2] * x + v[2] * y + n[2] * depth];
  };
  const dirOut = (i) => v3.norm([u[0] * out[i][0] + v[0] * out[i][1], u[1] * out[i][0] + v[1] * out[i][1], u[2] * out[i][0] + v[2] * out[i][1]]);
  const rows = [], nrm = [], uvs = [];
  const ring = (inset, depth, fn) => {
    rows.push(P.map((p, i) => at(i, inset, depth)));
    nrm.push(P.map((p, i) => fn(dirOut(i))));
    uvs.push(P.map((p) => [p[0] * uvScale, p[1] * uvScale]));
  };
  for (let k = 0; k <= seg; k++) {
    const f = (k / seg) * (Math.PI / 2);
    ring(bb * (1 - Math.sin(f)), c0 + bb * (1 - Math.cos(f)), (d) => v3.norm(v3.sub(v3.scale(d, Math.sin(f)), v3.scale(n, Math.cos(f)))));
  }
  for (let k = 0; k <= seg; k++) {
    const f = (k / seg) * (Math.PI / 2);
    ring(bf * (1 - Math.cos(f)), c1 - bf + bf * Math.sin(f), (d) => v3.norm(v3.add(v3.scale(d, Math.cos(f)), v3.scale(n, Math.sin(f)))));
  }
  emitGrid(mb, mat, part, rows, nrm, { closeJ: true, col, uvs });
  // 앞·뒤 면 (안쪽으로 줄인 외곽선)
  const tris = earcut2(P);
  const cap = (inset, depth, nn, flip) => {
    const id = P.map((p, i) => mb.vert(mat, at(i, inset, depth), nn, part, [p[0] * uvScale, p[1] * uvScale], 1, 1, col));
    for (const [a, b, c] of tris) { if (flip) mb.tri(mat, id[a], id[c], id[b]); else mb.tri(mat, id[a], id[b], id[c]); }
  };
  cap(bf, c1, n, false);
  if (back) cap(bb, c0, v3.scale(n, -1), true);
}

// 관: 길 path(점들)를 따라 단면 sec(t, θ) → [x, y] (x = 옆 U, y = ref 쪽 V), closed: 고리
// ref: 단면 y가 향할 방향 (예: 핸들 면 법선), col(t, θ): 정점 색, caps: 열린 길 양 끝을 둥글게 막음
export function loft(mb, mat, part, path, ref, sec, { nTh = 16, closed = false, col = null, caps = true, capSeg = 4 } = {}) {
  const M = path.length;
  const rows = [], nrm = [], cols = [];
  const frame = (i) => {
    const a = path[closed ? (i - 1 + M) % M : Math.max(0, i - 1)], b = path[closed ? (i + 1) % M : Math.min(M - 1, i + 1)];
    const T = v3.norm(v3.sub(b, a));
    const U = v3.norm(v3.cross(ref, T)), V = v3.cross(T, U);
    return { T, U, V };
  };
  const ringAt = (i, t, scale, shift, bendN) => {
    const { T, U, V } = frame(i);
    const r = [], nn = [], cc = [];
    for (let j = 0; j <= nTh; j++) {
      const th = (j / nTh) * Math.PI * 2;
      const [x, y] = sec(t, th);
      // 단면 법선: 단면 곡선의 바깥 (수치로)
      const e = 1e-3, [x1, y1] = sec(t, th + e), [x0, y0] = sec(t, th - e);
      const tx = x1 - x0, ty = y1 - y0;
      let nx = ty, ny = -tx;
      if (nx * x + ny * y < 0) { nx = -nx; ny = -ny; }
      const l = Math.hypot(nx, ny) || 1;
      const p = v3.add(v3.add(v3.add(path[i], v3.scale(U, x * scale)), v3.scale(V, y * scale)), v3.scale(T, shift));
      let q = v3.add(v3.scale(U, nx / l), v3.scale(V, ny / l));
      if (bendN) q = v3.norm(v3.add(v3.scale(q, bendN[0]), v3.scale(T, bendN[1])));
      r.push(p); nn.push(q); cc.push(col ? col(t, th) : null);
    }
    rows.push(r); nrm.push(nn); cols.push(cc);
  };
  const tOf = (i) => (closed ? i / M : i / (M - 1));
  if (caps && !closed) for (let k = capSeg; k >= 1; k--) { const f = (k / capSeg) * (Math.PI / 2); ringAt(0, 0, Math.cos(f) + 1e-3, -Math.sin(f) * 0.6 * secR(sec, 0), [Math.cos(f), -Math.sin(f)]); }
  for (let i = 0; i < M; i++) ringAt(i, tOf(i), 1, 0, null);
  if (closed) ringAt(0, 1, 1, 0, null);
  if (caps && !closed) for (let k = 1; k <= capSeg; k++) { const f = (k / capSeg) * (Math.PI / 2); ringAt(M - 1, 1, Math.cos(f) + 1e-3, Math.sin(f) * 0.6 * secR(sec, 1), [Math.cos(f), Math.sin(f)]); }
  // 정점 색이 있으면 줄마다 따로 (emitGrid는 col 하나라서 직접)
  if (!col) { emitGrid(mb, mat, part, rows, nrm, { closeJ: false }); return; }
  const ni = rows.length, nj = rows[0].length, id = [];
  for (let i = 0; i < ni; i++) { id.push([]); for (let j = 0; j < nj; j++) id[i].push(mb.vert(mat, rows[i][j], nrm[i][j], part, [j / (nj - 1), i / (ni - 1)], 1, 1, cols[i][j])); }
  for (let i = 0; i < ni - 1; i++) {
    for (let j = 0; j < nj - 1; j++) {
      const a = [i, j], b = [i + 1, j], c = [i, j + 1], d = [i + 1, j + 1];
      triO(mb, mat, rows, nrm, id, a, b, d);
      triO(mb, mat, rows, nrm, id, a, d, c);
    }
  }
}
const secR = (sec, t) => { let r = 0; for (let k = 0; k < 8; k++) { const [x, y] = sec(t, (k / 8) * Math.PI * 2); r = Math.max(r, Math.hypot(x, y)); } return r; };
function triO(mb, mat, pts, nrm, id, a, b, c) {
  const pa = pts[a[0]][a[1]], pb = pts[b[0]][b[1]], pc = pts[c[0]][c[1]];
  const f = v3.cross(v3.sub(pb, pa), v3.sub(pc, pa));
  if (v3.len(f) < 1e-14) return;
  const nn = v3.add(v3.add(nrm[a[0]][a[1]], nrm[b[0]][b[1]]), nrm[c[0]][c[1]]);
  if (v3.dot(f, nn) >= 0) mb.tri(mat, id[a[0]][a[1]], id[b[0]][b[1]], id[c[0]][c[1]]);
  else mb.tri(mat, id[a[0]][a[1]], id[c[0]][c[1]], id[b[0]][b[1]]);
}

// 톱니 다이얼 (알루미늄 손잡이): 가운데 c, 축 ax (운전자 쪽), 반지름 r, 높이 h, 톱니 n개 + 윗면 + 모서리 깎음
export function knurl(mb, mat, part, c, ax, r, h, n, { u, v } = {}) {
  const A = v3.norm(ax);
  if (!u) { const t = Math.abs(A[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; u = v3.norm(v3.cross(t, A)); v = v3.cross(A, u); }
  const K = n * 2;
  const rad = (k) => (k % 2 ? r * 0.955 : r);
  const P = (k, rr, a) => { const th = (k / K) * Math.PI * 2; return v3.add(v3.add(c, v3.scale(v3.add(v3.scale(u, Math.cos(th)), v3.scale(v, Math.sin(th))), rr)), v3.scale(A, a)); };
  const D = (k) => { const th = (k / K) * Math.PI * 2; return v3.add(v3.scale(u, Math.cos(th)), v3.scale(v, Math.sin(th))); };
  // 옆면 (톱니)
  const rows = [[], []], nrm = [[], []];
  for (let k = 0; k <= K; k++) {
    const d = D(k), side = v3.norm(v3.add(d, v3.scale(v3.cross(A, d), k % 2 ? 0.35 : -0.35)));
    rows[0].push(P(k, rad(k), 0)); rows[1].push(P(k, rad(k), h * 0.86));
    nrm[0].push(side); nrm[1].push(side);
  }
  emitGrid(mb, mat, part, rows, nrm);
  // 위 모서리 깎음 + 윗면
  const r2 = [[], []], n2 = [[], []];
  for (let k = 0; k <= K; k++) { r2[0].push(P(k, rad(k), h * 0.86)); r2[1].push(P(k, r * 0.86, h)); const d = D(k); const q = v3.norm(v3.add(d, A)); n2[0].push(q); n2[1].push(q); }
  emitGrid(mb, mat, part, r2, n2);
  const top = v3.add(c, v3.scale(A, h)), ic = mb.vert(mat, top, A, part);
  const ids = [];
  for (let k = 0; k <= K; k++) ids.push(mb.vert(mat, P(k, r * 0.86, h), A, part));
  for (let k = 0; k < K; k++) {
    const f = v3.cross(v3.sub(P(k, r, h), top), v3.sub(P(k + 1, r, h), top));
    if (v3.dot(f, A) >= 0) mb.tri(mat, ic, ids[k], ids[k + 1]); else mb.tri(mat, ic, ids[k + 1], ids[k]);
  }
}

// 핸들 면 위 네모 그림 (글씨·눈금): 가운데 p, 가로 방향 ua, 세로 방향 ub, 크기 w·h, uv 네모 [u0, v0, u1, v1]
export function decalQuad(mb, part, p, ua, ub, w, h, uvr, n) {
  const q = (x, y) => v3.add(v3.add(p, v3.scale(ua, x * w / 2)), v3.scale(ub, y * h / 2));
  const [u0, v0, u1, v1] = uvr;
  const a = mb.vert('decal', q(-1, -1), n, part, [u0, v0]), b = mb.vert('decal', q(1, -1), n, part, [u1, v0]);
  const c = mb.vert('decal', q(1, 1), n, part, [u1, v1]), d = mb.vert('decal', q(-1, 1), n, part, [u0, v1]);
  const f = v3.cross(v3.sub(q(1, -1), q(-1, -1)), v3.sub(q(1, 1), q(-1, -1)));
  if (v3.dot(f, n) >= 0) { mb.tri('decal', a, b, c); mb.tri('decal', a, c, d); } else { mb.tri('decal', a, c, b); mb.tri('decal', a, d, c); }
}

// 테(액자): 바깥 외곽선 outer, 안 외곽선 inner (점 개수 같아야 함 — 같은 seg로 만든 둥근 사각형), 깊이 c0 ~ c1, 앞 모서리를 r로 둥글게
// 바깥 옆면 → 앞면(고리) → 안 옆면을 한 격자로
export function bezel(mb, mat, part, outer, inner, frame, c0, c1, { r = 0.0012, seg = 2, col = null } = {}) {
  const { o, u, v } = frame;
  const n = v3.norm(v3.cross(u, v));
  const ccw = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a < 0 ? [...P].reverse() : P; };
  const O = ccw(outer), I = ccw(inner);
  const nrm2 = (P) => P.map((p, i) => {
    const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length];
    const e = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...e) || 1;
    return [e[1] / l, -e[0] / l];
  });
  const NO = nrm2(O), NI = nrm2(I);
  const W = (p, d2, inset, depth) => {
    const x = p[0] - d2[0] * inset, y = p[1] - d2[1] * inset;
    return [o[0] + u[0] * x + v[0] * y + n[0] * depth, o[1] + u[1] * x + v[1] * y + n[1] * depth, o[2] + u[2] * x + v[2] * y + n[2] * depth];
  };
  const D3 = (d2) => v3.norm([u[0] * d2[0] + v[0] * d2[1], u[1] * d2[0] + v[1] * d2[1], u[2] * d2[0] + v[2] * d2[1]]);
  const rows = [], nr = [];
  rows.push(O.map((p, i) => W(p, NO[i], 0, c0))); nr.push(O.map((p, i) => D3(NO[i])));
  for (let k = 0; k <= seg; k++) {
    const f = (k / seg) * (Math.PI / 2);
    rows.push(O.map((p, i) => W(p, NO[i], r * (1 - Math.cos(f)), c1 - r + r * Math.sin(f))));
    nr.push(O.map((p, i) => v3.norm(v3.add(v3.scale(D3(NO[i]), Math.cos(f)), v3.scale(n, Math.sin(f))))));
  }
  for (let k = seg; k >= 0; k--) {
    const f = (k / seg) * (Math.PI / 2);
    rows.push(I.map((p, i) => W(p, NI[i], -r * (1 - Math.cos(f)), c1 - r + r * Math.sin(f))));
    nr.push(I.map((p, i) => v3.norm(v3.add(v3.scale(D3(NI[i]), -Math.cos(f)), v3.scale(n, Math.sin(f))))));
  }
  rows.push(I.map((p, i) => W(p, NI[i], 0, c0))); nr.push(I.map((p, i) => v3.scale(D3(NI[i]), -1)));
  emitGrid(mb, mat, part, rows, nr, { closeJ: true, col });
}
