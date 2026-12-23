// 도시 맵의 건물 모양들 (2026-12-22 사용자 "디테일이 좀 아쉬운데 너무 네모네모야" · "디테일 살려")
//   모양 하나 = 유리 벽 + 층 턱·발코니 + 뼈대 + LED + 옥상 장비를 한 그물로. 자세함 셋(가까이·중간·멀리). 화면 좌표(y 위), 앞은 +z, 크기 m. 순수 JS (자리·부딪힘 셈과 시험이 같이 씀)
import { Geo, Body, PART, TAU, sm, cl, rng, poly, oval, blob } from './citygeo.js';

const C = Math.cos, S = Math.sin, PI = Math.PI, seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)), FH = 4.2;
// 네온 관: 멀수록 굵고 덜 밝게 (가는 선이 깜빡이지 않게)
const neon = (G, pts, r = 0.1, part = PART.led, closed = false, k = 1) => G.tube(pts, G.pick(r, r * 1.7, r * 3.4), G.pick(6, 4, 3), { part, closed, glow: k * G.pick(1, 0.8, 0.55) });
const circle = (n, r, y, x = 0, z = 0) => seq(n, (i) => { const a = (i / n) * TAU; return [x + r * C(a), y, z + r * S(a)]; });
function mast(G, x, y, z, h, r = 0.4) { G.cyl(x, y, z, r, 0.07, h, G.pick(8, 5, 3), PART.metal, false); G.box(x, y + h, z, 0.5, 0.5, 0.5, 0.6, PART.lamp, 1); if (G.q > 1) for (const k of [0.35, 0.52, 0.68]) { G.box(x, y + h * k, z, 2.4 * (1.1 - k), 0.12, 0.12, k * 3); G.box(x, y + h * k + 0.5, z, 0.12, 0.12, 2.2 * (1.1 - k), k * 3); } }
// 옥상 장비: 환풍기 · 물탱크 · 접시 안테나 · 가는 안테나
function gear(G, x, z, y, R, seed, n = 6) {
  if (!G.q) return; const r = rng(seed * 997 + 5);
  for (let i = 0; i < (G.q > 1 ? n : 2); i++) { const a = r() * TAU, d = R * (0.25 + 0.55 * r()), X = x + d * C(a), Z = z + d * S(a), k = r();
    if (k < 0.36) { const w = 1.8 + r() * 1.6; G.box(X, y, Z, w, 1.3, 1.6, a); if (G.q > 1) for (const e of [-0.25, 0.25]) G.cyl(X + C(a) * w * e, y + 1.3, Z - S(a) * w * e, 0.5, 0.5, 0.22, 10, PART.shell); }
    else if (k < 0.58) { G.cyl(X, y + 0.6, Z, 1.15, 1.15, 2.2, G.pick(14, 8, 6), PART.shell); G.cyl(X, y + 2.8, Z, 1.2, 0.08, 0.7, G.pick(14, 8, 6), PART.metal, false); if (G.q > 1) for (let j = 0; j < 4; j++) G.box(X + 0.8 * C(j * 1.57 + 0.78), y, Z + 0.8 * S(j * 1.57 + 0.78), 0.14, 0.7, 0.14); }
    else if (k < 0.78 && G.q > 1) { G.cyl(X, y, Z, 0.14, 0.12, 1.5, 6); const ca = C(a), sa = S(a), f = (u, v) => { const t = u * TAU, q = v * 1.25, h = 0.42 * v * v, lx = q * C(t), ly = q * S(t); return [X + ca * (h * 0.7 - ly * 0.7) - sa * lx, y + 1.9 + h * 0.7 + ly * 0.7, Z + sa * (h * 0.7 - ly * 0.7) + ca * lx]; }; G.surf(f, 14, 3, { part: PART.shell }); G.surf(f, 14, 3, { part: PART.shell, flip: -1 }); }
    else { const h = 3 + r() * 6; G.cyl(X, y, Z, 0.09, 0.03, h, 4, PART.metal, false); G.box(X, y + h, Z, 0.22, 0.22, 0.22, 0, PART.lamp, 1); }
  }
}
// 옥상 정원: 낮은 덤불 덩어리
function garden(G, B, v, o0, o1, seed) { if (G.q < 2) return; const r = rng(seed * 71 + 3), n = Math.round(B.len / 3.2); for (let i = 0; i < n; i++) { const u = (i + r() * 0.7) / n, p = B.at(u, v, o0 + (o1 - o0) * r()), k = 0.45 + r() * 0.65; G.surf((a, b) => { const t = a * TAU, q = b * PI * 0.5, w = 1 + 0.25 * S(t * 3 + i) * C(q); return [p[0] + k * w * C(t) * C(q), p[1] + k * 1.15 * S(q), p[2] + k * w * S(t) * C(q)]; }, 7, 3, { part: PART.plant }); } }
// 통유리 원통 (세로로 곧음): 꼭대기 LED 테
function shaft(G, x, z, r, h, { led = PART.led, y0 = 0, dome = 0, band = 10, e = 2, rz = r, rot = 0 } = {}) {
  const B = new Body(oval(r, rz, e), h, () => [1, 1, rot, x, z], { y0 }), n = G.pick(22, 14, 9), np = Math.max(6, Math.round(B.len / 2.7)); B.glass(G, n, 1, np);
  if (G.q) for (let k = band; k * FH < h - 6; k += band) B.ring(G, (k * FH) / h, { o1: 0.32, th: 0.55, n, full: false });
  if (dome) G.surf((u, v) => { const a = u * TAU, q = v * PI * 0.5, p = B.P(u), c = C(q); return [x + p[0] * c, y0 + h + dome * S(q), z + p[1] * c]; }, n, G.pick(5, 3, 2), { np, fh: FH, part: PART.glass }); else B.lid(G, n);
  if (led) neon(G, B.loop(n, 1, 0.12, 0.05), 0.16, led, true); return B;
}
// 유리 관 구름다리 (두 점 사이): 타원 관 + 고리 뼈대 + 위아래 LED
export function tubeBridge(G, a, b, rx, ry, { rib = 3.4, led = PART.led2, np = 0 } = {}) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L, at = (s, t, k = 1) => { const y = a[1] + (b[1] - a[1]) * (s / L) + 0.012 * L * S((PI * s) / L), o = rx * k * C(t); return [a[0] + dx * s - dz * o, y + ry * k * S(t), a[2] + dz * s + dx * o]; }, n = Math.max(2, Math.round(L / G.pick(4, 9, 30))), m = G.pick(20, 12, 8);
  // 옆 유리(두 쪽)와 위아래 껍질
  for (const [t0, t1, gl] of [[-0.62, 0.72, 1], [PI - 0.72, PI + 0.62, 1], [0.72, PI - 0.72, 0], [PI + 0.62, TAU - 0.62, 0]]) { const mm = Math.max(3, Math.round((m * (t1 - t0)) / TAU)); G.grid(n, mm, (i, j) => { const s = (L * i) / n, t = t0 + ((t1 - t0) * j) / mm, p = at(s, t), nn = [-dz * C(t) / rx, S(t) / ry, dx * C(t) / rx], l = Math.hypot(...nn); return [p, nn.map((x) => x / l), gl ? [(C(t) > 0 ? -s : s) / 2.2 + 60, (S(t) + 0.62) / 1.35, 2.2, PART.glass] : [s, j / mm, 0.25, PART.shell]]; }); }
  if (G.q) for (let s = rib * 0.5; s < L; s += rib * G.pick(1, 2, 4)) G.tube(seq(m, (i) => at(s, (i / m) * TAU, 1.045)), G.pick(0.16, 0.2, 0.3), G.pick(5, 4, 3), { part: PART.shell, closed: true });
  for (const t of [-0.75, PI + 0.75]) neon(G, seq(n + 1, (i) => at((L * i) / n, t, 1.06)), 0.09, led); neon(G, seq(n + 1, (i) => at((L * i) / n, PI / 2, 1.05)), 0.07, PART.led, false, 0.8);
}

