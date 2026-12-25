// 네모 세상 맵 (2026-12-25 사용자 요청 "약간 8비트처럼 옛날 레이싱 게임 스타일 복셀로 최대한 공들여서 만들어"). 사용자 결정:
//   달릴수록 바뀌는 세상 (초원 → 사막 → 바다 → 눈산 → 밤 도시, 옛날 게임에서 스테이지가 바뀌던 느낌) · 세상만 네모고 화면은 또렷하게 · 탈것은 지금 모습 그대로 · 동전 줄(능력 게이지) · 부스트 발판 · 스테이지 문
// 코스 (X 동쪽, Y 북쪽, 높이 m): 초원 큰길(동쪽으로) → 언덕을 넘어 → 사막에서 오아시스를 빙 돌아 나와 북쪽으로 → 바다 위 다리를 서쪽으로 → 눈산을 갈지자로 오름
//   → 산꼭대기에서 밤 도시로 내려옴 → 네모난 거리를 꺾어 돌아 → 아침 문을 지나 다시 초원. 한 바퀴 = 하루 (아침 · 한낮 · 노을 · 푸른 저녁 · 밤)
// 순수 JS: 화면·물리·일꾼·시험이 같이 씀
import { Track } from './track.js';

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function hash2(ix, iy) { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function ridged(x, y, n = 4) { let s = 0, amp = 0.5, f = 1, w = 1, m = 0; for (let i = 0; i < n; i++) { let r = 1 - Math.abs(vnoise(x * f + i * 17.3, y * f - i * 9.1) * 2 - 1); r = r * r * w; w = Math.min(1, r * 1.7); s += r * amp; m += amp; amp *= 0.5; f *= 2.03; } return s / m; }

// 전부 임시값 (사용자가 바꿀 수 있게 한곳에)
export const BLOCK = {
  gates: [3030, 468, 1000, 1636, 2420], // 스테이지 문이 선 자리 (코스 m): 초원 · 사막 · 바다 · 눈산 · 밤 도시
  deck: [1132, 1592], // 바다 위 다리
  pyramids: [[752, 214, 1], [812, 330, 0.72], [770, 96, 0.6], [604, 70, 0.62], [672, 372, 0.8]], // [x, y, 크기]
  band: 10, // 길·풀·모래 줄무늬 한 칸 (m)
  hill: { x: 95, y: 262, rx: 200, ry: 112, h: 84 }, // 다섯 세상 한가운데 산
  isles: [[352, 668, 34, 9], [118, 640, 22, 6], [650, 560, 38, 10], [-70, 720, 46, 14], [520, 740, 30, 8], [452, 562, 17, 5]], // 섬 [x, y, 반지름, 높이]
};
// 연못 [x, y, 반지름 x, 반지름 y, 물 높이] (오아시스 · 언덕 너머 호수): 둘레 땅을 물보다 조금 낮게 팜
export const PONDS = [[618, 238, 11, 7.5, 9.9], [336, 2, 30, 17, 10.4]];
export const STAGES = 5;
// 코스 자리 s가 몇째 스테이지인가 (0 초원 · 1 사막 · 2 바다 · 3 눈산 · 4 밤 도시)
export function stageAt(s, L = 3148) { s = ((s % L) + L) % L; const G = BLOCK.gates; return s >= G[0] || s < G[1] ? 0 : s < G[2] ? 1 : s < G[3] ? 2 : s < G[4] ? 3 : 4; }

const POINTS = [
  [0, 0, 6], [64, 0, 6], [128, 0, 6], [184, 5, 6.6], [238, 27, 9.2], [290, 52, 13.4], [344, 60, 15.6], [396, 50, 13.6], [444, 46, 10], [482, 66, 8.2],
  [502, 108, 7.6], [516, 156, 8], [548, 192, 9], [594, 206, 10], [640, 208, 10.8], [661, 217, 11], [670, 238, 11.2], [661, 259, 11.2], [640, 268, 11], [596, 270, 10], [552, 278, 9], [522, 306, 8],
  [512, 350, 6.8], [508, 398, 5.4], [492, 448, 4.6], [454, 486, 4.2], [402, 502, 4.2], [344, 500, 4.2], [286, 488, 4.2], [230, 484, 4.8], [176, 496, 5.4], [122, 514, 5.0], [66, 520, 4.6],
  [8, 512, 5.4], [-50, 500, 8.4], [-110, 496, 13], [-170, 498, 18.4], [-228, 502, 23.4], [-282, 500, 27.4], [-303, 491, 29], [-312, 470, 30.4], [-303, 449, 31.8], [-282, 440, 33], [-236, 440, 35.6], [-188, 440, 38.4], [-140, 438, 40.8], [-119, 429, 41.6], [-110, 408, 42.2], [-119, 387, 42.6], [-140, 378, 42.6],
  [-190, 374, 41], [-240, 364, 37.6], [-286, 338, 33], [-314, 294, 27.6], [-322, 240, 21.6], [-322, 182, 15.8], [-322, 124, 11.4], [-322, 64, 8.8], [-322, 6, 8], [-318, -38, 7.6], [-296, -66, 7.4], [-262, -72, 7.2], [-220, -70, 6.8], [-196, -54, 6.4], [-183, -24, 6.2], [-160, -4, 6], [-120, 0, 6], [-60, 0, 6],
];
// 바닷가 선 (동 → 서). 이 선의 남쪽이 땅
const COAST = [[1500, 300], [900, 330], [660, 356], [585, 392], [545, 436], [505, 462], [440, 446], [380, 424], [300, 416], [220, 422], [150, 444], [100, 478], [62, 512], [40, 534], [0, 548], [-60, 556], [-150, 575], [-300, 600], [-600, 660], [-1500, 700]];

// ---------- 자리마다 미리 셈해 둔 것: 스테이지마다 길까지 거리 · 길 높이를 넓게 편 것 · 바닷가까지 거리 (8m 칸, 사이는 이어서) ----------
export const GRID = { x0: -800, y0: -560, c: 8, nx: 244, ny: 196 };
let _g = null;
// 씨앗(코스 표본)마다 가장 가까운 표본 번호를 칸에 퍼뜨림 (앞뒤로 두 번 훑기)
export function spread(X, Y, idx, x0, y0, c, nx, ny) {
  const B = new Int32Array(nx * ny).fill(-1), D = new Float32Array(nx * ny).fill(1e12);
  const put = (k, i, px, py) => { const dx = px - X[i], dy = py - Y[i], d = dx * dx + dy * dy; if (d < D[k]) { D[k] = d; B[k] = i; } };
  for (const i of idx) { const gx = Math.round((X[i] - x0) / c), gy = Math.round((Y[i] - y0) / c); if (gx < 0 || gy < 0 || gx >= nx || gy >= ny) continue; put(gy * nx + gx, i, x0 + gx * c, y0 + gy * c); }
  for (let r = 0; r < 2; r++) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = x0 + i * c, y = y0 + j * c; if (i && B[k - 1] >= 0) put(k, B[k - 1], x, y); if (j) { if (B[k - nx] >= 0) put(k, B[k - nx], x, y); if (i && B[k - nx - 1] >= 0) put(k, B[k - nx - 1], x, y); if (i < nx - 1 && B[k - nx + 1] >= 0) put(k, B[k - nx + 1], x, y); } }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i, x = x0 + i * c, y = y0 + j * c; if (i < nx - 1 && B[k + 1] >= 0) put(k, B[k + 1], x, y); if (j < ny - 1) { if (B[k + nx] >= 0) put(k, B[k + nx], x, y); if (i < nx - 1 && B[k + nx + 1] >= 0) put(k, B[k + nx + 1], x, y); if (i && B[k + nx - 1] >= 0) put(k, B[k + nx - 1], x, y); } }
  }
  for (let k = 0; k < D.length; k++) D[k] = Math.sqrt(D[k]); return { B, D };
}
const coastDist = (x, y) => { // 바닷가까지 m (땅 쪽 +)
  let best = 1e18, side = 1; for (let i = 0; i < COAST.length - 1; i++) { const [ax, ay] = COAST[i], ex = COAST[i + 1][0] - ax, ey = COAST[i + 1][1] - ay, k = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1), dx = x - ax - ex * k, dy = y - ay - ey * k, d = dx * dx + dy * dy; if (d < best) { best = d; side = ex * dy - ey * dx > 0 ? 1 : -1; } } return Math.sqrt(best) * side; };
