// 겨울 산장 맵 (v0.143, 사용자 요청 "트리포ai로 약간 크리스마스 느낌에 눈? 얼음 구간도 있는 맵 … 눈사람 같은 거 넣고 약간 밤 느낌 … 밝은 밤"). 사용자 결정 (2026-12-18):
//   눈 덮인 산골 마을 · 언 호수 위를 가로지르기 · 얼음은 '적당히' 미끄러움 · 하늘 = 큰 보름달과 별·오로라·눈·가끔 산타 썰매 · 눈사람은 치면 펑 부서지고 거의 안 느려짐 · 마을 한가운데 큰 트리를 빙 돌기 · 이름 '겨울 산장'
// 코스 (X 동쪽, Y 북쪽, 높이 m): 마을 큰길 출발(동쪽으로) → 광장의 큰 트리를 반시계로 빙 돎 → 북쪽 전나무 숲 오르막 → 고개 → 서쪽으로 내려가 언 호수를 남쪽으로 가로지름 → 호숫가를 돌아 마을로
// 순수 JS: 화면·물리·테스트가 같이 씀
import { Track } from './track.js';

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash2(ix, iy) { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function ridged(x, y) { let s = 0, amp = 0.5, f = 1, w = 1, n0 = 0; for (let i = 0; i < 5; i++) { let n = 1 - Math.abs(vnoise(x * f + i * 17.3, y * f - i * 9.1) * 2 - 1); n = n * n * w; w = Math.min(1, n * 1.7); s += n * amp; n0 += amp; amp *= 0.5; f *= 2.03; } return s / n0; }

// 전부 임시값 (사용자가 바꿀 수 있게 한곳에)
export const WINTER = {
  village: 12, // 마을 높이
  lake: { x: -452, y: -12, rx: 150, ry: 172, z: 4, shore: 46 }, // 언 호수 (타원)
  ice: { grip: 0.5, wide: 5.5, ramp: 26 }, // 얼음길: 접지 배율 (사용자 결정 '적당히') · 옆으로 더 넓어지는 m · 넓어지는 데 걸리는 m
  tree: { x: 232, y: 33, h: 24 }, // 광장 큰 트리 (키 m)
  hill: 48, // 북쪽 고개 높이
  moon: { el: 19, az: 172 }, // 보름달 (호수를 건널 때 앞에 보임)
  snowman: { slow: 0.985, back: 14, far: 90 }, // 치면 속도 1.5%만 줄어듦 · 다시 서는 때(초, 차가 far m 밖일 때)
};
const L = WINTER.lake;
export const lakeDist = (x, y) => { const a = (x - L.x) / L.rx, b = (y - L.y) / L.ry, r = Math.hypot(a, b), w = (vnoise(x / 47 + 3, y / 47) - 0.5) * 26 + (vnoise(x / 17, y / 17 + 5) - 0.5) * 7; return (r - 1) * ((L.rx + L.ry) / 2) + w; }; // 호숫가에서 밖으로 m (안쪽 −)

export function winterBase(x, y) {
  const r = Math.hypot((x + 70) / 1.12, y - 80);
  // 언덕: 북쪽 고개 + 낮은 굴곡
  const ridge = (WINTER.hill - WINTER.village + 2) * Math.exp(-((x + 70) ** 2) / (2 * 190 ** 2) - ((y - 318) ** 2) / (2 * 92 ** 2));
  const roll = (vnoise(x / 110 + 9, y / 110) - 0.5) * 15 * smooth(70, 190, Math.hypot(x - 90, (y - 10) * 1.6)) + (vnoise(x / 29, y / 29) - 0.5) * 2.2;
  let h = WINTER.village + ridge + roll + 9 * smooth(150, 420, r);
  // 둘레 산: 멀수록 높고 뾰족
  if (r > 420) h += 70 * smooth(420, 900, r) + (ridged(x / 820 + 5, y / 820) * 520 + ridged(x / 260, y / 260 + 3) * 90) * smooth(640, 2300, r) + 160 * smooth(1600, 5200, r);
  // 마을 터와 트리 광장은 평평하게
  const vx = Math.max(Math.abs(x - 40) - 130, 0), vy = Math.max(Math.abs(y - 2) - 34, 0), pl = Math.hypot(x - WINTER.tree.x, y - WINTER.tree.y), flat = Math.max(1 - smooth(0, 55, Math.hypot(vx, vy)), 1 - smooth(30, 72, pl));
  if (flat > 0) h += (WINTER.village - 0.2 - h) * flat;
  // 언 호수
  const d = lakeDist(x, y);
  if (d < L.shore) h = d <= 0 ? L.z : L.z + (h - L.z) * smooth(0, L.shore, d);
  return h;
}
// 땅 종류 (terrain.js KIND): 5 얼음(호수) · 6 눈
export const winterKind = (x, y) => (lakeDist(x, y) < -1.5 ? 5 : 6);

const POINTS = [
  [0, 0, 12], [80, 1, 12], [150, 1, 12], [205, 2, 12], [236, 1, 12], [260, 15, 12], [267, 40, 12.2], [252, 63, 12.6], [224, 69, 13], [196, 58, 13.4], [168, 46, 14], [136, 58, 15.5], [122, 96, 18.5],
  [132, 150, 24], [126, 212, 31], [84, 268, 38.5], [18, 298, 44], [-60, 306, 46.5], [-138, 286, 44], [-196, 250, 39], [-262, 248, 33], [-326, 272, 27], [-392, 262, 20.5], [-440, 216, 13], [-462, 160, 6.4],
  [-474, 108, 4.35], [-486, 52, 4.35], [-470, -10, 4.35], [-446, -62, 4.35], [-432, -118, 4.35], [-408, -172, 5.2], [-356, -210, 8], [-290, -204, 10.5], [-236, -160, 12], [-196, -104, 12.4], [-146, -52, 12.2], [-92, -14, 12], [-44, -2, 12],
];

let _def = null;
export function winterDef() {
  if (_def) return _def;
  const base = { name: '겨울 산장', roadHalf: 6.75, wallHalf: 8.25, points: POINTS, winter: true, groundReach: 20 };
  const t = new Track(base), N = t.count, I = WINTER.ice, on = new Uint8Array(N);
  for (let i = 0; i < N; i++) on[i] = lakeDist(t.x[i], t.y[i]) < -4 && t.z[i] < L.z + 0.7 ? 1 : 0;
  let a = 0; while (a < N && !on[a]) a++; let b = N - 1; while (b > 0 && !on[b]) b--;
  const s0 = t.s[a], s1 = t.s[b];
  _def = { ...base, ice: { s0, s1, grip: I.grip, wide: I.wide, ramp: I.ramp }, railGaps: [0, 1].map((side) => ({ side, s0: s0 + 6, s1: s1 - 6 })), terrain: { base: winterBase, kindOf: winterKind, cell: 5, margin: 420, reach: 34 } };
  return _def;
}

// ---------- 소품 자리 ----------
// 집: [종류, x, y, 앞이 보는 쪽(도, 동쪽 0 · 북쪽 90), 키 m] — chalet 큰 산장 · cabin 통나무집 · church 예배당 · hut 얼음낚시 오두막
export const HOUSES = [
  ['chalet', -66, 24, -90, 9.6], ['cabin', -27, 19, -84, 5.6], ['chalet', 14, 25, -90, 9.2], ['cabin', 50, 18.5, -95, 5.8], ['chalet', 90, 24.5, -90, 9.8], ['cabin', 147, 22, -90, 5.5],
  ['cabin', -64, -29, 80, 5.6], ['chalet', -20, -25, 90, 9.4], ['cabin', 22, -18.5, 95, 5.7], ['chalet', 62, -25, 90, 9.9], ['cabin', 104, -18.5, 88, 5.5], ['chalet', 146, -25, 90, 9.3], ['cabin', 190, -19, 92, 5.8],
  ['church', 312, 44, 178, 25], ['chalet', 292, -4, 140, 9.6], ['cabin', 240, -21, 90, 5.6], ['chalet', 246, 98, -82, 9.4], ['cabin', 204, 88, -62, 5.7], ['cabin', 290, 88, -145, 5.6],
  ['cabin', -62, 334, -90, 5.8], ['cabin', -372, -240, 70, 5.7], ['cabin', -262, -216, 112, 5.6], ['chalet', -200, -156, 130, 9.4],
  ['hut', -428, 34, -165, 2.9], ['hut', -418, 14, 150, 2.8], ['hut', -528, 62, 10, 2.9], ['hut', -512, -66, 35, 3.0], ['hut', -391, -44, 170, 2.8],
];
// 모델 크기 (키 1로 봤을 때): 앞이 모델의 어느 축인가 (0 = +x, 1 = +z, 2 = −z), 부딪힘 [반쪽 앞뒤, 반쪽 옆]
export const MODEL = { chalet: { h: 0.776, front: 0, box: [0.44, 0.46] }, cabin: { h: 0.8, front: 1, box: [0.4, 0.46] }, church: { h: 1, front: 2, box: [0.34, 0.29] }, hut: { h: 0.837, front: 0, box: [0.42, 0.27] }, snowman: { h: 1, front: 0 }, bigtree: { h: 1, front: 0 }, gifts: { h: 0.886, front: 0 }, fir: { h: 0.96, front: 0 } };
// 앞이 (dx, dy)를 보게 하는 세로축 돌림
export const faceYaw = (kind, deg) => { const a = (deg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), f = MODEL[kind].front; return f === 0 ? Math.atan2(dy, dx) : f === 1 ? Math.atan2(dx, -dy) : Math.atan2(-dx, dy); };

// 자리 모음: { houses, lamps, garlands, snowmen, gifts, firs, solids }
export function winterProps(track, roadDistAt, heightAt) {
  let seed = 2512; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), N = track.count, P = WINTER.tree;
  const at = (s, d) => { const i = ((Math.round(s / track.seg) % N) + N) % N, x = track.x[i] - track.ty[i] * d, y = track.y[i] + track.tx[i] * d; return { x, y, i, z: heightAt(x, y), a: Math.atan2(track.ty[i], track.tx[i]) }; };
  const solids = [], houses = HOUSES.map(([kind, x, y, deg, h]) => {
    const M = MODEL[kind], k = h / M.h, [bf, bs] = M.box, a = (deg * Math.PI) / 180, r = Math.min(bf, bs) * k * 0.95, n = Math.abs(bf - bs) * k > 1.5 ? 2 : 1;
    for (let q = 0; q < n; q++) { const o = n === 1 ? 0 : (q ? 1 : -1) * (Math.max(bf, bs) * k - r), ax = bf > bs ? a : a + Math.PI / 2; solids.push({ x: x + Math.cos(ax) * o, y: y + Math.sin(ax) * o, r, h }); }
    return { kind, x, y, h, k, r: faceYaw(kind, deg), R: Math.hypot(bf, bs) * k };
  });
  solids.push({ x: P.x, y: P.y, r: 3.4, h: P.h });
  // 등불: { x, y, z, h, v(마을 큰 등) } + 전구 줄 [등 a, 등 b]
  const lamps = [], garlands = [], lamp = (s, d, v) => { const p = at(s, d); lamps.push({ x: p.x, y: p.y, z: p.z, v, a: p.a + (d > 0 ? -Math.PI / 2 : Math.PI / 2) }); solids.push({ x: p.x, y: p.y, r: 0.16, h: 5 }); return lamps.length - 1; };
  for (let s = -84; s <= 196; s += 28) garlands.push([lamp(s, 10.15, 1), lamp(s, -10.15, 1)]);
  for (let k = 0; k < 9; k++) lamp(238 + k * 21, -10.45, 1); // 광장 바깥 둘레
  const turn = []; for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI + 0.2, x = P.x + 21 * Math.cos(a), y = P.y + 21 * Math.sin(a); lamps.push({ x, y, z: heightAt(x, y), v: 1, a: a + Math.PI }); turn.push(lamps.length - 1); } for (let k = 0; k < 8; k++) garlands.push([turn[k], turn[(k + 1) % 8]]);
  const I = track.ice ? [track.s[track.ice.findIndex((v) => v > 0)], 0] : [0, 0]; for (let i = 0; i < N; i++) if (track.ice && track.ice[i] > 0) I[1] = track.s[i];
  for (let s = 450, k = 0; s < I[0] - 10; s += 58, k++) lamp(s, k % 2 ? 10.25 : -10.25, 0);
  for (let s = I[0] + 8; s < I[1]; s += 32) for (const e of [1, -1]) { const i = Math.round(s / track.seg) % N; lamp(s, e * (track.wallHalf + track.wide[i] + 1.9), 2); }
  for (let s = I[1] + 24, k = 0; s < track.length - 110; s += 52, k++) lamp(s, k % 2 ? 10.25 : -10.25, 0);
  // 선물 더미: 트리 둘레
  const gifts = []; for (let k = 0; k < 7; k++) { const a = (k / 7) * 2 * Math.PI + 0.35, R = 7.6 + (k % 2) * 1.5; gifts.push({ x: P.x + R * Math.cos(a), y: P.y + R * Math.sin(a), h: 1.5 + 0.7 * rnd(), r: rnd() * 6.28 }); }
  // 눈사람: 길가(갓길)와 얼음 위 — 치면 부서짐. 출발 자리는 비움
  const snowmen = []; let side = 1;
  for (let s = 46; s < track.length - 90; s += 34 + rnd() * 44) { const i = Math.round(s / track.seg) % N, ice = track.ice && track.ice[i] > 0.9; side = rnd() < 0.7 ? -side : side; const d = ice ? (rnd() * 2 - 1) * (track.wallHalf + track.wide[i] - 2.6) : side * (7.35 + rnd() * 0.35), p = at(s, d); snowmen.push({ x: p.x, y: p.y, z: track.z[i] + 0.02, h: 1.65 + rnd() * 0.5, r: p.a + Math.PI + (rnd() - 0.5) * 1.2 + (d > 0 ? 0.5 : -0.5), s }); }
  for (const [x, y, d] of [[-45, 14, -80], [34, 13.5, -100], [70, 13.2, -70], [2, -13.5, 95], [84, -14, 80], [124, -13.5, 100], [222, 18, -70], [246, 45, 40], [-54, 322, -90]]) snowmen.push({ x, y, z: heightAt(x, y), h: 1.8 + rnd() * 0.5, r: faceYaw('snowman', d), s: -1 }); // 마당
  // 전나무: 길 둘레(빽빽) + 먼 언덕(듬성)
  const firs = { x: [], y: [], z: [], s: [], yaw: [], n: 0 }, grid = new Map(), K = 8;
  const free = (x, y, m) => { const gx = Math.floor(x / K), gy = Math.floor(y / K); for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) for (const k of grid.get(`${i},${j}`) || []) if (Math.hypot(firs.x[k] - x, firs.y[k] - y) < m) return false; return true; };
  const tryFir = (x, y, dens, gap) => {
    if (lakeDist(x, y) < 5 || roadDistAt(x, y) < 12.75 || Math.hypot(x - P.x, y - P.y) < 46) return; if (x > -100 && x < 205 && Math.abs(y - 1) < 33) return;
    const n = vnoise(x / 62 + 4, y / 62) * 0.65 + vnoise(x / 19, y / 19 + 8) * 0.35; if (n < 0.56 - dens * 0.22 + 0.1 * rnd()) return;
    for (const h of houses) if (Math.hypot(h.x - x, h.y - y) < h.R + 4) return; for (const l of lamps) if (Math.hypot(l.x - x, l.y - y) < 4) return; if (!free(x, y, gap)) return;
    const k = firs.n++; firs.x.push(x); firs.y.push(y); firs.s.push(8.5 + 10 * rnd() ** 1.5); firs.yaw.push(rnd() * 6.283); firs.z.push(heightAt(x, y) - 0.25); const key = `${Math.floor(x / K)},${Math.floor(y / K)}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(k);
  };
  for (let k = 0; k < 5200; k++) { const i = Math.floor(rnd() * N), d = (rnd() < 0.5 ? -1 : 1) * (13.25 + 120 * rnd() ** 1.5), x = track.x[i] - track.ty[i] * d, y = track.y[i] + track.tx[i] * d, wood = y > 110 || x < -230; tryFir(x, y, wood ? 1 : 0.35, 4.2); }
  const near = firs.n; for (let k = 0; k < 4200; k++) { const a = rnd() * 6.283, R = 250 + 620 * Math.sqrt(rnd()); tryFir(-90 + R * Math.cos(a) * 1.15, 60 + R * Math.sin(a), 0.75, 9); }
  for (let k = 0; k < near; k++) solids.push({ x: firs.x[k], y: firs.y[k], r: 0.028 * firs.s[k], h: firs.s[k] * 0.8 });
  return { houses, lamps, garlands, snowmen, gifts, firs, solids };
}
// 등불·창문 빛이 땅에 번진 그림 (한 변 n칸, 세상 크기 size m): RGB 빛, A 그 자리 땅 높이 → Float32Array
export function* bakeGlow(P, heightAt, { x0, y0, size, n }) {
  const out = new Float32Array(n * n * 4), c = size / n; for (let j = 0; j < n; j++) { if (j % 16 === 0) yield; for (let i = 0; i < n; i++) out[(j * n + i) * 4 + 3] = heightAt(x0 + (i + 0.5) * c, y0 + (j + 0.5) * c); }
  const add = (x, y, h, R, col) => { for (let j = Math.max(0, Math.floor((y - R - y0) / c)); j <= Math.min(n - 1, (y + R - y0) / c); j++) for (let i = Math.max(0, Math.floor((x - R - x0) / c)); i <= Math.min(n - 1, (x + R - x0) / c); i++) { const d2 = (x0 + (i + 0.5) * c - x) ** 2 + (y0 + (j + 0.5) * c - y) ** 2, e = Math.max(0, 1 - d2 / (R * R)) ** 2 * (h * h * h) / (d2 + h * h) ** 1.5, k = (j * n + i) * 4; out[k] += col[0] * e; out[k + 1] += col[1] * e; out[k + 2] += col[2] * e; } };
  yield; for (const l of P.lamps) l.v === 2 ? add(l.x, l.y, 2.2, 13, [1.5, 0.72, 0.24]) : add(l.x, l.y, l.v ? 5 : 4.4, 26, [1.5, 0.78, 0.3]);
  yield; for (const h of P.houses) { const s = h.kind === 'hut' ? 0.5 : h.kind === 'church' ? 1.2 : 1; add(h.x, h.y, 6 * s, h.R + 15 * s, [1.5, 0.82, 0.32]); }
  add(WINTER.tree.x, WINTER.tree.y, 11, 44, [1.5, 0.95, 0.5]); add(WINTER.tree.x, WINTER.tree.y, 7, 30, [0.5, 0.12, 0.1]);
  return out;
}
