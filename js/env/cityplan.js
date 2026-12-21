// 도시 맵에 무엇을 어디에: 건물(모양 고르기)·구름다리·가로등·기둥·전광판·바닥 불빛·부딪히는 자리 (자리의 바탕은 js/city.js cityLayout). 순수 JS
import { CITY, cityLayout, alleyAt } from '../city.js';
import { SHAPES, shapeGeo, tubeBridge } from './cityshape.js';
import { Geo, PART, sampler } from './citygeo.js';

// 전부 임시값
export const LOOK = {
  hero: { x: -108.4, y0: 132, y1: -38, d: 38, h: 74, z: 20.5 }, // 길 바로 오른쪽 긴 유리 건물: 앞면 x · 남북 끝 · 깊이 · 키 · 바닥 높이 (큰길 위에 떠 있음)
  over: { s: [1372, 1660], d: 17.5, up: 8.2, half: 4.6 }, // 왼쪽 머리 위 고가: 구간 · 길에서 옆으로 · 위로 · 반폭 m
  bridges: [[1105, 12.5, 2.9], [1318, 13.5, 3.4], [1572, 12, 3.1]], // 길을 건너는 유리 관 구름다리: s · 길에서 위로 m · 관 반지름
  ghost: { behind: 3, fwd: 9.5, up: 1.75, k: 2.1 }, // 유리에 비친 탈것: 진짜 거울 자리(왼쪽 앞에선 난간에 가려 안 보임)보다 앞·위로 당겨 보이게
  plaza: [-104, 270, 58, 36], // 홀로그램 용이 떠 있는 광장 (건물을 비움): x · y · 반폭 · 반깊이
  halos: [[-72, -330, 1.05], [-232, 262, 0.95], [30, 420, 1.15]], // 고리 탑: x · y · 크기
  // 앞쪽에 크게 보이는 전광판: s · 옆 · 위 · 너비 · 높이 · 그림 · 길 쪽으로 돌린 각 · 휜 각
  boards: [[1428, 27, 17, 14, 21, 1, 0.5, 0.9], [1512, 27, 15, 13, 19, 0, 0.45, -0.7], [1196, 21, 14, 11, 17, 2, 0.4, 1.0], [1352, -17, 13, 10, 16, 1, 0.4, 0.8], [1640, 25, 13, 12, 18, 3, 0.4, 0.9]],
};
const TALL = ['twist', 'pine', 'sail', 'lobes', 'gate', 'crystal', 'needle', 'tubes', 'moons', 'brace', 'saucer'], HIGH = ['twist', 'dancer', 'pine', 'sail', 'saucer', 'moons', 'flag', 'stack', 'crystal', 'tubes', 'brace', 'gate'], MID = ['dancer', 'flag', 'stack', 'drum', 'tubes', 'twist', 'capsule', 'brace'], LOW = ['corner', 'terrace', 'vault', 'capsule', 'drum'];