function field() {
  if (_g) return _g; const t = new Track({ name: '', roadHalf: 6.75, wallHalf: 8.25, points: POINTS }), { x0, y0, c, nx, ny } = GRID, N = nx * ny, d = [], z = new Float32Array(N), sea = new Float32Array(N), near = new Float32Array(N).fill(1e9);
  for (let k = 0; k < STAGES; k++) { const L = []; for (let i = 0; i < t.count; i += 3) if (stageAt(t.s[i], t.length) === k) L.push(i); const { D } = spread(t.x, t.y, L, x0, y0, c, nx, ny); d.push(D); for (let i = 0; i < N; i++) if (D[i] < near[i]) near[i] = D[i]; }
  // 길 높이를 넓게 편 것: 16m 칸에서 셈해 이음 (가까운 길일수록 크게)
  const P = []; for (let i = 0; i < t.count; i += 12) P.push(t.x[i], t.y[i], t.z[i]); const mx = (nx >> 1) + 1, my = (ny >> 1) + 1, Z = new Float32Array(mx * my);
  for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { const x = x0 + i * 16, y = y0 + j * 16; let a = 0, b = 0; for (let q = 0; q < P.length; q += 3) { const dx = P[q] - x, dy = P[q + 1] - y, e = dx * dx + dy * dy + 40, w = 1 / (e * e); a += w * P[q + 2]; b += w; } Z[j * mx + i] = a / b; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = i >> 1, b = j >> 1, u = (i & 1) / 2, v = (j & 1) / 2, q = b * mx + a; z[j * nx + i] = (Z[q] * (1 - u) + Z[q + 1] * u) * (1 - v) + (Z[q + mx] * (1 - u) + Z[q + mx + 1] * u) * v; sea[j * nx + i] = coastDist(x0 + i * c, y0 + j * c) + (vnoise(i / 3.1, j / 3.1) - 0.5) * 16; }
  return (_g = { d, z, sea, near });
}
// (x, y)의 [스테이지 무게 다섯, 길까지 m, 편 길 높이, 바닷가까지 m] → M에 담음
export const M = { w: new Float64Array(5), d: 0, z: 0, sea: 0, k: 0 };
export function mixAt(x, y) {
  const g = field(), { x0, y0, c, nx, ny } = GRID, fx = clamp((x - x0) / c, 0, nx - 1.001), fy = clamp((y - y0) / c, 0, ny - 1.001), ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, q = iy * nx + ix, a = (1 - u) * (1 - v), b = u * (1 - v), e = (1 - u) * v, f = u * v;
  const L = (A) => A[q] * a + A[q + 1] * b + A[q + nx] * e + A[q + nx + 1] * f; let sum = 0, best = 0; const far = Math.hypot(x - clamp(x, x0, x0 + (nx - 1) * c), y - clamp(y, y0, y0 + (ny - 1) * c));
  for (let k = 0; k < 5; k++) { const d = L(g.d[k]) + 5, w = 1 / (d * d * d * d); M.w[k] = w; sum += w; if (w > best) { best = w; M.k = k; } } for (let k = 0; k < 5; k++) M.w[k] /= sum;
  M.d = L(g.near) + far; M.z = L(g.z); M.sea = L(g.sea) - (far && y > 560 ? far : 0); return M;
}