// 시장 문 현판 글씨 '야 시 장' (한 글자 = 가로세로 1 네모 안의 획들)
const ring = (x, y, r) => [seq(12, (i) => [x + r * C((i / 12) * TAU), y + r * S((i / 12) * TAU)]), 1];
const HAN = [[ring(-0.2, 0.05, 0.2), [[[0.2, 0.46], [0.2, -0.44]]], [[[0.2, 0.18], [0.42, 0.18]]], [[[0.2, -0.08], [0.42, -0.08]]]], [[[[-0.16, 0.38], [-0.22, 0.05], [-0.44, -0.34]]], [[[-0.2, 0.08], [0.08, -0.34]]], [[[0.3, 0.46], [0.3, -0.44]]]], [[[[-0.42, 0.42], [0.04, 0.42]]], [[[-0.18, 0.42], [-0.24, 0.26], [-0.44, 0.06]]], [[[-0.2, 0.28], [0.06, 0.06]]], [[[0.24, 0.48], [0.24, 0]]], [[[0.24, 0.25], [0.44, 0.25]]], ring(0.02, -0.27, 0.17)]];
const MADE = new Map(); // (그리기와 부딪힘 셈이 같이 씀 — 다 만든 뒤 dropShapes로 비움)
export const shapeGeo = (name, q) => { const key = name + q; let G = MADE.get(key); if (!G) { G = new Geo(q); SHAPES[name].build(G); MADE.set(key, G); } return G; };
export const dropShapes = () => MADE.clear();
export const SHAPES = {
  // 비틀린 탑: 둥근 네모가 돌며 좁아짐, 비스듬히 잘린 꼭대기
  twist: { W: 35, D: 35, H: 152, style: 0, rooms: 4, build(G) {
    const H = 152, B = new Body(oval(16.5, 16.5, 3.4), H, (v) => { const s = 1.05 - 0.36 * v ** 1.2; return [s, s, 1.75 * v, 0, 0]; }, { cut: (u) => 6.5 * (1 + C(TAU * (u - 0.3))) }), n = G.pick(32, 14, 7);
    B.glass(G, G.pick(56, 32, 16), n, 40);
    for (let k = 2; k * FH < 137; k += G.pick(1, 6, 6)) B.ring(G, (k * FH) / H, k % 6 === 2 ? { o1: 0.85, th: 0.5, edge: PART.led, glow: 1 } : { o1: 0.34, th: 0.16 });
    for (let j = 0; j < 4; j++) { const u = (j + 0.5) / 4; B.rib(G, () => u, 0, 1, n, { w: 1.5, d: 1.0 }); neon(G, B.line(n, () => u, 0, 1, 1.12), 0.13, j % 2 ? PART.led2 : PART.led); }
    const m = G.pick(48, 28, 14); B.lid(G, m, 1, -0.2, -0.8); neon(G, B.loop(m, 1, 0.25, 0.25), 0.2, PART.led, true); gear(G, 0, 0, 138, 7, 3); mast(G, 2, 138, 1, 30);
  } },
  // 허리를 튼 탑: 층마다 돌아가는 물결 발코니
  dancer: { W: 40, D: 32, H: 134.4, style: 3, rooms: 3, build(G) {
    const H = 134.4, B = new Body(oval(15.2, 10.4), H, (v) => { const s = 1 + 0.13 * S(PI * (v * 1.1 + 0.05)) - 0.1 * v; return [s, s, 2.3 * sm(0.04, 0.98, v), 0, 0]; }), m = G.pick(48, 28, 14);
    B.glass(G, m, G.pick(32, 14, 7), 30);
    for (let k = 1; k <= 32; k += G.pick(1, 2, 8)) { const L = k % 8 === (G.q === 1 ? 1 : 0); B.ring(G, k / 32, { o1: (u) => 1.55 + 0.8 * S(TAU * 2 * u + k * 0.38), th: G.pick(0.3, 0.55, 0.9), edge: L ? PART.led : PART.shell, glow: L ? 1 : 0.12, o0: -0.15 }); }
    B.lid(G, m); garden(G, B, 1, -1.5, 0.8, 4); gear(G, 0, 0, H, 8, 9); mast(G, -4, H, 0, 18);
  } },
  // 솔방울 탑: 배가 부른 둥근 몸통 + 마름모 뼈대 + 소용돌이 LED
  pine: { W: 38, D: 38, H: 134, style: 0, rooms: 2, build(G) {
    const H = 134, R = (v) => (v < 0.48 ? 14 + 4 * S((v / 0.48) * PI * 0.5) : 18 * Math.sqrt(Math.max(0.0004, 1 - ((v - 0.48) / 0.522) ** 2))), B = new Body(oval(1, 1), H, (v) => [R(v), R(v), 0, 0, 0]), n = G.pick(34, 18, 9); B.len = 104;
    B.glass(G, G.pick(48, 28, 14), n, 36);
    if (G.q) for (const s of [1, -1]) for (let j = 0; j < G.pick(10, 6, 0); j++) B.rib(G, (v) => j / G.pick(10, 6, 1) + s * 0.42 * v, 0.02, 0.94, n, { w: (k) => 0.85 - 0.45 * k, d: 0.42, slim: G.q < 2 });
    for (let j = 0; j < 3; j++) neon(G, B.line(n * 2, (v) => j / 3 + 0.95 * v, 0, 0.965, 0.55), 0.14, j ? PART.led : PART.led2);
    for (const k of [6, 16]) B.ring(G, (k * FH) / H, { o1: 0.8, th: 0.6, edge: PART.led, glow: 1 }); mast(G, 0, H - 0.6, 0, 16, 0.3);
  } },
  // 돛 모양 탑: 앞은 둥글게 부풀고 위로 갈수록 얇아짐, 뒤에 돛대와 그물 뼈대
  sail: { W: 41, D: 25, H: 172, style: 0, rooms: 4, build(G) {
    const H = 172, P = poly(seq(41, (i) => { const a = (i / 40) * PI; return [18 * C(a), -9 + 20 * S(a)]; })), uL = P.uAt(40), B = new Body(P, H, (v) => { const k = 1 - 0.9 * v ** 2.1, w = 1 - 0.34 * v ** 2; return [w, k, 0, 0, -9 + 9 * k]; }), n = G.pick(34, 16, 8), m = G.pick(52, 30, 16);
    B.glass(G, m, n, 36);
    for (let k = 3; k * FH < H - 8; k += G.pick(1, 7, 7)) { const L = k % 7 === 3; B.ring(G, (k * FH) / H, L ? { o1: 0.7, th: 0.45, edge: PART.led, glow: 1 } : { o1: 0.26, th: 0.14 }); }
    for (const u of [0.004, uL - 0.004]) { B.rib(G, () => u, 0, 1, n, { w: 1.4, d: 0.9 }); neon(G, B.line(n, () => u, 0, 1, 1.05), 0.18, PART.led2); }
    const T = [0, H + 24, -11.5]; for (const e of [1, -1]) G.tube(seq(G.pick(18, 9, 4), (i) => { const k = i / (G.pick(18, 9, 4) - 1); return [e * 7 * (1 - k) ** 1.2, T[1] * k, -11.5 - 3.5 * S(PI * k)]; }), G.pick(0.55, 0.6, 0.8), G.pick(8, 5, 3), { part: PART.shell });
    if (G.q) for (let i = 1; i < 14; i += G.pick(1, 2, 1)) { const k = i / 15, y = T[1] * k, w = 7 * (1 - k) ** 1.2, z = -11.5 - 3.5 * S(PI * k); G.tube([[-w, y, z], [w, y, z]], 0.2, 5, { part: PART.shell }); if (G.q > 1) { const k2 = (i + 1) / 15, w2 = 7 * (1 - k2) ** 1.2; G.tube([[-w, y, z], [w2, T[1] * k2, -11.5 - 3.5 * S(PI * k2)]], 0.12, 4); } if (y < H) G.tube([[0, y, z], [0, y + 3, -9]], 0.16, 4); }
    G.box(0, T[1], -11.5, 0.7, 0.7, 0.7, 0.4, PART.lamp, 1); B.lid(G, m, 1, 0, 0);
  } },
  // 접시 탑: 가는 기둥에 유리 접시 다섯
  saucer: { W: 47, D: 47, H: 142, style: 1, rooms: 3, build(G) {
    const H = 142, B = new Body(oval(1, 1), H, (v) => { const r = 8.6 - 2 * v; return [r, r, 0, 0, 0]; }), n = G.pick(44, 26, 14); B.len = 50; B.glass(G, G.pick(24, 16, 9), G.pick(4, 2, 1), 18); B.lid(G, 16);
    for (let j = 0; j < 6; j++) { B.rib(G, () => j / 6, 0, 1, G.pick(6, 3, 1), { w: 0.9, d: 0.8 }); if (j % 2) neon(G, B.line(4, () => (j + 0.5) / 6, 0, 1, 0.3), 0.14, PART.led2); }
    [[36, 17.5], [58, 23], [82, 19.5], [105, 15.5], [126, 11.5]].forEach(([y, R], q) => {
      const r0 = 7, ring = (r, dy) => (u) => { const a = u * TAU; return [r * C(a), y + dy, r * S(a)]; };
      G.surf((u, v) => ring(r0 + (R - r0) * v, -4.6 + 3.5 * v ** 2.4)(u), n, G.pick(6, 4, 2), { part: PART.shell, glow: (u, v) => 0.2 + 0.8 * v ** 6 });
      G.surf((u, v) => ring(R + 0.35 * S(PI * v), -1.1 + 3.5 * v)(u), n, G.pick(2, 1, 1), { part: PART.glass, np: Math.round((TAU * R) / 2.6), fh: 3.5, y0: y - 1.1 });
      G.surf((u, v) => ring(R + (r0 - R) * v, 2.4 + 2.2 * v ** 0.7)(u), n, G.pick(4, 2, 2), { part: PART.shell }); neon(G, circle(n, R + 0.25, y - 1.15), 0.2, q % 2 ? PART.led2 : PART.led, true); neon(G, circle(n, R + 0.1, y + 2.5), 0.1, PART.led, true, 0.7);
      if (G.q > 1) { for (let i = 0; i < 24; i++) { const a = ((i + 0.5) / 24) * TAU; G.box((R + 0.35) * C(a), y - 1.1, (R + 0.35) * S(a), 0.2, 3.5, 0.35, -a, PART.shell); } for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + q; G.tube([[7.6 * C(a), y - 13, 7.6 * S(a)], [(R - 3) * C(a), y - 2.6, (R - 3) * S(a)]], 0.2, 5, { part: PART.shell }); } }
    });
    mast(G, 0, H, 0, 34, 0.6);
  } },
  // 세 갈래로 계단처럼 오르는 바늘 탑
  lobes: { W: 54, D: 50, H: 250, style: 0, rooms: 3, build(G) {
    shaft(G, 0, 0, 7.6, 236, { led: PART.led2 }); shaft(G, 0, 0, 4.6, 14, { y0: 236 }); mast(G, 0, 250, 0, 44, 0.9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const a = (i / 3) * TAU + 0.5, d = 7.6 + 5.6 * j, h = 250 * ([0.83, 0.64, 0.45, 0.27][j] - i * 0.052), r = 6.2 - 0.55 * j; shaft(G, d * C(a), d * S(a), r, h, { led: (i + j) % 3 ? PART.led : PART.led2 }); if (G.q) for (const e of [1, -1]) neon(G, [0, 1].map((k) => [d * C(a) + (r * 0.72) * C(a + e * 1.05) + 2 * C(a), k * h, d * S(a) + (r * 0.72) * S(a + e * 1.05) + 2 * S(a)]), 0.1, PART.led, false, 0.8); }
  } },
  // 마주 선 초승달 두 채 + 유리 관 다리 셋
  moons: { W: 46, D: 38, H: 156, style: 0, rooms: 4, build(G) {
    const out = seq(29, (i) => { const a = ((i / 28) * 2 - 1) * 1.24; return [19 * C(a) - 1, 19 * S(a)]; }), inn = seq(25, (i) => { const a = (1 - (i / 24) * 2) * 0.318; return [-45.1 + 54.6 * C(a) - 1, 54.6 * S(a)]; }), P = poly([...out, ...inn]), m = G.pick(56, 32, 16), hs = [156, 128];
    hs.forEach((H, q) => { const B = new Body(P, H, (v) => [1 - 0.12 * v, 1 - 0.16 * v, q * PI, q ? -4 : 4, 0], { cut: (u) => 15 * sm(-18, 18, P(u)[1]) }), tip = [P.uAt(0) + 0.002, P.uAt(28) + 0.004];
      B.glass(G, m, G.pick(8, 4, 2), 34); B.lid(G, m, 1, -0.1, -0.6); neon(G, B.loop(m, 1, 0.2, 0.2), 0.18, q ? PART.led2 : PART.led, true);
      for (let k = 2; k * FH < H - 17; k += G.pick(1, 5, 9)) B.ring(G, (k * FH) / H, k % 9 === 2 ? { o1: 0.75, th: 0.5, edge: PART.led, glow: 1 } : { o1: 0.3, th: 0.15 });
      for (const u of tip) { B.rib(G, () => u, 0, 1, 2, { w: 1.2, d: 0.7 }); neon(G, B.line(2, () => u, 0, 0.98, 0.85), 0.15, PART.led2); } gear(G, q ? -14 : 14, 0, H - 13, 4, q + 2, 3); });
    for (const y of [42, 75, 104]) tubeBridge(G, [-13.2, y, 0], [13.2, y, 0], 2.1, 2.2); mast(G, 14, 142, -9, 30);
  } },
  // 물결 벽: 얇은 판이 깃발처럼 굽이침
  flag: { W: 48, D: 21, H: 117.6, style: 1, rooms: 5, build(G) {
    const H = 117.6, base = oval(22.5, 6.6, 7), P = (u, v = 0) => { const p = base(u), k = 1 - (p[0] / 25) ** 4; return [p[0], p[1] + 3.1 * k * S(p[0] * 0.27 + 4.6 * v + 0.6)]; }; P.len = base.len;
    const B = new Body(P, H, (v) => [1, 1 - 0.1 * v, 0, 0, 0], { cut: (u) => 7 + 7 * S(base(u)[0] * 0.13) }), m = G.pick(84, 44, 20); B.glass(G, m, G.pick(28, 12, 6), 42);
    for (let k = 1; k * FH < H - 15; k += G.pick(1, 5, 5)) { const L = k % 5 === 1; B.ring(G, (k * FH) / H, { n: m, o1: L ? 0.95 : 0.5, th: L ? 0.5 : 0.24, edge: L ? PART.led : PART.shell, glow: L ? 1 : 0.1 }); }
    B.lid(G, m, 1, 0, -0.5); neon(G, B.loop(m, 1, 0.2, 0.2), 0.18, PART.led2, true); if (G.q) for (const u of [0.0, 0.5]) neon(G, B.line(12, () => u, 0, 0.88, 0.3), 0.16, PART.led2);
    mast(G, 8, 112, 0, 16);
  } },
  // 꼭대기에 구멍이 뚫린 탑
  gate: { W: 37, D: 20, H: 200, style: 0, rooms: 4, build(G) {
    const H = 200, P = oval(17.5, 8.4, 2.7), m = (v) => [1.06 - 0.24 * v, 1.05 - 0.7 * v ** 1.5, 0, 0, 0], n = G.pick(26, 12, 6), k = G.pick(48, 28, 14), side = (e) => poly(seq(160, (i) => P(i / 160)).filter((p) => p[0] * e > 7.4)), sub = (Q, a, b, np, nn) => { const B = new Body(Q, H, m); B.glass(G, nn, G.pick(6, 3, 1), np, { v0: a, v1: b }); return B; };
    const B = new Body(P, H, m); B.glass(G, k, n, 34, { v0: 0, v1: 0.78 }); B.lid(G, k, 0.78); for (const e of [1, -1]) sub(side(e), 0.78, 0.92, 14, G.pick(24, 14, 8)); B.glass(G, k, 2, 34, { v0: 0.92, v1: 1 }); B.lid(G, k, 0.92, 0, 0, PART.shell, -1); B.lid(G, k, 1);
    const sx = (v) => 7.4 * m(v)[0], sz = (v) => 8 * m(v)[1]; for (const e of [1, -1]) neon(G, [[-sx(0.78), 0.78], [sx(0.78), 0.78], [sx(0.92), 0.92], [-sx(0.92), 0.92]].map(([x, v]) => [x, v * H + (v < 0.9 ? 0.5 : -0.5), e * sz(v)]), 0.32, PART.led2, true);
    for (let j = 3; j * FH < H * 0.77; j += G.pick(1, 8, 8)) B.ring(G, (j * FH) / H, j % 8 === 3 ? { o1: 0.7, th: 0.5, edge: PART.led, glow: 1 } : { o1: 0.25, th: 0.14 });
    for (const u of [0, 0.5]) { B.rib(G, () => u, 0, 1, n, { w: 1.2, d: 0.8 }); neon(G, B.line(n, () => u, 0, 1, 0.95), 0.17); } neon(G, B.loop(k, 1, 0.15, 0.1), 0.16, PART.led, true); mast(G, 0, H, 0, 20);
  } },
  // 깎은 수정: 네모 바닥이 위로 가며 마름모로 (세모 유리면 여덟)
  crystal: { W: 35, D: 35, H: 176, style: 0, rooms: 5, build(G) {
    const H = 176, b = 17, t = 15.5, Bs = [[b, -b], [b, b], [-b, b], [-b, -b]], Ts = [[t, 0], [0, t], [-t, 0], [0, -t]], U = (p, y) => [p[0], y, p[1]], tri = (a, c, d) => { const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n), s = n[0] * (a[0] + c[0] + d[0]) + n[2] * (a[2] + c[2] + d[2]) < 0 ? -1 : 1; n = n.map((x) => (x * s) / l); G.face([a, c, d], n); };
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, B0 = U(Bs[i], 0), B1 = U(Bs[j], 0), T0 = U(Ts[i], H), T1 = U(Ts[j], H); tri(B0, B1, T0); tri(T0, T1, B1); neon(G, [B1, T0].map((p) => [p[0] * 1.01, p[1], p[2] * 1.01]), 0.2, PART.led); neon(G, [B0, T0].map((p) => [p[0] * 1.01, p[1], p[2] * 1.01]), 0.2, i % 2 ? PART.led2 : PART.led); neon(G, [T0, T1], 0.22, PART.led2); }
    const lerp = (y) => { const k = y / H, L = []; for (let i = 0; i < 4; i++) for (const [p, q] of [[Bs[i], Ts[i]], [Bs[(i + 1) % 4], Ts[i]]]) L.push([p[0] + (q[0] - p[0]) * k, y, p[1] + (q[1] - p[1]) * k]); return L; };
    if (G.q) for (let k = 3; k * FH < H - 4; k += G.pick(2, 8, 1)) { const big = k % 8 === 3; G.tube(lerp(k * FH), big ? 0.32 : 0.11, 4, { part: big ? PART.led : PART.shell, closed: true, glow: 0.8 }); }
    G.fan(Ts.map((p) => U(p, H)), [0, 1, 0]); for (const r of [6, 9]) G.tube(circle(G.pick(30, 16, 8), r, H + 5 + (9 - r)), 0.3, 5, { part: r > 7 ? PART.led : PART.shell, closed: true, glow: 1 }); if (G.q > 1) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; G.tube([[9 * C(a), H + 5, 9 * S(a)], [3 * C(a), H, 3 * S(a)]], 0.14, 4); } gear(G, 0, 0, H, 8, 6); mast(G, 0, H, 0, 46, 0.7);
  } },
  // 어긋나게 쌓은 둥근 덩어리 다섯, 사이마다 정원
  stack: { W: 38, D: 33, H: 124, style: 0, rooms: 4, build(G) {
    [[0, 26, 0, 0, 0, 1.06], [29.4, 54.6, 2.6, -2, 0.24, 0.98], [58.8, 79.8, -2.6, 1.8, -0.2, 0.9], [84, 105, 2, 2, 0.42, 0.8], [109.2, 122, -1, -1, 0.1, 0.62]].forEach(([a, b, x, z, r, s], q) => {
      const H = b - a, B = new Body(oval(16 * s, 13 * s, 5), H, () => [1, 1, r, x, z], { y0: a }), m = G.pick(48, 28, 16); B.glass(G, m, 1, Math.round(34 * s), {});
      for (let k = 0; k * FH <= H + 0.1; k += G.pick(1, 3, 6)) B.ring(G, Math.min(1, (k * FH) / H), { o1: 0.45, th: 0.25 }); B.ring(G, 1, { o1: 1.3, th: 0.7, o0: -20 * s, dy: 0.7, edge: q % 2 ? PART.led2 : PART.led, glow: 1 }); if (!G.q) B.lid(G, m);
      B.ring(G, 0, { o1: 0.9, th: 0.6, o0: -20 * s, glow: 0.7 }); garden(G, B, 1, -4.5, -0.6, q + 11);
      if (q < 4) { const N = new Body(oval(8 * s, 7 * s, 3), 4.5, () => [1, 1, r, x, z], { y0: b }); N.glass(G, G.pick(20, 12, 8), 1, 14); if (G.q > 1) for (let i = 0; i < 8; i++) { const p = B.at(i / 8 + 0.06, 1, -2.2); G.cyl(p[0], p[1], p[2], 0.45, 0.45, 4, 8, PART.shell, false); } } });
    gear(G, -1, -1, 122.7, 6, 5); mast(G, -4, 122, 1, 22);
  } },
  // 관 다발: 높이가 다른 유리 원통 일곱
  tubes: { W: 35, D: 35, H: 146, style: 0, rooms: 2, build(G) {
    shaft(G, 0, 0, 6.2, 140, { dome: 6, led: PART.led2, band: 5 }); mast(G, 0, 145, 0, 20);
    [128, 100, 116, 88, 108, 78].forEach((h, i) => { const a = (i / 6) * TAU + 0.3; shaft(G, 10.6 * C(a), 10.6 * S(a), 5.5, h, { dome: 5, led: i % 2 ? PART.led : PART.led2, band: 5 }); const b = a + PI / 6, y = Math.min(h, [128, 100, 116, 88, 108, 78][(i + 1) % 6]); neon(G, [[13.4 * C(b), 0, 13.4 * S(b)], [13.4 * C(b), y, 13.4 * S(b)]], 0.16, PART.led); });
  } },
  // 엑스자 뼈대 탑: 유리 몸통 바깥에 굵은 뼈대, 위로 뼈대만 솟음 + 헬기장
  brace: { W: 36, D: 30, H: 172, style: 0, rooms: 4, build(G) {
    const H = 160, B = new Body(oval(15.4, 12.6, 7), H, (v) => { const s = 1.05 - 0.24 * v; return [s, s, 0, 0, 0]; }), m = G.pick(48, 28, 16), T = 5, U = [0.125, 0.375, 0.625, 0.875]; B.glass(G, m, G.pick(8, 5, 3), 36); B.lid(G, m);
    for (let t = 0; t < T; t++) for (let j = 0; j < 4; j++) for (const e of [1, -1]) { const a = U[j], v0 = t / T, v1 = (t + 1) / T; B.rib(G, (v) => (e > 0 ? a + (0.25 * (v - v0)) / (v1 - v0) : a + 0.25 - (0.25 * (v - v0)) / (v1 - v0)), v0, v1, G.pick(8, 5, 2), { w: 1.3, d: 1.1, slim: G.q < 2 }); }
    for (const u of U) { B.rib(G, () => u, 0, 1.075, 3, { w: 1.7, d: 1.3 }); neon(G, B.line(3, () => u, 0, 1.075, 1.42), 0.14, PART.led2); }
    for (let t = 0; t <= T; t++) B.ring(G, t / T, { o1: 1.25, th: 1.1, edge: t % 2 ? PART.shell : PART.led, glow: 0.9, n: m }); if (G.q > 1) for (let k = 1; k * FH < H; k++) B.ring(G, (k * FH) / H, { o1: 0.22, th: 0.14, full: false });
    G.tube(B.loop(m, 1, 0.6, 12), 0.6, G.pick(6, 4, 3), { part: PART.shell, closed: true }); neon(G, B.loop(m, 1, 0.6, 12.8), 0.14, PART.led, true);
    G.cyl(0, H, 0, 2.4, 2.4, 5, 10); G.cyl(0, H + 5, 0, 7, 7, 0.6, G.pick(28, 16, 8), PART.roof); neon(G, circle(G.pick(28, 16, 8), 7.05, H + 5.6), 0.12, PART.led2, true); gear(G, 0, 0, H, 11, 8);
  } },
  // 바늘 탑: 다리 셋 위에 유리 방울 셋
  needle: { W: 32, D: 32, H: 214, style: 1, rooms: 2, build(G) {
    const H = 206; shaft(G, 0, 0, 3.4, H, { led: 0, band: 8 }); for (let j = 0; j < 3; j++) { const a = (j / 3) * TAU; G.tube(seq(G.pick(16, 9, 5), (i) => { const k = i / (G.pick(16, 9, 5) - 1); return [(15 - 11.4 * sm(0, 1, k) ** 0.7) * C(a), 86 * k, (15 - 11.4 * sm(0, 1, k) ** 0.7) * S(a)]; }), (k) => 1.5 - 0.7 * k, G.pick(10, 6, 4), { part: PART.shell }); neon(G, [[3.6 * C(a + 1), 60, 3.6 * S(a + 1)], [3.6 * C(a + 1), H, 3.6 * S(a + 1)]], 0.14); }
    [[88, 10.5, 6], [140, 8.6, 5], [192, 6.6, 7]].forEach(([y, r, h], q) => { const n = G.pick(36, 22, 12), f = (u, v) => { const a = u * TAU, t = (v - 0.5) * PI * 0.94, c = Math.abs(C(t)) ** 0.75; return [r * c * C(a), y + h * S(t), r * c * S(a)]; }; G.surf(f, n, G.pick(4, 3, 2), { v0: 0, v1: 0.3, part: PART.shell, glow: 0.4 }); G.surf(f, n, G.pick(6, 4, 2), { v0: 0.3, v1: 0.74, part: PART.glass, np: Math.round(r * 2.4) }); G.surf(f, n, G.pick(4, 3, 2), { v0: 0.74, v1: 1, part: PART.shell }); for (const v of [0.3, 0.74]) neon(G, seq(n, (i) => f(i / n, v)).map((p) => [p[0] * 1.02, p[1], p[2] * 1.02]), 0.18, q % 2 ? PART.led2 : PART.led, true); });
    mast(G, 0, H, 0, 40, 0.5);
  } },
  // 캡슐 건물: 기둥에 둥근 방이 다닥다닥
  capsule: { W: 25, D: 25, H: 70, style: 2, rooms: 1, build(G) {
    const H = 66, B = new Body(oval(7.4, 7.4, 6), H), r = rng(61), rows = 18, dh = H / rows; B.glass(G, G.pick(24, 14, 8), 1, 20); B.lid(G, 24);
    if (G.q) for (let k = 0; k < rows; k++) for (let j = 0; j < 12; j++) { if (r() < 0.27) continue; pod(G, B, (j + 0.5) / 12, (k + 0.5) / rows, 4.2, dh * 0.86, 2.6 + r() * 2.4, r()); }
    else B.glass(G, 10, 1, 14, { o: 3.6 });
    for (let j = 0; j < 4; j++) { const a = B.at(j / 4 + 0.125, 0, 0.5); G.tube([[a[0], 0, a[2]], [a[0], H + 3, a[2]], [a[0] * 0.7, H + 3.4, a[2] * 0.7]], 0.4, G.pick(8, 5, 3)); if (G.q > 1) G.tube([[a[0] * 1.06, 0, a[2] * 0.94], [a[0] * 1.06, H + 1, a[2] * 0.94]], 0.18, 5); neon(G, [[a[0] * 1.09, 2, a[2] * 1.09], [a[0] * 1.09, H, a[2] * 1.09]], 0.12, j % 2 ? PART.led : PART.led2); }
    gear(G, 0, 0, H, 7, 12, 9); mast(G, 2, H, 2, 14); mast(G, -3, H, 0, 9, 0.25);
  } },
  // 소용돌이 비탈길을 두른 둥근 통
  drum: { W: 38, D: 33, H: 58, style: 1, rooms: 3, build(G) {
    const H = 54, B = new Body(oval(14.5, 12), H, (v) => { const s = 1 + 0.06 * S(PI * v); return [s, s, 0, 0, 0]; }), n = G.pick(150, 72, 30), turns = 6; B.glass(G, G.pick(48, 28, 16), G.pick(6, 3, 2), 32); B.lid(G, 32);
    const L = (o, dy) => seq(n + 1, (i) => { const k = i / n; return B.at(k * turns, 0.05 + 0.9 * k, o * (1 - 0.25 * k), dy); });
    const a = L(0, 0), b = L(3.6, 0.15), band = (p, q, nn, part, gl) => G.grid(n, 1, (i, j) => [(j ? q : p)[i], nn(i), [i * 1.6, j, gl, part]]), out = (i) => { const k = B.nor((i / n) * turns, 0.05 + (0.9 * i) / n); return [k[0], 0, k[1]]; };
    band(a, b, () => [0, 1, 0], PART.shell, 0); band(L(0, -0.5), L(3.6, -0.35), () => [0, -1, 0], PART.shell, 0.8); band(L(3.6, -0.35), L(3.6, 1.0), out, PART.shell, 0.3); neon(G, L(3.72, 0.35), 0.11, PART.led); if (G.q) neon(G, L(3.6, 1.12), 0.07, PART.led2, false, 0.7);
    B.ring(G, 1, { o1: 2.2, th: 0.8, dy: 0.8, edge: PART.led2, glow: 1, o0: -3 }); garden(G, B, 1, -4, 1, 21); gear(G, 0, 0, H, 9, 13); mast(G, 0, H, 0, 13);
  } },
  // 모퉁이가 둥근 상가 (낮은 거리)
  corner: { W: 16, D: 15, H: 25.2, style: 3, rooms: 2, build(G) {
    const H = 25.2, B = new Body(oval(6.8, 6.3, 4.4), H), m = G.pick(44, 24, 14); B.glass(G, m, 1, 16, { v0: 0.19, v1: 1 }); B.glass(G, m, 1, 10, { v0: 0, v1: 0.19, part: PART.shop, o: -0.7 }); B.lid(G, m);
    B.ring(G, 0.19, { o1: 1.5, th: 0.35, o0: -0.8, edge: PART.led, glow: 1, dy: 0.1 });
    for (let k = 2; k < 6; k += G.pick(1, 2, 4)) B.ring(G, k / 6, { o1: (u) => 0.9 + 0.45 * S(TAU * 3 * u + k), th: 0.22, edge: k === 4 ? PART.led2 : PART.shell, glow: k === 4 ? 1 : 0.15, o0: -0.1 });
    if (G.q > 1) { for (let k = 2; k < 6; k++) G.tube(seq(m, (i) => B.at(i / m, k / 6, 0.85 + 0.45 * S(TAU * 3 * (i / m) + k), 1.0)), 0.04, 4, { closed: true }); for (let i = 0; i < 10; i++) { const p = B.at((i + 0.5) / 10, 0, 0.1); G.cyl(p[0], 0, p[2], 0.2, 0.2, 4.6, 8, PART.shell, false); } }
    B.ring(G, 1, { o1: 0.8, th: 0.5, dy: 0.9, o0: -0.6 }); neon(G, B.loop(m, 1, 0.86, 0.62), 0.09, PART.led, true); garden(G, B, 1, -3, -0.9, 31); gear(G, 0, 0, H, 4.5, 14, 5);
    if (G.q > 1) { const T = seq(9, (i) => [-3 + 6 * (i / 8), H + 3.4 + 0.9 * S(PI * (i / 8)), 2]); G.tube(T, 0.12, 6, { part: PART.shell }); for (const i of [0, 4, 8]) G.tube([[T[i][0], H, 2], T[i]], 0.1, 5); neon(G, T.map((p) => [p[0], p[1] + 0.2, p[2]]), 0.07, PART.led2); }
  } },
  // 계단식 테라스 (낮은 거리): 물방울 모양 층이 물러나며 쌓임
  terrace: { W: 19, D: 17, H: 34, style: 3, rooms: 2, build(G) {
    for (let k = 0; k < 4; k++) { const s = [1, 0.86, 0.7, 0.5][k], B = new Body(blob(7.4 * s, 6.6 * s, 0.09, 3, k * 1.9), 8.4, () => [1, 1, k * 0.5, 0.5 * k * S(k * 2), -0.7 * k], { y0: k * 8.4 }), m = G.pick(44, 24, 14), np = Math.round(17 * s);
      if (k) B.glass(G, m, 1, np); else { B.glass(G, m, 1, 10, { v0: 0, v1: 0.55, part: PART.shop, o: -0.6 }); B.glass(G, m, 1, np, { v0: 0.55, v1: 1 }); B.ring(G, 0.55, { o1: 1.3, th: 0.35, o0: -0.7, edge: PART.led2, glow: 1 }); }
      if (k) B.ring(G, 0.5, { o1: (u) => 0.8 + 0.5 * S(TAU * 2 * u + k), th: 0.22, glow: 0.1 }); B.ring(G, 1, { o1: 1.4, th: 0.45, o0: -8, dy: 0.45, edge: k % 2 ? PART.led2 : PART.led, glow: 1 }); if (G.q > 1) G.tube(B.loop(m, 1, 1.3, 1.5), 0.045, 4, { closed: true }); garden(G, B, 1, -0.8, 0.9, k + 41); if (!G.q) B.lid(G, m); }
    gear(G, 0, -2, 34, 2.6, 15, 4);
  } },
  // 반달 지붕 셋을 얹은 시장 건물 (낮은 거리)
  vault: { W: 18, D: 15, H: 17, style: 0, rooms: 1, build(G) {
    const w = 5.6, n = G.pick(14, 8, 5), D = 6.4, arc = (c, r, z, y = 0) => seq(n + 1, (i) => { const a = (i / n) * PI; return [c + r * C(a), 8.4 + y + r * 1.5 * S(a), z]; });
    for (const e of [-1, 0, 1]) { const c = e * w, r = w / 2;
      G.grid(n, G.pick(3, 1, 1), (i, j) => { const a = (i / n) * PI, z = -D + (2 * D * j) / G.pick(3, 1, 1); return [[c + r * C(a), 8.4 + r * 1.5 * S(a), z], [C(a), S(a) / 1.5, 0], [z, i / n, 0.1, PART.shell]]; });
      for (const s of [1, -1]) { const L = [[c + r, 4.8, s * D], [c + r, 8.4, s * D], ...arc(c, r, s * D).slice(1, -1), [c - r, 8.4, s * D], [c - r, 4.8, s * D]]; G.face(L, [0, 0, s], PART.glass, 1.4, 3.6); G.face([[c - r, 0, s * (D - 0.8)], [c + r, 0, s * (D - 0.8)], [c + r, 4.8, s * (D - 0.8)], [c - r, 4.8, s * (D - 0.8)]], [0, 0, s], PART.shop, 1.87, 4.8); neon(G, arc(c, r * 0.94, s * (D + 0.22)), 0.1, e ? PART.led : PART.led2); if (G.q) G.tube(arc(c, r, s * (D + 0.05)), 0.22, 6, { part: PART.shell }); G.tube([[c + r, 0, s * D], [c + r, 8.4, s * D]], 0.3, G.pick(8, 5, 3), { part: PART.shell }); }
      if (G.q > 1) for (let z = -4; z <= 4; z += 2) G.tube(arc(c, r, z).map((p) => [p[0], p[1] + 0.06, p[2]]), 0.1, 5, { part: PART.metal }); }
    for (const s of [1, -1]) { G.tube([[-1.5 * w, 0, s * D], [-1.5 * w, 8.4, s * D]], 0.3, G.pick(8, 5, 3), { part: PART.shell }); G.face([[s * 1.5 * w, 0, -D], [s * 1.5 * w, 0, D], [s * 1.5 * w, 8.4, D], [s * 1.5 * w, 8.4, -D]], [s, 0, 0], PART.glass, 1.6, 4.2); G.box(0, 4.7, s * (D + 0.7), 3 * w + 0.8, 0.25, 1.9, 0, PART.shell, 0.6, true); neon(G, [[-1.5 * w - 0.4, 4.75, s * (D + 1.68)], [1.5 * w + 0.4, 4.75, s * (D + 1.68)]], 0.08, PART.led); }
  } },
  // 탑 밑 받침: 모서리가 둥근 두세 층 상가, 위는 정원
  podium: { W: 34, D: 28, H: 13.4, style: 1, rooms: 3, build(G) {
    const H = 12.6, B = new Body(oval(16.4, 13.4, 5.5), H), m = G.pick(64, 32, 16); B.glass(G, m, 1, 26, { v0: 0, v1: 0.4, part: PART.shop, o: -0.9 }); B.glass(G, m, 1, 34, { v0: 0.4, v1: 1 }); B.ring(G, 0.4, { n: m, o1: 1.7, th: 0.4, o0: -1, edge: PART.led, glow: 1 }); B.ring(G, 0.7, { n: m, o1: 0.4, th: 0.2 });
    B.ring(G, 1, { n: m, o1: 1.0, th: 0.7, dy: 0.7, o0: -30, edge: PART.led2, glow: 0.8 }); if (!G.q) B.lid(G, m); if (G.q > 1) for (let i = 0; i < 18; i++) { const p = B.at((i + 0.5) / 18, 0, 0.2); G.cyl(p[0], 0, p[2], 0.32, 0.24, 5, 8, PART.shell, false); } garden(G, B, 1, -3, 0.2, 51);
  } },
  // 고리 탑: 둥근 유리 탑 꼭대기에 커다란 빛 고리 둘
  halo: { W: 66, D: 66, H: 208, style: 0, rooms: 4, build(G) {
    const H = 200, B = new Body(oval(1, 1), H, (v) => { const r = 14.5 + 1.8 * S(PI * v) - 2.5 * v; return [r, r, 0, 0, 0]; }), m = G.pick(44, 26, 14), n = G.pick(64, 40, 20); B.len = 92; B.glass(G, m, G.pick(12, 6, 3), 34); B.lid(G, m);
    for (let k = 2; k * FH < H - 4; k += G.pick(1, 6, 6)) B.ring(G, (k * FH) / H, k % 6 === 2 ? { o1: 0.8, th: 0.55, edge: PART.led, glow: 1 } : { o1: 0.3, th: 0.15 });
    [[29, 186, 1.5, PART.led], [22, 168, 1.0, PART.led2]].forEach(([R, y, r, c], q) => { const tilt = (a) => y + 2.6 * S(a + q * 2); G.tube(seq(n, (i) => { const a = (i / n) * TAU; return [R * C(a), tilt(a), R * S(a)]; }), r, G.pick(10, 6, 4), { part: PART.shell, closed: true, glow: 0.5 }); for (const [dr, dy] of [[0.3, -r - 0.1], [r * 0.85, -r * 0.55], [r + 0.08, 0.2]]) neon(G, seq(n, (i) => { const a = (i / n) * TAU; return [(R + dr) * C(a), tilt(a) + dy, (R + dr) * S(a)]; }), 0.22, c, true); for (let i = 0; i < G.pick(12, 6, 3); i++) { const a = (i / G.pick(12, 6, 3)) * TAU; G.tube([[13 * C(a), y - 13, 13 * S(a)], [R * C(a), tilt(a) - 0.6, R * S(a)]], 0.34, G.pick(6, 4, 3), { part: PART.shell }); if (G.q) G.tube([[13 * C(a), y + 2, 13 * S(a)], [R * C(a), tilt(a) + 0.4, R * S(a)]], 0.2, 4, { part: PART.metal }); } });
    gear(G, 0, 0, H, 9, 17, 8); mast(G, 0, H, 0, 36, 0.6);
  } },
  // 길 바로 옆 긴 유리 건물: 물결치는 층 턱 + 위에서 갈라져 만나는 뼈대 (앞면 아래쪽은 탈것이 비치게 평평)
  hero: { W: 170, D: 38, H: 74, fh: 5.2, style: 0, rooms: 5, build(G) {
    const H = 74, a = 85, b = 19, r = 13, F = 5.2, arc = (x, z, t0) => seq(13, (i) => { const t = t0 + ((i / 12) * PI) / 2; return [x + r * C(t), z + r * S(t)]; }), P0 = poly([...arc(a - r, b - r, 0), ...arc(r - a, b - r, PI / 2), ...arc(r - a, r - b, PI), ...arc(a - r, r - b, PI * 1.5)]), ua = P0.uAt(12), ub = P0.uAt(13), uf = (x) => ua + ((a - r - x) / (2 * (a - r))) * (ub - ua);
    const P = (u, v = 0) => { const p = P0(u); return p[1] > 0 ? [p[0], p[1] + sm(0.27, 0.62, v) * sm(b - r, b, p[1]) * (1 + 1.9 * S(p[0] * 0.07 + 2.4 * v))] : p; }; P.len = P0.len;
    const B = new Body(P, H, null, { cut: (u) => 5.5 + 5 * S(P0(u)[0] * 0.055 + 0.7) }), n = G.pick(150, 64, 26), o1 = (k) => (u) => (k < 5 ? 0.62 : 0.9 + 0.55 * S(P0(u)[0] * 0.12 + k * 0.9)); B.glass(G, n, G.pick(18, 9, 4), 150, { fh: F });
    for (let k = 1; k <= 12; k++) { const L = k % 2 === 0; if (!G.q && !L) continue; B.ring(G, (k * F) / H, { n, o1: o1(k), th: 0.42, edge: PART.shell, glow: 0.22 }); if (G.q || L) neon(G, seq(n, (i) => B.at(i / n, (k * F) / H, o1(k)(i / n) + 0.03, -0.21)), 0.075, L ? PART.led : PART.led2, true); if (G.q > 1 && k > 1 && k < 7) G.tube(seq(n, (i) => B.at(i / n, (k * F) / H, o1(k)(i / n) - 0.08, 1.05)), 0.035, 4, { closed: true }); }
    for (let i = 0; i < 9; i++) for (const e of [1, -1]) { const x0 = -68 + 17 * i, f = (v) => uf(cl(x0 + e * 8.5 * sm(0.48, 1, v) ** 1.2, r - a, a - r)), d = (k) => 2.0 - 0.6 * k; B.rib(G, f, 0, 0.96, G.pick(26, 12, 5), { w: (k) => 1.5 - 0.85 * sm(0.3, 1, k), d, part: PART.metal }); if (G.q) neon(G, seq(27, (j) => { const v = 0.12 + (0.84 * j) / 26; return B.at(f(v), v, d(v) + 0.1); }), 0.07, PART.led2, false, 0.9); }
    B.lid(G, n, 1, -0.2, -0.9); neon(G, B.loop(n, 1, 0.3, 0.2), 0.16, PART.led, true); garden(G, B, 1, -4, -0.8, 61); for (const x of [-60, -30, 0, 30, 60]) { const q = new Geo(G.q); gear(q, x, 0, H - 7, 9, x + 99, 6); G.join(q); }
  } },
  // 가로등: 길 위로 휘어 뻗은 팔 + 세로 빛 막대
  lamp: { W: 1, D: 5, H: 8, style: 0, rooms: 1, build(G) {
    const path = [[0, 0], [-0.12, 1.6], [-0.2, 3.4], [-0.12, 5], [0.2, 6.3], [0.85, 7.25], [1.75, 7.75], [2.8, 7.9], [3.7, 7.8]].map(([z, y]) => [0, y, z]); G.tube(path, (k) => 0.13 - 0.075 * k, G.pick(8, 5, 3), { part: PART.metal }); G.cyl(0, 0, 0, 0.26, 0.16, 0.4, G.pick(10, 6, 4));
    G.tube([[0, 2.0, 0.02], [0, 3.4, -0.02], [0, 4.7, 0.05]], G.pick(0.045, 0.06, 0.12), G.pick(5, 4, 3), { part: PART.led, glow: 0.9 }); G.box(0, 7.72, 2.75, 0.42, 0.1, 2.3, 0, PART.shell); G.tube([[0, 7.66, 1.75], [0, 7.7, 2.75], [0, 7.66, 3.75]], G.pick(0.075, 0.09, 0.16), G.pick(6, 4, 3), { part: PART.led, glow: 1.1 });
  } },
  // 고가 기둥: 위에서 두 팔로 갈라짐 (꼭대기 = H)
  pier: { W: 11, D: 3, H: 20, style: 0, rooms: 1, build(G) {
    const n = G.pick(10, 6, 3), s = G.pick(10, 7, 4); for (const e of [1, -1]) { G.tube(seq(n + 1, (i) => { const k = i / n; return [e * (0.55 + 4.4 * sm(0.45, 1, k) ** 1.4), 20 * k, 0]; }), (k) => 1.25 - 0.35 * k, s, { part: PART.shell }); neon(G, seq(n + 1, (i) => { const k = i / n; return [e * (0.55 + 4.4 * sm(0.45, 1, k) ** 1.4), 20 * k, 1.3 - 0.35 * k]; }), 0.07, e > 0 ? PART.led : PART.led2); }
    G.tube([[-4.9, 19.2, 0], [0, 18.7, 0], [4.9, 19.2, 0]], 0.7, s, { part: PART.shell }); G.cyl(0, 0, 0, 2.4, 2, 0.8, G.pick(16, 10, 6), PART.shell);
  } },
  // ---------- 거리 물건 ----------
  // 길 위를 건너는 빛 문: 둥근 아치 (앞은 다가오는 쪽)
  arch: { W: 21.5, D: 2, H: 8.8, style: 0, rooms: 1, build(G) {
    const m = G.pick(26, 16, 9), arc = (k, z, y = 0) => seq(m + 1, (i) => { const a = (i / m) * PI, c = C(a), q = Math.abs(S(a)); return [Math.sign(c) * Math.abs(c) ** (2 / 3) * 10.15 * k, q ** (2 / 2.5) * 8.3 * k + y, z]; });
    G.tube(arc(1, 0), (k) => 0.42 - 0.2 * S(PI * k), G.pick(8, 6, 4), { part: PART.shell, glow: 0.35 }); for (const e of [1, -1]) neon(G, arc(0.955, e * 0.2), 0.075, PART.led); neon(G, arc(1.045, 0), 0.06, PART.led2);
    if (G.q) { G.tube(arc(0.86, 0, 0.5).slice(Math.round(m * 0.24), Math.round(m * 0.76) + 1), 0.09, 5, { part: PART.metal }); for (let i = Math.round(m * 0.28); i <= m * 0.72; i += 2) { const a = arc(1, 0)[i], b = arc(0.86, 0, 0.5)[i]; G.tube([a, b], 0.05, 4); } }
    for (const e of [1, -1]) { G.cyl(e * 10.15, 0, 0, 0.75, 0.55, 0.5, G.pick(14, 8, 5), PART.shell); if (G.q > 1) neon(G, circle(14, 0.66, 0.52, e * 10.15), 0.04, PART.led2, true); }
  } },
  // 줄에 매단 등불: 넓은 거리용(10개)과 골목용(4개)
  string: { W: 25.5, D: 1, H: 2.4, style: 0, rooms: 1, build(G) { lanterns(G, 25.5, 10, 1.7); } },
  cable: { W: 10, D: 1, H: 2, style: 0, rooms: 1, build(G) { lanterns(G, 10, 4, 0.9); } },
  // 부서지는 물건들
  cone: { W: 0.5, D: 0.5, H: 0.78, style: 0, rooms: 1, build(G) { G.box(0, 0, 0, 0.46, 0.05, 0.46); G.cyl(0, 0.05, 0, 0.17, 0.035, 0.7, G.pick(12, 8, 5), PART.shell); G.cyl(0, 0.24, 0, 0.142, 0.115, 0.13, G.pick(12, 8, 5), PART.led, false, 1.2); G.cyl(0, 0.48, 0, 0.09, 0.066, 0.1, G.pick(12, 8, 5), PART.led, false, 1.2); } },
  crate: { W: 1, D: 1, H: 0.9, style: 0, rooms: 1, build(G) { const B = new Body(oval(0.47, 0.47, 9), 0.86), m = G.pick(24, 16, 8); G.surf((u, v) => B.at(u, v), m, 1, { part: PART.metal }); B.lid(G, m, 1, 0, 0, PART.metal); for (const v of [0.12, 0.88]) B.ring(G, v, { n: m, o1: 0.03, th: 0.07, part: PART.shell, full: false }); neon(G, B.loop(m, 0.5, 0.012), 0.014, PART.led, true, 1.2); if (G.q > 1) for (const e of [1, -1]) { G.box(e * 0.22, 0.86, 0, 0.05, 0.05, 0.5, 0, PART.shell); G.box(0, 0.6, e * 0.475, 0.34, 0.12, 0.02, 0, PART.led2, 0.7); } } },
  barrel: { W: 0.7, D: 0.7, H: 1, style: 0, rooms: 1, build(G) { const n = G.pick(16, 10, 6); G.cyl(0, 0, 0, 0.31, 0.31, 0.96, n, PART.metal); for (const y of [0.04, 0.33, 0.62, 0.9]) G.cyl(0, y, 0, 0.335, 0.335, 0.05, n, PART.shell); G.cyl(0, 0.46, 0, 0.316, 0.316, 0.06, n, PART.led2, false, 1.1); } },
  trash: { W: 1.3, D: 1, H: 0.7, style: 0, rooms: 1, build(G) { [[-0.3, 0.02, 0.36, 0.5], [0.28, -0.1, 0.4, 0.58], [0.05, 0.28, 0.3, 0.4]].forEach(([x, z, r, h], i) => G.surf((u, v) => { const a = u * TAU, q = v * PI * 0.5, w = r * (1 + 0.1 * S(a * 5 + i) + 0.07 * S(a * 9 + v * 6)) * C(q) ** 0.5; return [x + w * C(a), h * (v < 0.9 ? S(q) ** 0.8 : 0.99 + (v - 0.9) * 1.6), z + w * S(a)]; }, G.pick(16, 9, 6), G.pick(6, 4, 2), { part: PART.roof })); if (G.q > 1) G.box(0.5, 0, 0.32, 0.42, 0.26, 0.3, 0.5, PART.shell); } },
  vending: { W: 1.15, D: 0.9, H: 2.05, style: 0, rooms: 1, build(G) { const B = new Body(oval(0.54, 0.4, 7), 1.96, null, { y0: 0.06 }), m = G.pick(28, 16, 8); G.surf((u, v) => B.at(u, v), m, 1, { part: PART.shell }); B.lid(G, m, 1, 0, 0, PART.shell); G.box(0, 0, 0, 0.9, 0.07, 0.6); G.grid(1, 1, (i, j) => [[(i - 0.5) * 0.92, 0.2 + j * 1.7, 0.412], [0, 0, 1], [i, j, 1, PART.vend]]); neon(G, [[-0.5, 0.16, 0.4], [-0.5, 1.94, 0.4], [0.5, 1.94, 0.4], [0.5, 0.16, 0.4]], 0.018, PART.led, true, 1.2); } },
  stall: { W: 2.7, D: 1.7, H: 2.7, style: 0, rooms: 1, build(G) {
    const B = new Body(oval(1.15, 0.5, 6), 0.72, null, { y0: 0.28 }), m = G.pick(28, 16, 8); G.surf((u, v) => B.at(u, v), m, 1, { part: PART.metal }); B.ring(G, 1, { n: m, o1: 0.14, o0: -0.6, th: 0.07 }); neon(G, B.loop(m, 0.12, 0.03), 0.02, PART.led, true, 1.2); for (const e of [1, -1]) { G.tube(circle(G.pick(16, 10, 6), 0.25, 0, 0, 0).map(([x, , z]) => [e * 0.8 + x, 0.27 + z, 0.48]), 0.045, 5, { closed: true }); for (const z of [0.38, -0.4]) G.tube([[e * 1.05, 1, z], [e * 1.1, 2.2, z]], 0.03, 5); }
    const n = G.pick(12, 7, 4), f = (u, v) => { const x = (u - 0.5) * 2.7, z = 1.15 - 1.9 * v, y = 2.62 - 0.55 * (2 * v - 1.1) ** 2 - 0.12 * S(u * PI * 8) ** 2 * (v < 0.02 ? 1 : 0); return [x, y, z]; }; G.surf(f, 16, n, { part: PART.shell }); G.surf(f, 16, n, { part: PART.shell, flip: -1, glow: 0.8 }); neon(G, seq(9, (i) => f(i / 8, 0)).map((p) => [p[0], p[1] - 0.02, p[2] + 0.02]), 0.025, PART.led2, false, 1.2); for (const x of [-0.8, 0.8]) lantern(G, x, 1.95, 0.75, 0.13); if (G.q > 1) { for (let i = 0; i < 7; i++) G.cyl(-0.8 + i * 0.27, 1, 0.1 - 0.2 * (i % 2), 0.09, 0.07, 0.12 + 0.1 * (i % 3), 8, i % 3 ? PART.shell : PART.led2, true, 0.5); G.cyl(1.0, 0, 1.0, 0.16, 0.16, 0.5, 10, PART.shell); }
  } },
  kiosk: { W: 1, D: 1, H: 2.7, style: 0, rooms: 1, build(G) { const m = G.pick(20, 12, 7); G.cyl(0, 0, 0, 0.34, 0.24, 0.16, m, PART.shell); G.tube([[0, 0.1, 0], [0.04, 0.7, 0], [-0.03, 1.3, 0], [0, 1.72, 0]], (k) => 0.12 - 0.05 * k, G.pick(8, 6, 4), { part: PART.metal }); G.tube(circle(m, 0.42, 2.2).map(([x, , z]) => [x, 2.2 + z, 0]), 0.055, G.pick(6, 4, 3), { part: PART.shell, closed: true }); neon(G, circle(m, 0.36, 0).map(([x, , z]) => [x, 2.2 + z, 0]), 0.02, PART.led, true, 1.2); G.tube([[-0.14, 2.36, 0], [0.12, 2.2, 0], [-0.14, 2.04, 0]], 0.035, 5, { part: PART.led2, glow: 1.3 }); } },
  // 시장 문: 기둥 넷에 휜 기와지붕 두 겹, 처마 네온, 매달린 등불 (길을 가로지름)
  mgate: { W: 22.1, D: 3.4, H: 11.6, style: 0, rooms: 1, build(G) {
    for (const x of [-9.55, 9.55, -10.55, 10.55]) { G.cyl(x, 0, 0, 0.42, 0.34, 0.7, G.pick(14, 8, 6), PART.metal); G.cyl(x, 0.6, 0, 0.25, 0.22, Math.abs(x) > 10 ? 6.4 : 8.6, G.pick(12, 8, 5), PART.shell, true, 0.5); neon(G, seq(3, (i) => [x, 1 + i * 2.6, 0.27]), 0.035, x > 0 ? PART.led : PART.led2); }
    for (const [y, w, h, d] of [[6.5, 21.5, 0.5, 0.5], [8.2, 19.9, 0.4, 0.44]]) { G.box(0, y, 0, w, h, d, 0, PART.shell, 0.5, true); for (const z of [1, -1]) neon(G, [[-w / 2, y + h * 0.5, z * (d / 2 + 0.03)], [w / 2, y + h * 0.5, z * (d / 2 + 0.03)]], 0.045, PART.led2); }
    G.box(0, 7.0, 0, 4.4, 1.2, 0.7, 0, PART.metal, 0.4); for (const z of [0.38, -0.38]) { neon(G, [[-2.1, 7.08, z], [2.1, 7.08, z], [2.1, 8.12, z], [-2.1, 8.12, z]], 0.05, PART.led, true, 1.2); HAN.forEach((L, i) => { for (const [P, closed] of L) neon(G, P.map(([x, y]) => [Math.sign(z) * (x * 0.98 + (i - 1) * 1.2), 7.6 + y * 0.92, z]), 0.036, PART.white, !!closed, 1.3); }); }
    const roof = (w, y0, d, up, x0) => { const n = G.pick(28, 16, 8), m = G.pick(8, 5, 3), f = (dy) => (u, v) => { const k = Math.abs(2 * u - 1), e = Math.abs(2 * v - 1); return [x0 + (u - 0.5) * w * (1 + 0.05 * e), y0 + up * k ** 2.6 * (0.45 + 0.55 * e) + 0.95 * (1 - e ** 0.72) + dy, (0.5 - v) * d * (1 + 0.12 * k ** 3)]; }, F = f(0); G.surf(F, n, m, { part: PART.shell, np: w, glow: 0.35 }); G.surf(f(-0.13), n, m, { part: PART.shell, np: w, flip: -1, glow: 0.9 });
      for (const v of [0, 1]) neon(G, seq(n + 1, (i) => { const p = F(i / n, v); return [p[0], p[1] - 0.05, p[2] + (v ? -0.05 : 0.05)]; }), 0.06, PART.led); neon(G, seq(n + 1, (i) => { const p = F(i / n, 0.5); return [p[0], p[1] + 0.1, p[2]]; }), 0.055, PART.led2); if (G.q > 1) for (let i = 1; i < n; i++) for (const v of [0.04, 0.55]) G.tube([F(i / n, v), F(i / n, v + 0.2), F(i / n, v + 0.41)].map((p) => [p[0], p[1] + 0.03, p[2]]), 0.05, 3, { part: PART.shell });
      for (const e of [-1, 1]) { const p = F(e > 0 ? 1 : 0, 0.5); G.tube([[p[0], p[1], 0], [p[0] + e * 0.35, p[1] + 0.35, 0], [p[0] + e * 0.4, p[1] + 0.85, 0]], (k) => 0.14 - 0.1 * k, 5, { part: PART.metal }); } };
    roof(19.7, 9.2, 3.0, 1.1, 0); roof(3.4, 6.95, 2.2, 0.55, -10.05); roof(3.4, 6.95, 2.2, 0.55, 10.05); for (const x of [-7.8, -6, -4.2, -2.6, 2.6, 4.2, 6, 7.8]) lantern(G, x, 5.85, 0, 0.42);
  } },
  // 고가를 감싸는 빛 고리 (가운데가 길 높이)
  hoop: { W: 24, D: 1.4, H: 24, style: 0, rooms: 1, build(G) {
    const n = G.pick(72, 40, 24), P = (r, z) => seq(n, (i) => { const a = (i / n) * TAU; return [r * C(a), 2.4 + r * S(a), z]; }); G.tube(P(11.6, 0), G.pick(0.24, 0.26, 0.34), G.pick(8, 5, 4), { part: PART.shell, closed: true, glow: 0.7 }); for (const z of G.q ? [0.3, -0.3] : [0]) neon(G, P(11.42, z), 0.085, PART.led, true, 1.2); if (G.q) neon(G, P(11.02, 0), 0.045, PART.led2, true);
    for (const a of [0, PI, 0.5 * PI, 1.5 * PI]) { const x = 11.65 * C(a), y = 2.4 + 11.65 * S(a); G.surf((u, v) => { const t = u * TAU, q = (v - 0.5) * PI, k = C(q); return [x + 0.55 * k * C(t), y + 0.55 * S(q), 0.62 * k * S(t)]; }, G.pick(12, 8, 5), G.pick(6, 4, 3), { part: PART.metal, glow: 0.8 }); }
  } },
  // 도는 지구본 홀로그램: 가로세로 줄 + 육지 조각 + 기운 고리 둘 (반지름 1)
  globe: { W: 2, D: 2, H: 2, style: 0, rooms: 1, build(G) {
    const n = G.pick(48, 28, 16), w = G.pick(0.0036, 0.006, 0.011), on = (la, lo, r = 1) => [r * C(la) * C(lo), r * S(la), r * C(la) * S(lo)]; for (let i = 0; i < 9; i++) G.tube(seq(n, (j) => on((j / n) * TAU, (i / 9) * PI)), w, 3, { part: PART.led, closed: true, glow: 0.55 }); for (let i = 1; i < 8; i++) G.tube(seq(n, (j) => on((i / 8 - 0.5) * PI, (j / n) * TAU)), w, 3, { part: PART.led, closed: true, glow: i === 4 ? 1.2 : 0.55 });
    const land = (la, lo) => S(lo * 2.1 + 1.3 * S(la * 2.7)) + 0.8 * S(lo * 3.3 + la * 4.1 + 1.2) + 0.55 * C(la * 5.3 - lo * 1.7) - 0.35 - 0.5 * Math.abs(la) ** 3, m = G.pick(2600, 1000, 320); for (let i = 0; i < m; i++) { const la = Math.asin(1 - (2 * (i + 0.5)) / m), lo = i * 2.39996; if (land(la, Math.atan2(S(lo), C(lo))) < 0) continue; const d = G.pick(0.021, 0.034, 0.06), N = on(la, lo), a = on(la + d, lo, 1.01), b = on(la, lo + d / Math.max(0.2, C(la)), 1.01), c = on(la - d, lo, 1.01), e = on(la, lo - d / Math.max(0.2, C(la)), 1.01), id = [a, b, c, e].map((p) => G.pt(p, N, [i * 0.3, 0, 0.75, i % 5 ? PART.led2 : PART.white])); G.tri(id[0], id[1], id[2]); G.tri(id[0], id[2], id[3]); }
    for (const [r, t, p] of [[1.34, 0.42, PART.led2], [1.52, -0.3, PART.white]]) G.tube(seq(n * 2, (j) => { const a = (j / n) * PI; return [r * C(a), r * S(a) * S(t), r * S(a) * C(t)]; }), w * 1.6, 4, { part: p, closed: true, glow: 1 });
  } },
  // 네온 야자수: 고리 달린 휜 줄기, 잎줄기마다 작은 잎
  npalm: { W: 9.6, D: 9.6, H: 12.4, style: 0, rooms: 1, build(G) {
    const T = (k) => [0.9 * S(k * 1.5) * k, 9.6 * k, 0.25 * S(k * 3)]; G.tube(seq(G.pick(12, 7, 4), (i) => T(i / (G.pick(12, 7, 4) - 1))), (k) => 0.26 - 0.1 * k, G.pick(9, 6, 4), { part: PART.metal, glow: 0.7 }); if (G.q) for (let i = 1; i < G.pick(17, 9, 0); i++) { const k = i / G.pick(17, 9, 1), p = T(k), r = 0.29 - 0.1 * k; G.tube(seq(8, (j) => [p[0] + r * C((j / 8) * TAU), p[1], p[2] + r * S((j / 8) * TAU)]), G.pick(0.024, 0.04, 0.05), 3, { part: PART.led2, closed: true, glow: 1 }); }
    const o = T(1), F = 11; for (let i = 0; i < F; i++) { const a = (i / F) * TAU + 0.2 * (i % 2), up = i % 2 ? 1.5 : 0.7, L = i % 2 ? 3.7 : 4.4, P = (k) => [o[0] + L * k * C(a), o[1] + up * S(k * PI * 0.9) * 1.5 - (i % 2 ? 1.5 : 2.6) * k * k, o[2] + L * k * S(a)], m = G.pick(8, 5, 3); G.tube(seq(m, (j) => P(j / (m - 1))), G.pick(0.034, 0.055, 0.12), G.pick(4, 3, 3), { part: PART.led, glow: 1 });
      const n = G.pick(9, 4, 0); for (let j = 1; j <= n; j++) for (const e of [1, -1]) { const k = 0.12 + (0.85 * j) / n, p = P(k), l = 0.95 * S(Math.min(1, k * 1.15) * PI * 0.86) + 0.12; G.tube([p, [p[0] + l * (0.55 * C(a) - e * 0.75 * S(a)), p[1] - 0.42 * l, p[2] + l * (0.55 * S(a) + e * 0.75 * C(a))]], G.pick(0.02, 0.035, 0.05), 3, { part: PART.led, glow: 0.8 }); } } for (let i = 0; i < 5; i++) { const a = i * 1.26; G.surf((u, v) => { const t = u * TAU, q = (v - 0.5) * PI; return [o[0] + 0.3 * C(a) + 0.17 * C(q) * C(t), o[1] - 0.22 + 0.17 * S(q), o[2] + 0.3 * S(a) + 0.17 * C(q) * S(t)]; }, 6, 4, { part: PART.white, glow: 0.5 }); }
  } },
  // 네온 나무: 휘늘어진 빛 가지 / 빛 꽃잎
  willow: { W: 8.4, D: 8.4, H: 9.4, style: 0, rooms: 1, build(G) {
    const r = rng(77), T = [[0, 0, 0], [0.25, 1.6, 0.1], [-0.1, 3.4, 0.05], [0.2, 5.2, -0.1], [0, 6.6, 0]]; G.tube(T, (k) => 0.3 - 0.19 * k, G.pick(9, 6, 4), { part: PART.metal, glow: 0.4 }); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; G.tube([[0.2 * C(a), 0, 0.2 * S(a)], [0.7 * C(a), 0.12, 0.7 * S(a)], [1.2 * C(a), 0.02, 1.2 * S(a)]], 0.1, 5); }
    const n = G.pick(46, 24, 11); for (let i = 0; i < n; i++) { const a = i * 2.4, R = 1.2 + 2.9 * Math.sqrt((i + 0.5) / n), h = 8.9 - 0.1 * R * R + (r() - 0.5) * 0.5, L = 2.2 + r() * 3.4, m = G.pick(9, 6, 4), P = seq(m, (j) => { const k = j / (m - 1), o = R * Math.min(1, (k * 1.9) ** 0.7), y = k < 0.42 ? 6.2 + (h - 6.2) * S((k / 0.42) * PI * 0.5) : h - L * ((k - 0.42) / 0.58) ** 1.5; return [o * C(a + 0.15 * k), y, o * S(a + 0.15 * k)]; }); G.tube(P, G.pick(0.026, 0.04, 0.09), G.pick(4, 3, 3), { part: i % 4 === 3 ? PART.led2 : PART.led, glow: (k) => G.pick(0.16, 0.13, 0.12) + G.pick(0.5, 0.36, 0.22) * k ** 3 }); if (G.q > 1) { const e = P[m - 1]; G.box(e[0], e[1] - 0.12, e[2], 0.07, 0.10, 0.07, a, PART.white, 0.7); } }
  } },
  bloom: { W: 7.6, D: 7.6, H: 8.4, style: 0, rooms: 1, build(G) {
    const r = rng(31), tips = [], arm = (p, d, L, w, k) => { const q = [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L], m = [(p[0] + q[0]) / 2 + (r() - 0.5) * 0.3 * L, (p[1] + q[1]) / 2 + 0.1 * L, (p[2] + q[2]) / 2 + (r() - 0.5) * 0.3 * L]; G.tube([p, m, q], (t) => w * (1 - 0.45 * t), G.pick(6, 4, 3), { part: PART.metal, glow: 0.5 }); if (!k) { tips.push(q); return; } for (let i = 0; i < 3; i++) { const a = r() * TAU, u = 0.35 + 0.5 * r(); arm(q, [C(a) * (1 - u) + d[0] * 0.5, u, S(a) * (1 - u) + d[2] * 0.5], L * 0.68, w * 0.55, k - 1); } }; arm([0, 0, 0], [0.05, 1, 0.02], 2.9, 0.24, 2);
    const n = G.pick(330, 120, 40), z = G.pick(0.17, 0.27, 0.5); for (let i = 0; i < n; i++) { const t = tips[i % tips.length], a = r() * TAU, b = Math.acos(2 * r() - 1), R = 1.5 * r() ** 0.5, c = [t[0] + R * S(b) * C(a), t[1] + 0.2 + R * 0.7 * C(b), t[2] + R * S(b) * S(a)], u = r() * TAU, v = r() * PI, X = [C(u) * z, S(v) * z * 0.4, S(u) * z], Y = [-S(u) * C(v) * z, S(v) * z, C(u) * C(v) * z], N = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], l = Math.hypot(...N) || 1, pr = i % 7 === 0 ? PART.white : i % 3 ? PART.led : PART.led2; for (const s of [1, -1]) { const nn = N.map((x) => (x * s) / l), id = [[-1, 0], [0, -0.8], [1, 0], [0, 0.8]].map(([p, q]) => G.pt([c[0] + X[0] * p + Y[0] * q, c[1] + X[1] * p + Y[1] * q, c[2] + X[2] * p + Y[2] * q], nn, [i * 7, 0, pr === PART.white ? 0.12 : 0.19, pr])); G.tri(id[0], id[1], id[2]); G.tri(id[0], id[2], id[3]); } }
  } },
  // 큰 관람차 (바퀴는 돌고 다리는 그대로): 가운데가 원점, 앞은 +z
  wheel: { W: 74, D: 6, H: 74, style: 0, rooms: 1, build(G) {
    const n = G.pick(72, 40, 24), ring = (R, z, r, p, g = 1) => G.tube(seq(n, (i) => { const a = (i / n) * TAU; return [R * C(a), R * S(a), z]; }), r, G.pick(7, 5, 3), { part: p, closed: true, glow: g });
    for (const z of [-1.6, 1.6]) { ring(34, z, 0.42, PART.shell, 0.4); ring(34.6, z * 1.1, G.pick(0.14, 0.2, 0.4), PART.led); ring(24, z, 0.2, PART.shell, 0.3); ring(24.4, z, G.pick(0.09, 0.15, 0.3), PART.led2); ring(11, z, G.pick(0.09, 0.15, 0.3), PART.white, 0.8); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; for (const z of [-1.6, 1.6]) { G.tube([[2 * C(a), 2 * S(a), z * 1.4], [34 * C(a), 34 * S(a), z]], G.pick(0.09, 0.12, 0.2), 4, { part: PART.shell }); if (i % 2 === 0) neon(G, [[3 * C(a), 3 * S(a), z * 1.5], [33.6 * C(a), 33.6 * S(a), z * 1.15]], 0.07, i % 4 ? PART.led : PART.led2); } G.tube([[34 * C(a), 34 * S(a), -1.6], [34 * C(a), 34 * S(a), 1.6]], 0.2, 4, { part: PART.shell });
      const c = [35.6 * C(a), 35.6 * S(a)]; G.surf((u, v) => { const t = u * TAU, q = (v - 0.5) * PI, k = Math.abs(C(q)) ** 0.6; return [c[0] + 1.35 * k * C(t), c[1] + 1.5 * S(q), 1.35 * k * S(t)]; }, G.pick(14, 8, 5), G.pick(8, 5, 3), { part: PART.lantern, np: 4 }); }
    G.surf((u, v) => { const t = u * TAU; return [2.6 * C(t), 2.6 * S(t), (v - 0.5) * 5]; }, G.pick(24, 14, 8), 1, { part: PART.shell, flip: -1 }); for (const z of [2.52, -2.52]) G.fan(seq(20, (i) => [2.6 * C((i / 20) * TAU), 2.6 * S((i / 20) * TAU), z]), [0, 0, Math.sign(z)], PART.led2, 0.5);
  } },
  legs: { W: 44, D: 16, H: 48, style: 0, rooms: 1, build(G) { for (const z of [1, -1]) { for (const e of [1, -1]) { G.tube([[e * 21, 0, z * 7.5], [e * 9.5, 24, z * 5.4], [0, 48, z * 3]], (k) => 1.1 - 0.4 * k, G.pick(10, 6, 4), { part: PART.shell }); neon(G, [[e * 21, 0, z * 8.6], [e * 9.5, 24, z * 6.4], [0, 48, z * 3.9]], 0.1, z > 0 ? PART.led : PART.led2); } for (const y of [12, 24, 36]) G.tube([[-21 * (1 - y / 48), y, z * (7.5 - y * 0.094)], [21 * (1 - y / 48), y, z * (7.5 - y * 0.094)]], 0.35, 5, { part: PART.shell }); } } },
};
// ---------- 그림 네온: 관으로 그린 그림 (−1~1 네모 안, 바닥 0~2로 올림) ----------
const cat = (P, n, closed) => { const m = P.length, at = (i) => (closed ? P[(i + m) % m] : P[cl(i, 0, m - 1)]), out = [], N = closed ? m : m - 1; for (let i = 0; i < N; i++) for (let k = 0; k < n; k++) { const t = k / n, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); out.push([f(0), f(1)]); } if (!closed) out.push(P[m - 1]); return out; };
const ell = (x, y, a, b = a, n = 14) => seq(n, (i) => [x + a * C((i / n) * TAU), y + b * S((i / n) * TAU)]);
// 그림마다 [점들, 부분(0 첫 색 1 둘째 색 2 흰색), 닫힘, 부드럽게, 굵기 배]
const ART = {
  cat: [[[[-0.62, -0.42], [-0.78, 0], [-0.74, 0.4], [-0.84, 0.92], [-0.38, 0.62], [0, 0.66], [0.38, 0.62], [0.84, 0.92], [0.74, 0.4], [0.78, 0], [0.62, -0.42], [0.25, -0.66], [-0.25, -0.66]], 0, 1, 1], [ell(-0.33, 0.12, 0.13, 0.19), 1, 1, 0], [ell(0.33, 0.12, 0.13, 0.19), 1, 1, 0], [[[-0.09, -0.14], [0.09, -0.14], [0, -0.24]], 2, 1, 0], [[[-0.24, -0.36], [-0.1, -0.44], [0, -0.26], [0.1, -0.44], [0.24, -0.36]], 0, 0, 1], ...[1, -1].flatMap((e) => [[[[e * 0.48, -0.16], [e * 0.98, -0.06]], 2, 0, 0], [[[e * 0.48, -0.28], [e * 0.96, -0.36]], 2, 0, 0]])],
  fish: [[[[0.95, 0], [0.62, 0.32], [0.1, 0.42], [-0.4, 0.22], [-0.6, 0.07], [-0.98, 0.5], [-0.84, 0], [-0.98, -0.5], [-0.6, -0.07], [-0.4, -0.22], [0.1, -0.4], [0.62, -0.3]], 0, 1, 1], [[[0.52, 0.32], [0.4, 0], [0.52, -0.3]], 1, 0, 1], [ell(0.72, 0.08, 0.05), 2, 1, 0], [[[0.2, 0.42], [0.02, 0.78], [-0.3, 0.27]], 1, 0, 1], [[[0.12, -0.4], [-0.1, -0.72], [-0.24, -0.3]], 1, 0, 1], ...[[0.18, 0.14], [0.18, -0.12], [-0.06, 0.02], [-0.06, 0.26], [-0.28, 0.1], [-0.28, -0.1]].map(([x, y]) => [[[x, y + 0.11], [x - 0.1, y], [x, y - 0.11]], 2, 0, 1])],
  flower: [...seq(6, (k) => { const a = (k / 6) * TAU + 0.26, r = (x, y) => [x * C(a) - y * S(a), x * S(a) + y * C(a)]; return [[r(0.2, 0), r(0.5, 0.27), r(0.92, 0.13), r(0.92, -0.13), r(0.5, -0.27)], k % 2, 1, 1]; }), [ell(0, 0, 0.17), 2, 1, 0], [ell(0, 0, 0.08, 0.08, 9), 2, 1, 0]],
  arrow: seq(4, (k) => [[[-1 + 0.5 * k, 0.62], [-0.52 + 0.5 * k, 0], [-1 + 0.5 * k, -0.62]], k % 2, 0, 0, 3.6]), arrowL: seq(4, (k) => [[[1 - 0.5 * k, 0.62], [0.52 - 0.5 * k, 0], [1 - 0.5 * k, -0.62]], k % 2, 0, 0, 3.6]),
  bowl: [[[[-0.8, 0.02], [0.8, 0.02], [0.66, -0.42], [0.3, -0.74], [-0.3, -0.74], [-0.66, -0.42]], 0, 1, 1], [[[-0.92, 0.04], [0.92, 0.04]], 0, 0, 0], [[[-0.3, -0.78], [-0.34, -0.92], [0.34, -0.92], [0.3, -0.78]], 0, 0, 0], ...[-0.45, -0.1, 0.25].map((x, i) => [[[x, 0.2], [x + 0.12, 0.4], [x - 0.08, 0.62], [x + 0.06, 0.9]], 2, 0, 1]), [[[0.1, 0.06], [0.98, 0.72]], 1, 0, 0], [[[0.28, 0.06], [1, 0.56]], 1, 0, 0], [[[-0.6, -0.2], [-0.3, -0.34], [0, -0.2], [0.3, -0.34], [0.6, -0.2]], 1, 0, 1]],
  glass: [[[[-0.74, 0.7], [0.74, 0.7], [0, -0.1]], 0, 1, 0], [[[0, -0.1], [0, -0.84]], 0, 0, 0], [[[-0.4, -0.88], [0.4, -0.88]], 0, 0, 0], [[[-0.5, 0.42], [-0.2, 0.48], [0.1, 0.38], [0.5, 0.42]], 1, 0, 1], [ell(-0.12, 0.22, 0.1), 2, 1, 0], [[[0.06, 0.05], [0.52, 1]], 1, 0, 0]],
  moon: [[[...seq(15, (i) => { const a = 0.95 + (i / 14) * 4.4; return [-0.15 + 0.82 * C(a), 0.82 * S(a)]; }), ...seq(11, (i) => { const a = 4.95 - (i / 10) * 3.6; return [0.18 + 0.64 * C(a), 0.64 * S(a)]; })], 0, 1, 0], ...[[0.55, 0.42, 0.26], [0.72, -0.28, 0.16], [0.24, -0.02, 0.12]].map(([x, y, r], i) => [seq(8, (k) => { const a = (k / 8) * TAU, q = k % 2 ? r * 0.36 : r; return [x + q * C(a), y + q * S(a)]; }), i ? 2 : 1, 1, 0])],
  palm: [[[[-0.18, -0.95], [-0.02, -0.4], [0.1, 0], [0.16, 0.3]], 0, 0, 1], [[[0.06, -0.95], [0.12, -0.4], [0.2, 0], [0.2, 0.3]], 0, 0, 1], ...[[[0.55, 0.72], [0.98, 0.42]], [[0.5, 0.4], [0.86, 0.02]], [[0.22, 0.78], [0.5, 0.98]], [[-0.1, 0.8], [-0.5, 0.8]], [[-0.25, 0.55], [-0.78, 0.3]], [[-0.12, 0.35], [-0.5, -0.06]]].map((q, i) => [[[0.18, 0.32], ...q], i % 2 ? 1 : 0, 0, 1]), [[[-0.9, -0.95], [-0.4, -0.88], [0.1, -0.97], [0.6, -0.88], [0.95, -0.95]], 1, 0, 1]],
  bolt: [[[[0.12, 1], [-0.52, 0], [-0.06, 0.04], [-0.24, -1], [0.52, 0.2], [0.06, 0.16]], 0, 1, 0], [[[0.4, 0.95], [0.3, 0.6]], 1, 0, 0], [[[-0.6, -0.5], [-0.42, -0.72]], 1, 0, 0]],
  heart: [[seq(28, (i) => { const t = (i / 28) * TAU; return [(16 * S(t) ** 3) / 17.5, (13 * C(t) - 5 * C(2 * t) - 2 * C(3 * t) - C(4 * t)) / 17.5]; }), 0, 1, 0], [seq(28, (i) => { const t = (i / 28) * TAU; return [(16 * S(t) ** 3) / 26, (13 * C(t) - 5 * C(2 * t) - 2 * C(3 * t) - C(4 * t)) / 26]; }), 1, 1, 0]],
  crown: [[[[-0.8, -0.5], [-0.95, 0.42], [-0.46, -0.02], [0, 0.72], [0.46, -0.02], [0.95, 0.42], [0.8, -0.5]], 0, 1, 0], [[[-0.78, -0.68], [0.78, -0.68]], 1, 0, 0], ...[[-0.95, 0.55], [0, 0.86], [0.95, 0.55]].map(([x, y]) => [ell(x, y, 0.08, 0.08, 10), 2, 1, 0])],
  robot: [[[[-0.62, -0.5], [-0.7, 0.1], [-0.56, 0.46], [0.56, 0.46], [0.7, 0.1], [0.62, -0.5], [0.3, -0.64], [-0.3, -0.64]], 0, 1, 1], [ell(-0.28, 0.08, 0.15), 1, 1, 0], [ell(0.28, 0.08, 0.15), 1, 1, 0], [[[-0.3, -0.34], [0.3, -0.34]], 2, 0, 0], [[[0, 0.5], [0, 0.8]], 0, 0, 0], [ell(0, 0.9, 0.09, 0.09, 10), 2, 1, 0], [[[-0.74, 0.2], [-0.92, 0.2], [-0.92, -0.2], [-0.74, -0.2]], 1, 0, 0], [[[0.74, 0.2], [0.92, 0.2], [0.92, -0.2], [0.74, -0.2]], 1, 0, 0]],
  wave: [...seq(3, (k) => [seq(16, (i) => { const t = i / 15, a = 3.4 - t * 5.2, r = (0.62 - 0.15 * k) * (1 - 0.72 * t); return [0.2 + r * C(a) * 1.05, 0.12 + r * S(a)]; }), k === 1 ? 1 : 0, 0, 1]), [[[-1, -0.5], [-0.62, -0.4], [-0.4, -0.05], [-0.36, 0.2]], 0, 0, 1], [[[-1, -0.72], [-0.5, -0.62], [0, -0.74], [0.5, -0.62], [1, -0.72]], 1, 0, 1], [[[-1, -0.9], [-0.5, -0.8], [0, -0.92], [0.5, -0.8], [1, -0.9]], 0, 0, 1], ...[[0.7, 0.6], [0.86, 0.3], [0.5, 0.82]].map(([x, y]) => [ell(x, y, 0.05, 0.05, 8), 2, 1, 0])],
};
export const ARTS = Object.keys(ART).map((k) => 'a_' + k);
for (const [k, L] of Object.entries(ART)) SHAPES['a_' + k] = { W: 2, D: 0.24, H: 2, style: 0, rooms: 1, build(G) { L.forEach(([P, c, closed, soft, fat = 1], i) => { const Q = (soft ? cat(P, G.pick(5, 3, 1), closed) : P).map(([x, y]) => [x, y + 1, c === 1 ? 0.05 : 0]); G.tube(Q, G.pick(0.021, 0.026, 0.045) * fat, G.pick(6, 4, 3), { part: [PART.led, PART.led2, PART.white][c], closed: !!closed, glow: c === 2 ? 0.55 : 0.85 }); if (G.q > 1 && i < 4) for (const j of [0, Q.length >> 1]) G.tube([Q[j], [Q[j][0], Q[j][1], -0.2]], 0.012, 4); }); } };
// 종이 등불 하나 (y = 가운데 높이), 늘어진 줄
function lantern(G, x, y, z, r) { const f = (u, v) => { const a = u * TAU, t = (v - 0.5) * PI * 0.9, c = C(t) ** 0.7; return [x + r * c * C(a), y + r * 1.25 * S(t) / S(PI * 0.45), z + r * c * S(a)]; }; G.surf(f, G.pick(12, 7, 5), G.pick(6, 4, 2), { part: PART.lantern, np: 6 }); for (const e of [1, -1]) G.cyl(x, y + e * r * 1.25 - 0.03, z, r * 0.4, r * 0.4, 0.06, G.pick(8, 5, 4)); if (G.q > 1) G.box(x, y - r * 1.9, z, 0.03, r * 0.6, 0.03, 0, PART.lantern, 1); }
function lanterns(G, W, n, sag) { const y = (k) => 2.3 - sag * (1 - (2 * k - 1) ** 2), P = (k, d = 0) => [(k - 0.5) * W, y(k) + d, 0]; G.tube(seq(G.pick(17, 9, 5), (i) => P(i / (G.pick(17, 9, 5) - 1))), G.pick(0.02, 0.03, 0.06), 4); if (G.q > 1) G.tube(seq(17, (i) => P(i / 16, 0.35 * S(i * 1.3) + 0.3)), 0.012, 3); for (let i = 0; i < n; i++) { const k = (i + 0.7) / (n + 0.4), r = 0.24 + 0.1 * ((i * 7) % 3) / 2; lantern(G, (k - 0.5) * W, y(k) - r * 1.6, 0, r); } }
// 둥근 방 하나: 몸통에서 튀어나온 모서리 둥근 상자 + 동그란 창 (창은 셰이더가)
function pod(G, B, u, v, w, h, d, k) {
  const p = B.at(u, v), n = B.nor(u, v), t = [-n[1], n[0]], N = G.pick(14, 8, 6), at = (a, s, o) => { const c = C(a), q = S(a), x = Math.sign(c) * Math.abs(c) ** 0.5 * (w / 2) * s, y = Math.sign(q) * Math.abs(q) ** 0.5 * (h / 2) * s; return [[p[0] + t[0] * x + n[0] * o, p[1] + y, p[2] + t[1] * x + n[1] * o], [t[0] * c, q, t[1] * c], x / (w / 2), y / (h / 2)]; };
  const strip = (s0, o0, s1, o1, f) => G.grid(N, 1, (i, j) => { const a = ((i + 0.5) / N) * TAU, q = at(a, j ? s1 : s0, j ? o1 : o0), m = q[1]; return [q[0], [m[0] * (1 - f) + n[0] * f, m[1] * (1 - f), m[2] * (1 - f) + n[1] * f], [i * 0.9, j, 0.1, PART.shell]]; });
  strip(1, -0.4, 1, d * 0.86, 0); if (G.q > 1) strip(1, d * 0.86, 0.9, d, 0.6); const s = G.q > 1 ? 0.9 : 1, o = G.q > 1 ? d : d * 0.86;
  const m = G.pt([p[0] + n[0] * o, p[1], p[2] + n[1] * o], [n[0], 0, n[1]], [0, 0, k, PART.pod]), R = Array.from({ length: N }, (_, i) => { const q = at(((i + 0.5) / N) * TAU, s, o); return G.pt(q[0], [n[0], 0, n[1]], [q[2], q[3], k, PART.pod]); }); for (let i = 0; i < N; i++) G.tri(m, R[i], R[(i + 1) % N]);
}
