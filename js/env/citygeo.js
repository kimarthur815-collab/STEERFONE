// 도시 맵의 그물 만들기 도구 (2026-12-22 사용자 "디테일이 좀 아쉬운데 너무 네모네모야" → 상자 대신 휘고 비틀린 모양)
//   점마다 [a0, a1, a2, 부분 번호]를 같이 둠. 유리: 유리 칸 번호 · 층 번호 · 칸 너비(m) / 나머지: 따라간 길이(m) · 가로지른 몫 · LED가 번진 몫
export const PART = { glass: 0, shell: 1, metal: 2, led: 3, led2: 4, roof: 5, lamp: 6, pod: 7, shop: 8, plant: 9, lantern: 10, vend: 11, white: 12 };
// 네온 색 열 가지 (셰이더 LEDC와 같은 차례): 파랑 하늘 보라 분홍 빨강 주황 금 초록 청록 흰분홍. 값은 (번호 + 0.5) / 10
export const LEDC = [[0.07, 0.3, 1], [0.05, 0.62, 1], [0.42, 0.1, 1], [1, 0.07, 0.62], [1, 0.05, 0.09], [1, 0.34, 0.05], [1, 0.7, 0.12], [0.08, 1, 0.34], [0.04, 0.95, 0.7], [1, 0.78, 0.92]];
export const HUE = { blue: 0.05, cyan: 0.15, violet: 0.25, pink: 0.35, red: 0.45, orange: 0.55, gold: 0.65, green: 0.75, teal: 0.85, white: 0.95 };
export const TAU = Math.PI * 2;
export const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
export const sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const fn = (x) => (typeof x === 'function' ? x : () => x), unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Geo {
  constructor(q = 2) { this.q = q; this.P = []; this.N = []; this.A = []; this.I = []; } // q 자세함: 2 가까이 · 1 중간 · 0 멀리
  pick(a, b, c) { return this.q > 1 ? a : this.q ? b : c; }
  get tris() { return this.I.length / 3; }
  // 삼각형: 앞면이 점 법선 쪽을 보게 저절로 뒤집음
  tri(a, b, c) {
    const P = this.P, N = this.N, x = P[a * 3], y = P[a * 3 + 1], z = P[a * 3 + 2], n = cross([P[b * 3] - x, P[b * 3 + 1] - y, P[b * 3 + 2] - z], [P[c * 3] - x, P[c * 3 + 1] - y, P[c * 3 + 2] - z]);
    if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-9) return;
    const d = n[0] * (N[a * 3] + N[b * 3] + N[c * 3]) + n[1] * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + n[2] * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (d < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
  }
  pt(p, n, a) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.A.push(a[0], a[1], a[2], a[3]); return this.P.length / 3 - 1; }
  join(o) { const b = this.P.length / 3; for (const k of ['P', 'N', 'A']) for (const x of o[k]) this[k].push(x); for (const i of o.I) this.I.push(i + b); }
  // 격자 면: f(i, j) → [점, 법선, a]
  grid(nu, nv, f) { const b = this.P.length / 3, w = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.pt(...f(i, j)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * w + i; this.tri(a, a + 1, a + w); this.tri(a + w, a + 1, a + w + 1); } }
  // 휜 면: f(u, v) → 점 (u는 위에서 봐서 바깥이 오른쪽인 쪽으로 돎). part 0이면 유리: np칸 · 층 높이 fh
  surf(f, nu, nv, { np = 1, fh = 4.2, part = 0, glow = 0, u0 = 0, u1 = 1, v0 = 0, v1 = 1, flip = 1, y0 = 0 } = {}) {
    const g = fn(glow), e = 0.2 * (u1 - u0) / nu, h = 0.2 * (v1 - v0) / Math.max(nv, 3), gl = part === PART.glass || part === PART.shop;
    this.grid(nu, nv, (i, j) => {
      const u = u0 + ((u1 - u0) * i) / nu, v = v0 + ((v1 - v0) * j) / nv, p = f(u, v), a = f(u - e, v), b = f(u + e, v), c = f(u, Math.max(v - h, v0)), d = f(u, Math.min(v + h, v1)), du = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dv = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      let n = cross(dv, du); if (Math.hypot(...n) < 1e-9) n = [du[2], 0, -du[0]]; n = unit(n).map((x) => x * flip);
      return [p, n, gl ? [u * np, (p[1] - y0) / fh, Math.hypot(...du) / (2 * e) / np, part] : [u * np, v, g(u, v), part]];
    });
  }
  // 관: 점들을 따라 (r은 수나 함수)
  tube(pts, r, sides = 6, { part = PART.metal, glow = 0, closed = false } = {}) {
    const n = pts.length, R = fn(r), W = fn(glow), F = []; let a = null, len = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], o = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], d = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      if (!a) a = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const k = a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; a = unit([a[0] - d[0] * k, a[1] - d[1] * k, a[2] - d[2] * k]); if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      F.push([p, a, cross(d, a), len]);
    }
    if (closed) F.push([F[0][0], F[0][1], F[0][2], len + 1]);
    if (this.q < 2 && (part === PART.led || part === PART.led2 || part === PART.white)) { // 조금만 멀어도 네온 관은 늘 카메라를 보는 띠 하나로 (셰이더가 폄: js/env/cityglass.js VERT). 법선 = 관이 가는 쪽, 둘째 값 = ±(10 + 굵기 m)
      const b = this.P.length / 3, m = F.length - 1, k = this.q ? 0.95 : 0.82; for (let j = 0; j <= m; j++) { const [p, x, y, l] = F[j], d = cross(x, y), r = 10 + R(j / m) * k, g = W(j / m); this.pt(p, d, [l, -r, g, part]); this.pt(p, d, [l, r, g, part]); if (j) { const e = b + j * 2; this.I.push(e - 2, e, e - 1, e, e + 1, e - 1); } } return;
    }
    const lit = part === PART.led || part === PART.led2 || part === PART.white ? 6 : 0; // (6을 더해 두면 셰이더가 둥근 관인 줄 앎)
    this.grid(sides, F.length - 1, (i, j) => { const [p, x, y, l] = F[j], t = (i / sides) * TAU, c = Math.cos(t), s = Math.sin(t), nn = [x[0] * c + y[0] * s, x[1] * c + y[1] * s, x[2] * c + y[2] * s], k = R(j / (F.length - 1)); return [[p[0] + nn[0] * k, p[1] + nn[1] * k, p[2] + nn[2] * k], nn, [l, lit + i / sides, W(j / (F.length - 1)), part]]; });
  }
  // 상자 (y = 바닥, 밑면 없음), 원기둥·원뿔 (y = 바닥)
  box(x, y, z, w, h, d, yaw = 0, part = PART.metal, glow = 0, bottom = false) {
    const c = Math.cos(yaw), s = Math.sin(yaw), T = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], D = (a, e) => [a * c + e * s, 0, -a * s + e * c];
    for (const [nx, nz, half, wide] of [[1, 0, w / 2, d], [-1, 0, w / 2, d], [0, 1, d / 2, w], [0, -1, d / 2, w]]) this.grid(1, 1, (i, j) => { const k = (i - 0.5) * wide; return [nx ? T(nx * half, j * h, k) : T(k, j * h, nz * half), D(nx, nz), [i * wide, j, glow, part]]; });
    for (const e of bottom ? [1, 0] : [1]) this.grid(1, 1, (i, j) => [T((i - 0.5) * w, e * h, (j - 0.5) * d), [0, e ? 1 : -1, 0], [i * w, 1 - j, glow, part]]);
  }
  cyl(x, y, z, r0, r1, h, n = 10, part = PART.metal, cap = true, glow = 0) {
    const t = Math.atan2(r0 - r1, h), ct = Math.cos(t), st = Math.sin(t); this.grid(n, 1, (i, j) => { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), r = j ? r1 : r0; return [[x + c * r, y + j * h, z + s * r], [c * ct, st, s * ct], [a * r, j, glow, part]]; });
    if (cap && r1 > 0.05) this.fan(Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1]; }), [0, 1, 0], part, glow);
  }
  // 닫힌 둘레를 가운데 점으로 덮음
  fan(loop, n, part = PART.roof, glow = 0, a = null) { let c = [0, 0, 0]; for (const p of loop) for (let k = 0; k < 3; k++) c[k] += p[k] / loop.length; const m = this.pt(c, n, a ? a(-1) : [0, 1, glow, part]), b = loop.map((p, i) => this.pt(p, n, a ? a(i) : [i, 0, glow, part])); for (let i = 0; i < b.length; i++) this.tri(m, b[i], b[(i + 1) % b.length]); }
  // 납작한 면 하나 (볼록한 다각형, 유리면 세상 가로·세로 자리로 칸을 나눔)
  face(pts, n, part = PART.glass, pw = 2.8, fh = 4.2) { const t = unit([-n[2], 0, n[0]]), ids = pts.map((p) => this.pt(p, n, part === PART.glass || part === PART.shop ? [(p[0] * t[0] + p[2] * t[2]) / pw + 40, p[1] / fh, pw, part] : [p[0] * t[0] + p[2] * t[2], 0, 0, part])); for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0], ids[i], ids[i + 1]); }
}