// 사막 바위산: 계단처럼 깎인 네모 언덕 (노이즈 높이를 층으로)
const mesa = (x, y) => { const m = vnoise(x / 92 + 31.4, y / 92 + 4.2) * 0.72 + vnoise(x / 31 + 5, y / 31) * 0.28; return m < 0.55 ? 0 : m < 0.585 ? 6 : m < 0.63 ? 14 : m < 0.68 ? 22 : 31; };
// 기본 지형 높이 (길 둘레는 terrain.js가 길 높이에 맞춤). 층진 절벽이 많아서 그림은 이 값을 칸 높이로 맞춰 씀 (js/env/blockland.js)
export function blockBase(x, y) {
  mixAt(x, y); const { w, d, sea } = M, n1 = vnoise(x / 64 + 7, y / 64), n2 = vnoise(x / 23, y / 23 + 9); let h = M.z - 0.3;
  if (w[0] > 0.01) h += w[0] * (smooth(20, 90, d) * (11 * n1 - 3.6) + (n2 - 0.5) * 2 * smooth(16, 40, d) + smooth(150, 460, d) * (10 + 52 * ridged(x / 330 + 2, y / 330)));
  if (w[1] > 0.01) h += w[1] * (smooth(18, 60, d) * (6 * vnoise(x / 58 + 3, y / 40) - 1.6) + (d > 40 ? mesa(x, y) : 0) + smooth(260, 620, d) * 60 * ridged(x / 380 + 4, y / 380));
  if (w[2] > 0.01) h += w[2] * (smooth(22, 90, d) * (5 * n1 - 1));
  if (w[3] > 0.01) h += w[3] * (smooth(18, 60, d) * (7 * n1 - 1.5) + (n2 - 0.5) * 3 * smooth(16, 34, d) + smooth(30, 340, d) * (20 + 150 * ridged(x / 410 + 9, y / 410)));
  if (w[4] > 0.01) h += w[4] * (smooth(20, 80, d) * (6.6 - M.z) + smooth(420, 900, d) * 90 * ridged(x / 420, y / 420 + 6));
  const H = BLOCK.hill, e = 1 - ((x - H.x) / H.rx) ** 2 - ((y - H.y) / H.ry) ** 2; if (e > 0) h += H.h * e ** 1.35 * (0.62 + 0.62 * ridged(x / 120 + 1, y / 120 + 2)) * smooth(28, 80, d);
  for (const [px, py, rx, ry, pz] of PONDS) { const q = Math.hypot((x - px) / rx, (y - py) / ry) + (n2 - 0.5) * 0.12; if (q < 2.2) h = q < 1 ? pz - 1.1 : pz + 0.55 + (h - pz - 0.55) * smooth(1.02, 2.2, q); }
  if (sea < 70) { const p = sea > 0 ? 0.55 + sea * 0.055 : -0.9 - Math.min(5, -sea * 0.12), k = smooth(6, 70, sea); h = p + (h - p) * k; for (const [ix, iy, r, up] of BLOCK.isles) { const q = Math.hypot(x - ix, y - iy) / r + (n2 - 0.5) * 0.5; if (q < 1.25) h = Math.max(h, -1.2 + (up + 1.2) * smooth(1.25, 0.25, q)); } }
  return h;
}
// 땅 종류 (terrain.js KIND): 0 포장(밤 도시) · 1 풀 · 2 모래 · 3 바다 · 6 눈
export function blockKind(x, y, h) { if (h < 0) return 3; mixAt(x, y); const k = M.k; return k === 0 ? 1 : k === 1 ? 2 : k === 2 ? (M.sea < 42 ? 2 : 1) : k === 3 ? (M.sea < 14 ? 2 : 6) : 0; }

