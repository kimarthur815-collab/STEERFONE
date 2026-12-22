// 도시 건물의 부딪히는 자리: 그물을 차 높이에서 잘라 보이는 벽을 따라 둥근 기둥을 붙임 (안 보이는 벽·그냥 통과되는 벽이 없게). 순수 JS
import { SHAPES, shapeGeo } from './cityshape.js';
import { PART } from './citygeo.js';

const THIN = new Set([PART.led, PART.led2, PART.lamp, PART.lantern, PART.plant]); // 네온 관·전구·풀은 안 부딪힘

// 건물 b를 높이 z에서 자른 벽의 점들 [x, y, 바깥쪽 nx, ny] (게임 좌표, 점 사이 step m)
function cut(b, z, step, q) {
  const S = SHAPES[b.k], G = shapeGeo(b.k, q), P = G.P, N = G.N, A = G.A, I = G.I, sx = b.w / S.W, sz = b.d / S.D, y = ((z - b.z) * S.H) / b.h, c = Math.cos(b.a + Math.PI / 2), s = Math.sin(b.a + Math.PI / 2), out = [], X = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let t = 0; t < I.length; t += 3) {
    if (THIN.has(A[I[t] * 4 + 3])) continue; let n = 0;
    for (let q = 0; q < 3; q++) { const i = I[t + q], j = I[t + ((q + 1) % 3)], a = P[i * 3 + 1], e = P[j * 3 + 1]; if (a < y === e < y) continue; const k = (y - a) / (e - a); for (const [o, V, d] of [[0, P, 0], [1, P, 2], [2, N, 0], [3, N, 2]]) X[n * 4 + o] = V[i * 3 + d] + (V[j * 3 + d] - V[i * 3 + d]) * k; n++; }
    if (n < 2) continue; const m = Math.max(1, Math.ceil(Math.hypot((X[4] - X[0]) * sx, (X[5] - X[1]) * sz) / step));
    for (let q = 0; q <= m; q++) { const k = q / m, lx = (X[0] + (X[4] - X[0]) * k) * sx, lz = (X[1] + (X[5] - X[1]) * k) * sz, nx = (X[2] + (X[6] - X[2]) * k) / sx, nz = (X[3] + (X[7] - X[3]) * k) / sz, l = Math.hypot(nx, nz); if (l * Math.min(sx, sz) > 0.3) out.push([b.x + lx * c + lz * s, b.y + lx * s - lz * c, (nx * c + nz * s) / l, (nx * s - nz * c) / l]); }
  }
  return out;
}
// 벽 점마다 안쪽에 붙는 기둥 [x, y, r]: 다른 벽 밖으로 안 나오는 가장 큰 것. 이미 덮인 점은 건너뜀 (tol: 이만큼 m까지 울퉁불퉁해도 됨). q: 화면에 그리는 자세함
export function wallPosts(b, z, q = 2, far = false) {
  const T = cut(b, z, far ? 2.2 : 0.45, q), R = far ? [8, 4, 2, 0.8] : [3, 1.6, 0.9, 0.45, 0.22], tol = far ? 0.9 : 0.2, C = R[0], cell = new Map(), key = (x, y) => Math.floor(x / C) * 8191 + Math.floor(y / C), out = [];
  for (const p of T) { const k = key(p[0], p[1]); if (!cell.has(k)) cell.set(k, { p: [], o: [] }); cell.get(k).p.push(p); }
  const near = (x, y, f) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const e = cell.get(key(x + i * C, y + j * C)); if (e && f(e)) return true; } return false; };
  for (const [x, y, nx, ny] of T) {
    if (near(x, y, (e) => e.o.some((o) => Math.hypot(o[0] - x, o[1] - y) < o[2] + tol))) continue;
    const r = R.find((r, i) => i === R.length - 1 || !near(x - nx * r, y - ny * r, (e) => e.p.some((q) => Math.hypot(q[0] - x + nx * r, q[1] - y + ny * r) < r - 0.25 - tol * 0.2))), o = [x - nx * r, y - ny * r, r], k = key(o[0], o[1]);
    out.push(o); if (!cell.has(k)) cell.set(k, { p: [], o: [] }); cell.get(k).o.push(o);
  }
  return out;
}
