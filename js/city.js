// 도시 맵 (2026-12-22 사용자 요청 "도시맵 추가하고 싶어 트리포로 최대한 고퀄로 만들어서 사이버펑크 느낌으로"). 사용자 결정:
//   홍콩·도쿄식 뒷골목 + 초대형 미래 도시를 섞고 지름길 하나 · 비 오다가 중간에 그침 · 길은 안 미끄러움 · 빌딩 사이 고가도로 · 네온 터널 · 뒷골목 지름길 · 거대 홀로그램 광고 · 드론과 전광판 · 이름 '도시'
// 코스 (X 동쪽, Y 북쪽, 높이 m): 큰길 출발(동쪽으로, 고가 밑을 지남) → 북쪽 시장 거리(동쪽으로 불룩 — 곧은 뒷골목이 지름길) → 서쪽으로 고가를 오름
//   → 남쪽으로 꺾어 큰길 위를 건넘 → 내려오며 서쪽으로 → 지하 네온 터널 → 북쪽으로 돌아 나와 큰길로
// 순수 JS: 화면·물리·테스트가 같이 씀
import { Track } from './track.js';
import { Obstacles } from './obstacles.js';

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

// 전부 임시값 (사용자가 바꿀 수 있게 한곳에)
export const CITY = {
  street: 10, // 길거리 높이
  deck: 12.2, // 길이 이보다 높으면 고가 (기둥 위 상판), 낮으면 옹벽 위 오르막
  roof: 9.4, lid: 3.6, // 터널 천장 높이 · 길이 이보다 낮은 데만 천장을 덮음 (천장까지 5.8m 넘게)
  tunnel: { wall: 9.55 }, // 터널 벽: 길 가운데에서 m
  arches: [28, 172, 236, 300, 364, 428], mgates: [546, 934], // 길 위를 건너는 빛 문 · 시장 문 자리 (코스 m) — 그림 js/env/cityplan.js, 부딪힘 js/over.js
  // 뒷골목 지름길: 가운데 선 (시장 거리 두 곳을 곧게 이음), 반폭. 가드레일은 양 끝만 끊김
  alley: { path: [[351, 66], [351, 110], [347, 160], [349, 210], [345, 268]], half: 4.2, wall: [46, 178] /* 양옆이 건물 벽인 토막 (입구에서 m) */, sign: 0.12, // sign: 입구 간판 자리 (첫 토막의 비율)
    drive: [[300, 7], [318, 14], [333, 27], [343, 44], [348.5, 64], [350, 85], [349.5, 110], [347.5, 140], [347, 165], [348.5, 195], [349, 215], [348.8, 235], [347.5, 247], [343.5, 257], [335, 264], [322, 267], [302, 268.5], [285, 270]] }, // (v0.207) AI가 다니는 길
  railHole: 20,
};

const POINTS = [
  [-230, 0, 10], [-160, 0, 10], [-80, 0, 10], [10, 0, 10], [110, 0, 10], [210, 0, 10], [285, 3, 10], [328, 20, 10], [349, 56, 10],
  [366, 92, 10], [402, 122, 10], [432, 160, 10], [434, 206, 10], [408, 246, 10], [362, 265, 10], [305, 269, 11.2],
  [245, 272, 15.6], [185, 274, 20.6], [120, 274, 25.8], [55, 270, 30.2], [-10, 258, 32], [-62, 226, 32], [-90, 172, 32], [-98, 110, 32], [-99, 50, 32], [-99, -5, 31.2],
  [-101, -60, 28], [-114, -112, 23.6], [-150, -152, 18.8], [-202, -172, 14], [-258, -177, 9.8], [-312, -174, 5.2], [-366, -165, 1.6], [-422, -150, 0.4], [-476, -122, 0.4], [-514, -76, 0.8], [-520, -24, 3.2],
  [-492, 16, 7.2], [-440, 27, 9.7], [-380, 20, 10], [-310, 5, 10],
];