// 발밑 먼지 색 (스테이지마다): 연기·말발굽·폭발이 씀
const DUST = [[0.56, 0.52, 0.36], [0.84, 0.66, 0.42], [0.76, 0.66, 0.56], [0.86, 0.91, 0.98], [0.46, 0.45, 0.58]];
export const blockDust = (x, y) => DUST[mixAt(x, y).k];

// 나는 썰매: 빌딩과 피라미드는 너무 높아서 넘지 않고 벽에 막혀 옆으로 비켜 감 (js/car.js _glide, js/city.js citySky와 같은 꼴). 다른 데는 null = 나무·집을 넘어 다님
const SK = { e: 0, nx: 0, ny: 0, over: -1e9, lo: -1e9, high: false };
export function blockSky(track, x, y, q, w) {
  mixAt(x, y); if (!(M.w[4] > 0.35) && !BLOCK.pyramids.some(([a, b, s]) => Math.hypot(x - a, y - b) < 60 * s + 16)) return null;
  const g = Math.sign(q.d) || 1; SK.e = Math.abs(q.d) - (track.wallHalf - w + 0.4); SK.nx = q.nx * g; SK.ny = q.ny * g; return SK;
}

let _def = null;
export function blockDef() {
  return _def || (_def = { name: 'block', roadHalf: 6.75, wallHalf: 8.25, points: POINTS, block: true, skyIn: blockSky, skyLow: 1e9, skyMax: 16, groundReach: 20, decks: [BLOCK.deck], terrain: { base: blockBase, kindOf: blockKind, cell: 4, margin: 420, reach: 26 } });
}