// ---------- 평면 모양: u(0~1, 둘레 길이로 고르게) → [x, z] ----------
export function poly(pts) {
  const n = pts.length, L = [0]; for (let i = 0; i < n; i++) { const q = pts[(i + 1) % n]; L.push(L[i] + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])); } const T = L[n];
  const f = (u) => { const s = (u - Math.floor(u)) * T; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; } const k = (s - L[a]) / (L[a + 1] - L[a] || 1), p = pts[a], q = pts[(a + 1) % n]; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
  f.len = T; f.uAt = (i) => L[i] / T; return f;
}
// 둥근 네모 (e 2 타원 → 클수록 네모), 울퉁불퉁한 덩어리
export const oval = (a, b, e = 2, n = 240) => poly(Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** (2 / e), b * Math.sign(s) * Math.abs(s) ** (2 / e)]; }));
export const blob = (a, b, amp, k, ph = 0, n = 240) => poly(Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU, r = 1 + amp * Math.sin(k * t + ph) + amp * 0.5 * Math.sin((k + 1) * t + ph * 2.3); return [a * r * Math.cos(t), b * r * Math.sin(t)]; }));

// ---------- 몸통: 평면 모양이 높이 v(0~1)에 따라 크기·돌림·옮김 m(v) → [가로배, 세로배, 돌림, x, z], cut(u) 꼭대기를 비스듬히 자른 m ----------
const ID = [1, 1, 0, 0, 0];
export class Body {
  constructor(P, H, m = null, { cut = null, y0 = 0 } = {}) { this.P = P; this.H = H; this.m = m; this.cut = cut; this.y0 = y0; this.len = P.len || 60; }
  at(u, v, o = 0, dy = 0) {
    const M = this.m ? this.m(v) : ID, p = this.P(u, v), c = Math.cos(M[2]), s = Math.sin(M[2]), x = p[0] * M[0], z = p[1] * M[1]; let X = M[3] + x * c - z * s, Z = M[4] + x * s + z * c, y = v * this.H; if (this.cut) y = Math.min(y, this.H - this.cut(u));
    if (o) { const n = this.nor(u, v); X += n[0] * o; Z += n[1] * o; } return [X, this.y0 + y + dy, Z];
  }
  nor(u, v) { const a = this.at(u - 0.003, v), b = this.at(u + 0.003, v), x = b[2] - a[2], z = a[0] - b[0], l = Math.hypot(x, z) || 1; return [x / l, z / l]; }
  vOf(y) { return (y - this.y0) / this.H; }
  glass(G, nu, nv, np, { fh = 4.2, v0 = 0, v1 = 1, part = 0, o = 0 } = {}) { G.surf((u, v) => this.at(u, v, o), nu, nv, { np, fh, v0, v1, part }); }
  loop(n, v, o = 0, dy = 0) { return Array.from({ length: n }, (_, i) => this.at(i / n, v, o, dy)); }
  lid(G, n, v = 1, o = 0, dy = 0, part = PART.roof, up = 1) { G.fan(this.loop(n, v, o, dy), [0, up, 0], part); }
  // 층 턱: 바깥 o1 m, 두께 th. 가까운 모양만 윗면·밑면까지
  ring(G, v, { o0 = -0.25, o1 = 0.6, th = 0.35, n = G.pick(48, 28, 14), part = PART.shell, edge = part, glow = 0, dy = 0, full = G.q > 1 } = {}) {
    const f1 = fn(o1), P = (u, k, y) => this.at(u, v, k, dy + y);
    // 바깥 모서리: LED 턱이면 가까이서는 껍질 사이에 가는 빛 줄만, 멀리서는 통째로 빛남
    const led = edge === PART.led || edge === PART.led2, T = led && G.q > 1 ? [[0, 0.5, part], [0.5, 0.74, edge], [0.74, 1, part]] : [[0, 1, edge]];
    for (const [a, b, pr] of T) G.grid(n, 1, (i, j) => { const u = i / n, k = this.nor(u, v); return [P(u, f1(u) + (pr !== part && T[1] ? 0.02 : 0), -th * (j ? a : b)), [k[0], 0, k[1]], [u * this.len, j, pr === part ? glow * 0.4 : glow * G.pick(1, 0.6, 0.5), pr]]; });
    if (full) for (const e of [1, -1]) G.grid(n, 1, (i, j) => { const u = i / n; return [P(u, j ? o0 : f1(u), e > 0 ? 0 : -th), [0, e, 0], [u * this.len, j, e > 0 ? glow * 0.3 : glow, part]]; });
  }
  // 몸통을 타고 오르는 갈비: u = uf(v), 너비 w · 튀어나온 d (수나 0~1 함수), face = 앞면 부분
  rib(G, uf, v0, v1, rows, { w = 0.6, d = 0.6, part = PART.shell, face = part, base = -0.1, slim = G.q < 1, glow = 0 } = {}) {
    const W = fn(w), D = fn(d), F = []; for (let j = 0; j <= rows; j++) { const k = j / rows, v = v0 + (v1 - v0) * k, u = uf(v), p = this.at(u, v), n = this.nor(u, v); F.push([p, n, W(k) / 2, D(k)]); }
    const strip = (a, b, nx, nz, pr) => G.grid(1, rows, (i, j) => { const [p, n, hw, dd] = F[j], [s, o] = i ? b(hw, dd) : a(hw, dd); return [[p[0] - n[1] * s + n[0] * o, p[1], p[2] + n[0] * s + n[1] * o], [n[0] * nz - n[1] * nx, 0, n[1] * nz + n[0] * nx], [p[1], i, glow, pr]]; });
    strip((h, d2) => [-h, d2], (h, d2) => [h, d2], 0, 1, face); if (slim) return;
    strip((h) => [-h, base], (h, d2) => [-h, d2], -1, 0, part); strip((h) => [h, base], (h, d2) => [h, d2], 1, 0, part);
  }
  line(n, uf, v0, v1, o = 0) { return Array.from({ length: n + 1 }, (_, i) => { const v = v0 + ((v1 - v0) * i) / n; return this.at(uf(v), v, o); }); }
}

// 코스 위치 s의 자리와 방향 (표본 사이를 이음)
export function sampler(track) { const N = track.count; return (s) => { const q = (((s / track.seg) % N) + N) % N, a = Math.floor(q), b = (a + 1) % N, f = q - a, L = (A) => A[a] + (A[b] - A[a]) * f, tx = L(track.tx), ty = L(track.ty), l = Math.hypot(tx, ty) || 1; return { x: L(track.x), y: L(track.y), z: L(track.z), tx: tx / l, ty: ty / l, a: Math.atan2(ty, tx) }; }; }
