// 차 모양 계산용 작은 수학 도구 (순수 JS, three 없이 — 테스트에서도 씀)

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const sat = (x) => clamp(x, 0, 1);
export const smooth = (a, b, x) => { const k = sat((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// 단조 3차 보간: keys = [[x, y], ...] (x 오름차순). 꼭짓점 사이에서 넘치지 않음 (차 옆선·윗선용)
export function mono(keys) {
  const n = keys.length, X = keys.map((k) => k[0]), Y = keys.map((k) => k[1]);
  if (n === 1) return () => Y[0];
  const d = [], m = new Float64Array(n);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (x) => {
    if (x <= X[0]) return Y[0];
    if (x >= X[n - 1]) return Y[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (X[mid] <= x) lo = mid; else hi = mid; }
    const h = X[hi] - X[lo], s = (x - X[lo]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * Y[lo] + (s3 - 2 * s2 + s) * h * m[lo] + (-2 * s3 + 3 * s2) * Y[hi] + (s3 - s2) * h * m[hi];
  };
}

// 구심 Catmull-Rom 한 구간 (p1 → p2), 점은 길이 k짜리 배열. 꼬임·뾰족함 없음
export function crSeg(p0, p1, p2, p3, s, out) {
  const k = p1.length;
  const d01 = Math.sqrt(Math.sqrt(dist2(p0, p1))) || 1e-4;
  const d12 = Math.sqrt(Math.sqrt(dist2(p1, p2))) || 1e-4;
  const d23 = Math.sqrt(Math.sqrt(dist2(p2, p3))) || 1e-4;
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  for (let i = 0; i < k; i++) {
    const m1 = p2[i] - p1[i] + d12 * ((p1[i] - p0[i]) / d01 - (p2[i] - p0[i]) / (d01 + d12));
    const m2 = p2[i] - p1[i] + d12 * ((p3[i] - p2[i]) / d23 - (p3[i] - p1[i]) / (d12 + d23));
    out[i] = h00 * p1[i] + h10 * m1 + h01 * p2[i] + h11 * m2;
  }
  return out;
}
function dist2(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return s; }

// 3차 에르미트 (점 a → b, 접선 ta, tb)
export function hermite(a, ta, b, tb, s, out) {
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  for (let i = 0; i < a.length; i++) out[i] = h00 * a[i] + h10 * ta[i] + h01 * b[i] + h11 * tb[i];
  return out;
}

// ---------- 2D 거리 함수 (안 = 음수) ----------
// 다각형 (꼭짓점 [[x, y], ...], 볼록·오목 다 됨)
export function sdPoly(P, x, y) {
  let d = Infinity, s = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1];
    const wx = x - P[i][0], wy = y - P[i][1];
    const h = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    const bx = wx - ex * h, by = wy - ey * h;
    d = Math.min(d, bx * bx + by * by);
    const c1 = y >= P[i][1], c2 = y < P[j][1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

// 둥근 모서리 다각형: 꼭짓점마다 반지름 r(또는 r[i])로 깎아 호를 seg개 점으로
export function roundPoly(P, r, seg = 5) {
  const out = [], n = P.length;
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n];
    const rr = Array.isArray(r) ? r[i] : r;
    const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    const cosT = (ux * vx + uy * vy) / (lu * lv);
    const half = Math.acos(clamp(cosT, -1, 1)) / 2;
    if (rr <= 0 || half < 1e-3 || half > Math.PI / 2 - 1e-3) { out.push(b); continue; }
    const off = Math.min(rr / Math.tan(half), lu * 0.48, lv * 0.48);
    const p0 = [b[0] + (ux / lu) * off, b[1] + (uy / lu) * off];
    const p1 = [b[0] + (vx / lv) * off, b[1] + (vy / lv) * off];
    // 두 접점 사이를 2차 베지어로 (꼭짓점이 제어점)
    for (let k = 0; k <= seg; k++) {
      const s = k / seg, q = 1 - s;
      out.push([q * q * p0[0] + 2 * q * s * b[0] + s * s * p1[0], q * q * p0[1] + 2 * q * s * b[1] + s * s * p1[1]]);
    }
  }
  return out;
}

// 둥근 사각형 (가운데 cx, cy, 반폭 hx, hy, 모서리 r)
export function sdRect(x, y, cx, cy, hx, hy, r = 0) {
  const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// 부드러운 최대 (교집합 모서리를 반지름 k로 둥글게)
export function smax(a, b, k) {
  if (k <= 0) return Math.max(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}
export function smin(a, b, k) { return -smax(-a, -b, k); }

// 결정적 난수
export function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  scale: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};