// 선까지 거리 (꺾은선), 골목 안쪽 위치, 선에서 바깥쪽 (nx, ny)
export function alleyAt(x, y) {
  const P = CITY.alley.path; let best = 1e9, at = 0, run = 0, nx = 0, ny = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, ay] = P[i], ex = P[i + 1][0] - ax, ey = P[i + 1][1] - ay, L = Math.hypot(ex, ey), k = clamp(((x - ax) * ex + (y - ay) * ey) / (L * L), 0, 1), d = Math.hypot(ax + ex * k - x, ay + ey * k - y);
    if (d < best) { best = d; at = run + k * L; nx = (x - ax - ex * k) / (d || 1); ny = (y - ay - ey * k) / (d || 1); } run += L;
  }
  return { d: best, s: at, nx, ny };
}
// 나는 썰매가 다니는 자리 = 길 위와 골목 안. q: track.closest, w: 썰매 반폭 + 여유, z: 지금 높이 (고가 밑·터널 위는 길 위가 아님)
// → { e: 넘어선 만큼 m (0 밑이면 안쪽), nx, ny: 바깥쪽, over: 이보다 높이 떠 있으면 바깥으로 넘어감, lo: 바깥 땅이 적어도 이 높이 }
// (v0.235 사용자 "루돌프 날기로 도시 가드레일 못넘는 거 고쳐줘") 길·고가의 난간은 넘어가고, 건물 벽에만 막힘. 터널 안·골목 가운데는 양옆이 벽이라 그대로, 지하로 내려가는 길은 옆 옹벽보다 높이 떠 있을 때만
const SK = { e: 0, nx: 0, ny: 0, over: 0, lo: 0, high: false }; // high: 고가 — 살짝 스치면 난간을 따라가고, 바깥으로 확실히 꺾어야 넘어감 (굽이에서 모르고 떨어지지 않게)
export function citySky(track, x, y, q, w, z) {
  const A = alleyAt(x, y), g = Math.sign(q.d) || 1, G = CITY.street, r = q.z > z + 3 || (q.z < CITY.lid + 0.1 && z > CITY.roof - 0.6) ? 1e9 : Math.abs(q.d) - (track.wallHalf - w + 0.4), a = A.d - (CITY.alley.half - w + 0.4), pit = r < 1e8 && q.z < G - 0.6;
  if (r < a) { SK.e = r; SK.nx = q.nx * g; SK.ny = q.ny * g; SK.over = !pit ? -1e9 : q.z < CITY.lid + 0.1 ? 1e9 : G + 1.05; } else { SK.e = a; SK.nx = A.nx; SK.ny = A.ny; SK.over = A.s > CITY.alley.wall[0] && A.s < CITY.alley.wall[1] ? 1e9 : -1e9; }
  SK.lo = SK.e > 0 && (r > 1e8 || !pit || z > G + 1) ? G - 0.3 : -1e9; SK.high = r < a && q.z > CITY.deck; return SK;
}
// (v0.236) 나는 썰매만 부딪히는 자리: 가게 차양처럼 땅의 벽보다 튀어나온 것 (js/env/cityplan.js air = [x, y, 반지름, …])
export function cityAir(air) { const O = new Obstacles(); for (let i = 0; i < air.length; i += 3) O.add(air[i], air[i + 1], air[i + 2], CITY.street + 2.4, 4.6); return O; }
// 기본 지형: 평평한 도시 (길 판은 땅보다 30cm 높음 — terrain.js와 같게)
export const cityBase = () => CITY.street - 0.3;
// 땅 종류: 맵 밖도 다 포장된 땅 (terrain.js KIND.road) — 골목에서 안 느려지고 안 미끄러움
export const cityKind = () => 0;
// 터널·옹벽 둘레는 길 바로 옆에서 곧게 (벽 모양이 땅을 가림)
export const cityReach = (track) => (x, y) => { const q = track.closest(x, y, -1, null, Q); return track.z[q.i] < CITY.street - 0.6 || track.z[q.i] > CITY.street + 0.4 ? [10.45, 13.75] : null; };
const Q = {};