// 부서지는 거리 물건: 반지름 m · 치었을 때 남는 속도 · 조각 수 · 무거움 (사용자 결정 "물건에 따라 다름" — 숫자는 내가 정한 임시값)
export const PROPS = { cone: { r: 0.26, keep: 0.996, n: 4 }, trash: { r: 0.55, keep: 0.992, n: 9 }, crate: { r: 0.55, keep: 0.982, n: 10 }, barrel: { r: 0.36, keep: 0.975, n: 8 }, kiosk: { r: 0.32, keep: 0.95, n: 10 }, stall: { r: 1.15, keep: 0.86, n: 22, hard: 3 }, vending: { r: 0.62, keep: 0.8, n: 20, hard: 5 } };
// 건물 앞면이 가운데에서 옆으로 lx m 간 자리에서 얼마나 앞에 있나 (모양의 유리 점에서 잼, 키 40m까지)
const FR = new Map();
export function frontOf(b, lx) {
  const S = SHAPES[b.k]; if (!FR.has(b.k)) { const G = shapeGeo(b.k, 1), n = 24, A = new Float32Array(n + 1).fill(-1); for (let i = 0; i < G.P.length / 3; i++) { const pr = G.A[i * 4 + 3], y = G.P[i * 3 + 1], z = G.P[i * 3 + 2]; if ((pr !== 0 && pr !== 8) || y > 40 || z < 0) continue; const k = Math.round((G.P[i * 3] / S.W + 0.5) * n); if (k >= 0 && k <= n) A[k] = Math.max(A[k], z); } for (let k = 1; k <= n; k++) if (A[k] < 0) A[k] = A[k - 1]; for (let k = n - 1; k >= 0; k--) if (A[k] < 0) A[k] = A[k + 1]; FR.set(b.k, A); }
  const A = FR.get(b.k), q = Math.min(24, Math.max(0, (lx / b.w + 0.5) * 24)), i = Math.min(23, Math.floor(q)); return ((A[i] + (A[i + 1] - A[i]) * (q - i)) * b.d) / S.D;
}
export function cityScene(track) {
  const H = LOOK.hero, O = LOOK.over, base = CITY.street - 0.3, list = [], ads = [], L = cityLayout(track), at = sampler(track); let seed = 41; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const side = (s, d) => { const p = at(s); return { x: p.x - p.ty * d, y: p.y + p.tx * d, z: p.z, a: p.a }; }, hue = () => rnd() * 0.95;
  const last = []; // 이웃끼리 같은 모양이 안 겹치게
  const pick = (names, b, h) => { let best = null, bc = 1e9; for (const k of names) { const S = SHAPES[k], near = last.reduce((c, q) => c + (q.k === k && Math.hypot(q.x - b.x, q.y - b.y) < 130 ? 1.1 : 0), 0), c = Math.abs(Math.log((b.w / b.d) / (S.W / S.D))) * 0.9 + Math.abs(Math.log((h / Math.sqrt(b.w * b.d)) / (S.H / Math.sqrt(S.W * S.D)))) * 0.75 + near + rnd() * 0.55 + (k === 'capsule' ? 0.45 : 0); if (c < bc) { bc = c; best = k; } } last.push({ k: best, x: b.x, y: b.y }); return best; };
  // 1) 건물 (자리는 js/city.js): 높은 탑은 받침 상가 위에
  for (const b of L.blds) {
    const q = track.closest(b.x, b.y, -1, null, {}), r = Math.hypot(b.w, b.d) / 2;
    if (b.x < H.x + 4 + r && b.x > H.x - H.d - r - 4 && b.y < H.y0 + r + 3 && b.y > H.y1 - r - 3) continue; // 긴 유리 건물 자리
    if (q.s > O.s[0] - 20 && q.s < O.s[1] + 20 && q.d > 0 && q.d < O.d + O.half + 2 + r) continue; // 머리 위 고가 자리
    if (Math.abs(b.x - LOOK.plaza[0]) < LOOK.plaza[2] + r && Math.abs(b.y - LOOK.plaza[1]) < LOOK.plaza[3] + r) continue;
    if (LOOK.halos.some(([x, y, k]) => Math.hypot(b.x - x, b.y - y) < 18 * k + r)) continue;
    const low = b.kind === 0, h = low ? b.h : Math.max(b.h, 46), k = pick(low ? LOW : b.row === 2 && b.kind === 2 ? TALL : h > 78 ? HIGH : MID, b, h), pod = !low && b.row === 1 && track.z[q.i] < CITY.deck + 2, hue1 = hue(), it = { k, x: b.x, y: b.y, z: base, a: b.a, w: b.w, d: b.d, h, seed: b.seed, hue: hue1, hue2: hue(), lit: 0.45 + 0.33 * rnd(), neon: [0.12, 0.35, 0.65, 0.95][Math.floor(rnd() * 4)], row: b.row, s: q.s, side: q.d > 0 ? 1 : -1 };
    if (pod) { list.push({ ...it, k: 'podium', h: 13.4, seed: (b.seed * 3.7) % 1 }); it.w *= 0.86; it.d *= 0.86; it.z = base + 12; it.h = h - 12; } list.push(it);
    if (b.row === 1 && !low && rnd() < 0.42 && !['saucer', 'needle', 'capsule', 'crystal'].includes(k)) { const w = Math.min(15, b.w * 0.5), hh = w * 1.5, z = Math.max(base + 20, track.z[q.i] + 6) + hh / 2 + rnd() * 8; if (z + hh / 2 < base + h * 0.8) ads.push({ x: b.x + Math.cos(b.a) * (it.d / 2 + 0.9), y: b.y + Math.sin(b.a) * (it.d / 2 + 0.9), z, w, h: hh, a: b.a, k: rnd(), t: Math.floor(rnd() * 6), bend: k === 'pine' || k === 'tubes' || k === 'drum' ? 1.1 : 0.55 }); }
  }
  for (const [x, y, k] of LOOK.halos) list.push({ k: 'halo', x, y, z: base, a: 0, w: 66 * k, d: 66 * k, h: 208 * k, seed: rnd(), hue: 0.1 + rnd() * 0.45, hue2: 0.7 + rnd() * 0.2, lit: 0.55 });
  // 2) 길 바로 오른쪽 긴 유리 건물, 그 위의 건물 셋, 밑의 상가
  const hl = H.y0 - H.y1, hy = (H.y0 + H.y1) / 2, cx = H.x - H.d / 2, one = (o) => { const b = { a: 0, seed: rnd(), hue: hue(), hue2: hue(), lit: 0.55, ...o }; list.push(b); return b; };
  one({ k: 'hero', x: cx, y: hy, z: H.z, w: hl, d: H.d, h: H.h, seed: 0.137, hue: 0.45, hue2: 0.75, lit: 0.94, hero: 1 });
  one({ k: 'stack', x: cx - 3, y: hy + 52, z: H.z + H.h - 9, w: 38, d: 32, h: 84, hue: 0.1 }); one({ k: 'flag', x: cx - 2, y: hy - 2, z: H.z + H.h - 9, w: 50, d: 24, h: 66, hue: 0.5, hue2: 0.9 }); one({ k: 'twist', x: cx - 2, y: hy - 56, z: H.z + H.h - 9, w: 32, d: 32, h: 118, hue: 0.7, hue2: 0.3 });
  for (const [y, w] of [[118, 32], [84, 34], [50, 34], [-27, 26]]) one({ k: 'podium', x: cx - 1, y, z: base, w, d: H.d - 3, h: H.z - base + 0.8 });
  // 3) 구름다리 · 가로등 · 고가 기둥
  for (const [s, up, R] of LOOK.bridges) { const p = at(s), c = Math.cos(p.a), sn = Math.sin(p.a), e = 56, A = (k) => [p.x - sn * e * k, p.z + up, -(p.y + c * e * k)], g = [2, 1, 0].map((q) => { const G = new Geo(q); tubeBridge(G, A(1), A(-1), R * 1.15, R); return G; }); one({ geo: g, x: p.x, y: p.y, z: p.z + up - 4, w: 112, d: 112, h: 8, r: 10, rooms: 3, lit: 1, fh: 4.2, hue: 0.3, hue2: 0.9 }); }
  for (const l of L.lamps) { const p = side(l.s, l.side * (track.wallHalf + 0.62)); one({ k: 'lamp', x: p.x, y: p.y, z: track.z[track.closest(p.x, p.y, -1, l.z, {}).i], a: p.a - (l.side * Math.PI) / 2, w: 1, d: 5, h: 8, hue: 1, hue2: 1, ls: 0.6 }); }
  const [d0, d1] = track.decks[0]; for (let s = d0 + 6; s < d1; s += 36) { const p = side(s, 0), h = p.z - 2.0 - base; if (h < 2.5 || track.closest(p.x, p.y, -1, CITY.street, {}).z < p.z - 6 && Math.abs(track.closest(p.x, p.y, -1, CITY.street, {}).d) < track.wallHalf + 6) continue; one({ k: 'pier', x: p.x, y: p.y, z: base, a: p.a, w: 11, d: 3, h, ls: 0.7 }); }
  for (let s = O.s[0] + 20; s < O.s[1]; s += 46) { const p = side(s, O.d), h = p.z + O.up - 1.4 - base; if (Math.abs(p.y) > 12) one({ k: 'pier', x: p.x, y: p.y, z: base, a: p.a, w: 9, d: 2.6, h, ls: 0.7 }); }
  for (const [s, d, up, w, h, t, turn, bend] of LOOK.boards) { const p = side(s, d), e = Math.sign(d), a = p.a - (e * Math.PI) / 2 - e * turn; ads.push({ x: p.x, y: p.y, z: p.z + up, w, h, a, k: rnd(), t, bend }); one({ k: 'pier', x: p.x - Math.cos(a) * 2.2, y: p.y - Math.sin(a) * 2.2, z: base, a, w: w * 0.8, d: 2.4, h: p.z + up + h * 0.2 - base, ls: 0.7 }); }
  // 4) 터널 빛 고리와 문
  { const g = [2, 1, 0].map((q) => tunnelRibs(track, q)), p = at((track.tunnel[0] + track.tunnel[1]) / 2); one({ geo: g, x: p.x, y: p.y, z: 0, w: 250, d: 250, h: 10, r: 150, hue: 0.45, hue2: 0.88, neon: 1 }); }
  // 5) 길을 건너는 빛 문, 시장의 등불 줄, 골목의 등불 줄
  for (const s of [28, 172, 236, 300, 364, 428, 2262, 2330, 2400]) { const p = at(s); one({ k: 'arch', x: p.x, y: p.y, z: p.z - 0.05, a: p.a + Math.PI, w: 17, d: 2, h: 8.8, hue: [0.2, 0.75, 0.9, 0.5][Math.round(s / 60) % 4], hue2: [0.9, 0.5, 0.2, 0.75][Math.round(s / 60) % 4], neon: 0.9, ls: 0.8, still: 1 }); }
  for (let s = 556, k = 0; s < 900; s += 15, k++) { const p = at(s), e = k % 2 ? 0.5 : -0.5; one({ k: 'string', x: p.x, y: p.y, z: p.z + 6.6 + (k % 3) * 0.5, a: p.a + e * 0.22, w: 21, d: 1, h: 2.4, hue: 0.3, hue2: [0.2, 0.6, 0.9][k % 3], ls: 0.5, still: 1 }); }
  const AP = CITY.alley.path, props = []; let run = 0; const prop = (k, x, y, a, z = base + 0.02) => { const S = SHAPES[k], g = 0.94 + rnd() * 0.12; props.push(one({ k, x, y, z, a, w: S.W * g, d: S.D * g, h: S.H * g, hue: hue(), hue2: hue(), ls: 0.32, prop: 1, neon: 0.9 })); };
  for (let i = 0; i < AP.length - 1; i++) { const [ax, ay] = AP[i], ex = AP[i + 1][0] - ax, ey = AP[i + 1][1] - ay, l = Math.hypot(ex, ey), a = Math.atan2(ey, ex); for (let t = 6 - (run % 11); t < l; t += 11) if (t > 0) { const x = ax + (ex * t) / l, y = ay + (ey * t) / l; if (run + t > 8 && run + t < 194) one({ k: 'cable', x, y, z: base + 4.6 + (Math.round(t) % 3) * 0.5, a: a + (rnd() - 0.5) * 0.3, w: 10, d: 1, h: 2, hue: 0.3, hue2: [0.2, 0.6, 0.9][Math.round(t / 11) % 3], ls: 0.4, still: 1 }); }
    for (let t = 3; t < l; t += 3.2 + rnd() * 3.4) { if (run + t < 9 || run + t > 192) continue; const e = rnd() < 0.5 ? 1 : -1, r0 = rnd(), k = r0 < 0.26 ? 'crate' : r0 < 0.44 ? 'trash' : r0 < 0.6 ? 'barrel' : r0 < 0.76 ? 'vending' : r0 < 0.86 ? 'stall' : r0 < 0.95 ? 'kiosk' : 'cone', o = e * (CITY.alley.half - (k === 'stall' ? 1.05 : k === 'vending' ? 0.6 : 0.55 + rnd() * 0.5)); prop(k, ax + (ex * t) / l - (ey / l) * o, ay + (ey * t) / l + (ex / l) * o, a - (e * Math.PI) / 2 + (rnd() - 0.5) * (k === 'vending' || k === 'stall' ? 0.1 : 1.2)); if (k === 'crate' && rnd() < 0.55) prop('crate', ax + (ex * (t + 1.05)) / l - (ey / l) * o, ay + (ey * (t + 1.05)) / l + (ex / l) * o, a + rnd()); }
    run += l; }
  // 갓길의 가벼운 물건 (난간 안쪽: 밟고 지나가면 부서짐) · 보도의 자판기와 노점
  const [ts0, ts1] = track.tunnel; for (let s = 50; s < track.length - 80; s += 21 + rnd() * 26) { const mk = s > 520 && s < 930; if ((s > d0 - 10 && s < d1 + 10 && rnd() < 0.55) || (s > ts0 - 30 && s < ts1 + 30)) continue; const e = rnd() < 0.5 ? 1 : -1, p = side(s, e * (5.1 + rnd() * 0.35)), r0 = rnd(), k = mk ? (r0 < 0.4 ? 'cone' : r0 < 0.7 ? 'crate' : 'barrel') : r0 < 0.75 ? 'cone' : 'barrel'; prop(k, p.x, p.y, p.a + rnd() * 3, p.z + 0.005); if (k === 'cone') for (let q = 1; q < 3; q++) { const p2 = side(s + q * 2.6, e * (5.15 + rnd() * 0.2)); prop('cone', p2.x, p2.y, rnd() * 3, p2.z + 0.005); } }
  for (let s = 20; s < 930; s += 13 + rnd() * 17) { const mk = s > 520, e = rnd() < 0.5 ? 1 : -1, d = e * (mk ? 8.5 : 9.6 + rnd()), p = side(s, d), q = alleyAt(p.x, p.y); if (q.d < CITY.alley.half + 2.5 || track.closest(p.x, p.y, -1, p.z, {}).d * e < 7.6) continue; const r0 = rnd(), k = r0 < 0.42 ? 'vending' : r0 < 0.72 ? 'stall' : 'kiosk'; prop(k, p.x, p.y, p.a - (e * Math.PI) / 2 + (rnd() - 0.5) * 0.15); }
  // 6) 네온 간판: 낮은 건물과 받침 상가 앞면. 세로 간판은 튀어나와 달리는 쪽을 봄
  const signs = [], sign = (b, lx, z, w, h, blade, tile, col) => { const c = Math.cos(b.a), sn = Math.sin(b.a), f = frontOf(b, lx) + (blade ? w / 2 + 0.25 : 0.22); signs.push({ x: b.x + f * c - lx * sn, y: b.y + f * sn + lx * c, z, w, h, a: blade ? b.a + Math.PI / 2 : b.a, blade, tile, col, seed: rnd() }); };
  const col = () => { const r = rnd(); return r < 0.26 ? 0 : r < 0.46 ? 1 : r < 0.66 ? 2 : r < 0.86 ? 3 : 4; };
  for (const b of list) { if (b.geo || b.row === 2 || b.z > base + 1) continue; const low = LOW.includes(b.k), pd = b.k === 'podium'; if (!low && !pd) continue; const n = low ? 2 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 2.4), top = Math.min(b.h - 1, low ? 13 : 11.5);
    for (let i = 0; i < n; i++) { const lx = ((i + 0.5) / n - 0.5) * b.w * 0.62 + (rnd() - 0.5) * 1.5; if (rnd() < 0.62) { const h = 2.6 + rnd() * 2.6, w = h * 0.25, z = base + 5.4 + h / 2 + rnd() * Math.max(0, top - 5.6 - h); sign(b, lx, z, w, h, true, Math.floor(rnd() * 16), col()); } else { const w = Math.min(b.w * 0.45, 2.8 + rnd() * 2.4), h = w * 0.5; sign(b, lx * 0.7, base + 5.7 + h / 2 + rnd() * Math.max(0, top - 6 - h), w, h, false, 16 + Math.floor(rnd() * 16), col()); } } }
  // 7) 드론: 코스를 따라 떠다님 · 홀로그램: 용 하나(고가 굽이 앞)와 잉어 넷
  const drones = Array.from({ length: 16 }, (_, i) => ({ s: (i / 16) * track.length, d: (i % 2 ? 1 : -1) * (3 + rnd() * 7), up: 9.5 + rnd() * 5, v: (i % 3 ? 1 : -1) * (5 + rnd() * 6), k: rnd() })), holos = [{ m: 'dragon', x: LOOK.plaza[0], y: LOOK.plaza[1], z: 33, size: 36, a: 0, k: 0 }, { m: 'koi', x: 210, y: 0, z: 40, size: 24, R: 34, w: 0.16, k: 0.1 }, { m: 'koi', x: 210, y: 0, z: 52, size: 18, R: 26, w: -0.2, k: 0.6 }, { m: 'koi', x: 392, y: 190, z: 42, size: 20, R: 30, w: 0.18, k: 0.35 }, { m: 'koi', x: -300, y: -40, z: 44, size: 26, R: 40, w: -0.14, k: 0.85 }];
  // 바닥에 번지는 불빛: 상가·낮은 건물은 제 네온 색과 가게 불빛, 가로등은 흰 보라
  const LC = [[0.07, 0.3, 1], [0.05, 0.62, 1], [0.42, 0.1, 1], [1, 0.07, 0.62], [1, 0.42, 0.1]], lc = (k) => LC[k < 0.4 ? 0 : k < 0.6 ? 1 : k < 0.82 ? 2 : k < 0.95 ? 3 : 4], lights = [];
  for (const b of list) { if (b.geo || b.still || b.prop || b.z > base + 1 || b.k === 'pier' || b.k === 'hero') continue; if (b.k === 'lamp') { lights.push({ x: b.x + Math.cos(b.a) * 3, y: b.y + Math.sin(b.a) * 3, r: 1, R: 15, col: [1.5, 1.35, 1.7] }); continue; } const c = lc(b.hue), w = lc((b.seed * 5.3) % 0.95), r = Math.min(b.w, b.d) * 0.46; lights.push({ x: b.x, y: b.y, r, R: r + 12, col: [0.5 + c[0] * 1.3 + w[0] * 0.7, 0.34 + c[1] * 1.3 + w[1] * 0.7, 0.55 + c[2] * 1.3 + w[2] * 0.7] }); }
  // 부딪히는 자리: 건물 둘레를 둥근 기둥으로 이어 붙임 (it: 부서질 유리벽의 건물). 기둥·가로등·터널 벽도
  const solids = [], solid = (x, y, z, r, h, it = null) => solids.push({ x, y, z, r, h, it });
  for (const b of list) {
    if (b.geo || b.still || b.prop) continue; const q = track.closest(b.x, b.y, -1, null, {}); if (b.k !== 'hero' && Math.abs(q.d) > 95 + Math.max(b.w, b.d) / 2) continue;
    if (b.k === 'lamp') { if (b.z < CITY.street + 1) solid(b.x, b.y, b.z - 0.5, 0.16, 8, b); continue; } if (b.k === 'pier') { solid(b.x, b.y, b.z - 0.5, 1.5, b.h, b); continue; }
    if (b.z > base + 16 && b.k !== 'hero') continue; const slim = { crystal: 0.94, saucer: 0.42, needle: 0.34, halo: 0.45, lobes: 0.62, capsule: 0.72 }[b.k] || 0.93, e = b.k === 'hero' ? 9 : ['podium', 'corner', 'brace', 'stack', 'vault'].includes(b.k) ? 4.6 : 2.6, w = (b.w / 2) * slim, d = (b.d / 2) * slim, r = Math.min(3, w * 0.8, d * 0.8), c = Math.cos(b.a), sn = Math.sin(b.a), n = Math.max(6, Math.ceil(((w + d) * 3.4) / (r * 0.9)));
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, C1 = Math.cos(t), S1 = Math.sin(t), l = Math.sign(C1) * Math.abs(C1) ** (2 / e) * (w - r), f = Math.sign(S1) * Math.abs(S1) ** (2 / e) * (d - r); solid(b.x + f * c - l * sn, b.y + f * sn + l * c, b.z - 1, r, Math.min(b.h, 60) + 1, b); }
  }
  for (let i = 0; i < track.count; i += 2) if (track.z[i] < CITY.street - 0.7) for (const e of [1, -1]) { const d = e * (CITY.tunnel.wall + 3); solid(track.x[i] - track.ty[i] * d, track.y[i] + track.tx[i] * d, track.z[i] - 0.5, 3, 12); }
  return { list, ads, L, lights, solids, props, signs, drones, holos };
}
// 터널 갈비뼈(빛 고리)와 문: 건물 그물에 같이 넣음 (js/env/cityview.js)
export function tunnelRibs(track, q) {
  const G = new Geo(q), at = sampler(track), [t0, t1] = track.tunnel, W = CITY.tunnel.wall, m = G.pick(20, 14, 8), arc = (s, k, dy = 0, out = 0) => { const p = at(s), hh = CITY.roof - p.z + dy; return Array.from({ length: m + 1 }, (_, j) => { const a = (j / m) * Math.PI, c = Math.cos(a), sn = Math.sin(a), d = Math.sign(c) * Math.abs(c) ** (2 / 3.4) * W * k, z = Math.abs(sn) ** (2 / 2.5) * (hh * k + 0.35) - 0.35 + out; return [p.x - p.ty * d, p.z + z, -(p.y + p.tx * d)]; }); };
  for (let s = Math.ceil(t0 / 8) * 8; s < t1; s += 8) { for (const e of G.q ? [-0.42, 0.42] : [0]) G.tube(arc(s + e, 0.985), 0.17, G.pick(6, 4, 3), { part: PART.shell, glow: 0.5 }); G.tube(arc(s, 0.978), 0.085, G.pick(5, 4, 3), { part: Math.floor(s / 8) % 5 > 2 ? PART.led2 : PART.led, glow: 1.1 }); }
  for (const [s, e] of [[t0, -1], [t1, 1]]) for (let i = 0; i < 4; i++) { G.tube(arc(s + e * (0.2 + i * 0.75), 1.02 + i * 0.055, 0.1, i * 0.12), 0.34 - i * 0.03, G.pick(8, 5, 4), { part: PART.shell, glow: 0.6 }); G.tube(arc(s + e * (0.6 + i * 0.75), 1.0 + i * 0.055, 0.1, i * 0.12), 0.07, 5, { part: i % 2 ? PART.led : PART.led2, glow: 1.2 }); }
  return G;
}