let _def = null;
export function cityDef() {
  if (_def) return _def;
  const base = { name: '도시', roadHalf: 6.75, wallHalf: 8.25, points: POINTS, city: true, groundReach: 20 }, t = new Track(base), N = t.count;
  // 고가 구간 [s0, s1]
  let a = -1, b = -1; for (let i = 0; i < N; i++) if (t.z[i] > CITY.deck) { if (a < 0) a = i; b = i; }
  let c = -1, d = -1; for (let i = 0; i < N; i++) if (t.z[i] < CITY.lid) { if (c < 0) c = i; d = i; }
  // 골목 두 끝: 골목 선이 가드레일을 지나는 자리
  const P = CITY.alley.path, hole = (p, from) => { let best = 1e9, s = 0; for (let k = 0; k <= 60; k++) { const x = p[0] + ((from[0] - p[0]) * k) / 60, y = p[1] + ((from[1] - p[1]) * k) / 60, q = t.closest(x, y, -1, null, {}), e = Math.abs(Math.abs(q.d) - t.wallHalf); if (e < best && k > 0) { best = e; s = q.s; } } return s; };
  const s0 = hole(P[0], P[1]), s1 = hole(P[P.length - 1], P[P.length - 2]), h = CITY.railHole / 2;
  _def = { ...base, decks: [[t.s[a], t.s[b]]], tunnel: [t.s[c], t.s[d]], skyIn: citySky, skyLow: CITY.street + 2.5, roof: CITY.roof,
    railGaps: [{ side: 0, s0: s0 - h * 1.3, s1: s0 + h * 0.9 }, { side: 0, s0: s1 - h, s1: s1 + h }], cuts: [{ mu: 10, path: CITY.alley.drive }],
    terrain: { base: cityBase, kindOf: cityKind, reachAt: cityReach(t), cell: 4, margin: 420, reach: 30 } };
  return _def;
}

// ---------- 건물·간판·불빛 자리 ----------
// 네온 색 (선형, 스스로 빛나는 세기 1 기준)
export const NEON = [[1, 0.06, 0.32], [0.04, 0.72, 1], [1, 0.3, 0.03], [0.5, 0.08, 1], [0.05, 1, 0.42], [1, 0.72, 0.28], [1, 0.03, 0.06]];
const inTunnel = (t, i) => t.tunnel && t.s[i] >= t.tunnel[0] && t.s[i] <= t.tunnel[1];

// 결과: { blds, signs, lamps, solids } — blds: { x, y, a(앞면이 보는 쪽), w(옆), d(깊이), h, seed, kind 0 뒷골목·1 큰 빌딩·2 먼 탑, row }
//   signs: { x, y, z, a, w, h, col, tile, s, side, d } (tile: 간판 그림 칸, s·side·d: 길에서 본 자리)
export function cityLayout(track) {
  let seed = 77; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), N = track.count, G = CITY.street, W = track.wallHalf;
  const blds = [], signs = [], lamps = [], solids = [], grid = new Map(), C = 30, key = (i, j) => i * 4096 + j;
  const at = (i, d) => { i = ((i % N) + N) % N; return { x: track.x[i] - track.ty[i] * d, y: track.y[i] + track.tx[i] * d, a: Math.atan2(track.ty[i], track.tx[i]), i }; };
  // 길 표본을 칸에 넣어 두고 네모가 길·골목·다른 건물과 겹치는지 봄
  const road = new Map(); for (let i = 0; i < N; i += 2) { if (inTunnel(track, i)) continue; const k = key(Math.floor(track.x[i] / C), Math.floor(track.y[i] / C)); if (!road.has(k)) road.set(k, []); road.get(k).push(i); }
  const local = (b, x, y) => { const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y; return [dx * c + dy * s, -dx * s + dy * c]; }; // [앞뒤, 옆]
  const rectD = (b, x, y) => { const [f, l] = local(b, x, y); return Math.hypot(Math.max(Math.abs(f) - b.d / 2, 0), Math.max(Math.abs(l) - b.w / 2, 0)); };
  const corners = (b, m = 0) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([p, q]) => { const f = p * (b.d / 2 + m), l = q * (b.w / 2 + m), c = Math.cos(b.a), s = Math.sin(b.a); return [b.x + f * c - l * s, b.y + f * s + l * c]; });
  const hit = (a, b) => { for (const r of [a.a, a.a + Math.PI / 2, b.a, b.a + Math.PI / 2]) { const c = Math.cos(r), s = Math.sin(r), P = corners(a).map((p) => p[0] * c + p[1] * s), Q2 = corners(b).map((p) => p[0] * c + p[1] * s); if (Math.max(...P) < Math.min(...Q2) + 0.15 || Math.max(...Q2) < Math.min(...P) + 0.15) return false; } return true; };
  const free = (b, gap) => {
    const R = Math.hypot(b.w, b.d) / 2, r = Math.ceil((R + 14) / C), ix = Math.floor(b.x / C), iy = Math.floor(b.y / C);
    for (let i = ix - r; i <= ix + r; i++) for (let j = iy - r; j <= iy + r; j++) { for (const q of road.get(key(i, j)) || []) if (rectD(b, track.x[q], track.y[q]) < W + gap) return false; }
    const A = CITY.alley.path; for (let k = 0; k < A.length - 1; k++) for (let t = 0; t <= 1; t += 0.05) if (rectD(b, A[k][0] + (A[k + 1][0] - A[k][0]) * t, A[k][1] + (A[k + 1][1] - A[k][1]) * t) < CITY.alley.half - 0.05) return false;
    const r2 = Math.ceil((R + 40) / C); for (let i = ix - r2; i <= ix + r2; i++) for (let j = iy - r2; j <= iy + r2; j++) for (const q of grid.get(key(i, j)) || []) if (hit(b, q)) return false;
    return true;
  };
  const put = (b) => { b.seed = rnd(); blds.push(b); const k = key(Math.floor(b.x / C), Math.floor(b.y / C)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); return b; };
  const wall = (b) => { const r = Math.min(3, b.d / 2, b.w / 2); for (const e of [1, -1]) { for (let l = -b.w / 2 + r; l <= b.w / 2 - r + 0.01; l += r * 0.7) push(b, e * (b.d / 2 - r), l, r); for (let f = -b.d / 2 + r; f <= b.d / 2 - r + 0.01; f += r * 0.7) push(b, f, e * (b.w / 2 - r), r); } };
  const push = (b, f, l, r) => { const c = Math.cos(b.a), s = Math.sin(b.a); solids.push({ x: b.x + f * c - l * s, y: b.y + f * s + l * c, r, h: Math.min(b.h, 40) }); };
  // 1) 뒷골목: 골목 양옆에 딱 붙은 낮은 건물
  const A = CITY.alley.path, alleyB = [];
  for (let k = 0; k < A.length - 1; k++) { const [ax, ay] = A[k], ex = A[k + 1][0] - ax, ey = A[k + 1][1] - ay, L = Math.hypot(ex, ey), a = Math.atan2(ey, ex);
    for (const e of [1, -1]) for (let s = 1; s < L - 4;) { const w = Math.min(8 + rnd() * 6, L - s), d = 9 + rnd() * 4, m = s + w / 2, o = e * (CITY.alley.half + d / 2), b = { x: ax + (ex * m) / L - (ey / L) * o, y: ay + (ey * m) / L + (ex / L) * o, a: a - (e * Math.PI) / 2, w: w - 0.2, d, h: 11 + rnd() * 16, kind: 0, row: 0 }; if (free(b, 1.6)) { alleyB.push(put(b)); wall(b); } s += w; } }
  // 2) 길가 첫 줄: 큰길·시장은 상가, 고가 둘레는 큰 빌딩
  const rows = [];
  for (const e of [1, -1]) for (let s = 0; s < track.length;) {
    const i = Math.round(s / track.seg) % N, z = track.z[i], high = z > CITY.deck, tun = inTunnel(track, i), market = s > 540 && s < 900, w = (market ? 9 + rnd() * 9 : high ? 24 + rnd() * 22 : 15 + rnd() * 17), d = market ? 12 + rnd() * 6 : 18 + rnd() * 14, m = Math.round((s + w / 2) / track.seg), off = W + (high ? 9 + rnd() * 12 : tun ? 6 : market ? 3.6 : 6.2) + d / 2, p = at(m, e * off);
    const b = { x: p.x, y: p.y, a: p.a - (e * Math.PI) / 2, w: w - 0.4, d, h: market ? 13 + rnd() * 22 : high ? 55 + rnd() * 95 : 24 + rnd() * 60, kind: market ? 0 : 1, row: 1, s: s + w / 2, side: e, front: Math.abs(off) - d / 2 };
    if (free(b, 1.9)) { put(b); if (!high) wall(b); rows.push(b); s += w; } else s += 5;
  }
  // 3) 뒷줄 빌딩과 먼 탑
  for (let k = 0; k < 2600; k++) { const far = k > 1500, i = Math.floor(rnd() * N), o = (rnd() < 0.5 ? -1 : 1) * (far ? 110 + rnd() * 420 : 34 + rnd() * 90), p = at(i, o), w = far ? 34 + rnd() * 46 : 20 + rnd() * 22, d = far ? 34 + rnd() * 46 : 20 + rnd() * 22, b = { x: p.x, y: p.y, a: Math.round(rnd() * 3) * (Math.PI / 2) + (rnd() - 0.5) * 0.12, w, d, h: far ? 130 + rnd() ** 2 * 330 : 45 + rnd() * 120, kind: far ? 2 : 1, row: 2 }; if (free(b, 5)) put(b); }
  // 4) 간판: 골목·길가 건물 앞면에 (세로 간판은 앞면에서 튀어나와 달리는 쪽을 봄, 가로 간판은 앞면에 붙음)
  const sign = (b, l, z, w, h, out, blade, tile, col) => { const c = Math.cos(b.a), s = Math.sin(b.a), f = b.d / 2 + out, x = b.x + f * c - l * s, y = b.y + f * s + l * c, q = track.closest(x, y, -1, null, {}); signs.push({ x, y, z, w, h, a: blade ? b.a + Math.PI / 2 : b.a, blade, tile, col, s: q.s, side: q.d >= 0 ? 1 : -1, d: Math.abs(q.d), rz: q.z }); };
  for (const b of [...alleyB, ...rows]) {
    const alley = b.row === 0, busy = b.kind === 0, n = busy ? 2 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 2.4), base = b.row === 1 && track.z[Math.round(b.s / track.seg) % N] > CITY.deck ? track.z[Math.round(b.s / track.seg) % N] - 3 : G;
    for (let k = 0; k < n; k++) { const col = Math.floor(rnd() * NEON.length), big = busy ? 1 : 1.7;
      if (rnd() < 0.58) { const h = (3 + rnd() * 3.4) * big, w = h * 0.25; if (base + 4 + h < G + b.h) sign(b, (rnd() - 0.5) * (b.w - 1), base + 3.6 + h / 2 + rnd() * Math.min(9 * big, G + b.h - base - 4 - h), w, h, w / 2 + 0.25, true, Math.floor(rnd() * 16), col); }
      else { const w = Math.min(b.w * 0.8, (3.4 + rnd() * 4) * big), h = w * 0.5; if (base + 3.4 + h < G + b.h) sign(b, (rnd() - 0.5) * (b.w - w), base + (alley ? 3.0 : 3.4) + h / 2 + rnd() * Math.min(7 * big, G + b.h - base - 3.6 - h), w, h, 0.18, false, 16 + Math.floor(rnd() * 16), col); } }
  }
  // 5) 가로등: 길거리는 가드레일 바깥, 고가는 상판 끝
  for (let s = 14, k = 0; s < track.length - 8; s += 34, k++) { const i = Math.round(s / track.seg) % N; if (inTunnel(track, i)) continue; const e = k % 2 ? 1 : -1, p = at(i, e * (W + 0.7)); if (alleyAt(p.x, p.y).d < CITY.alley.half + 1) continue; lamps.push({ x: p.x, y: p.y, z: track.z[i], a: p.a - (e * Math.PI) / 2, s: track.s[i], side: e }); if (!track.bridge[i]) solids.push({ x: p.x, y: p.y, r: 0.16, h: 8 }); }
  // 6) 터널·옹벽: 길 옆 벽은 부딪힘
  for (let i = 0; i < N; i += 2) if (track.z[i] < G - 0.7) for (const e of [1, -1]) { const p = at(i, e * (CITY.tunnel.wall + 3)); solids.push({ x: p.x, y: p.y, r: 3, h: 12 }); }
  return { blds, signs, lamps, solids };
}
