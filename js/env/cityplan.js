// 도시 맵에 무엇을 어디에: 건물(모양 고르기)·구름다리·가로등·기둥·전광판·바닥 불빛·부딪히는 자리 (자리의 바탕은 js/city.js cityLayout). 순수 JS
import { CITY, cityLayout } from '../city.js';
import { SHAPES, tubeBridge } from './cityshape.js';
import { Geo, PART, sampler } from './citygeo.js';

// 전부 임시값
export const LOOK = {
  hero: { x: -108.4, y0: 132, y1: -38, d: 38, h: 74, z: 20.5 }, // 길 바로 오른쪽 긴 유리 건물: 앞면 x · 남북 끝 · 깊이 · 키 · 바닥 높이 (큰길 위에 떠 있음)
  over: { s: [1372, 1660], d: 17.5, up: 8.2, half: 4.6 }, // 왼쪽 머리 위 고가: 구간 · 길에서 옆으로 · 위로 · 반폭 m
  bridges: [[1105, 12.5, 2.9], [1318, 13.5, 3.4], [1572, 12, 3.1]], // 길을 건너는 유리 관 구름다리: s · 길에서 위로 m · 관 반지름
  ghost: { behind: 3, fwd: 9.5, up: 1.75, k: 2.1 }, // 유리에 비친 탈것: 진짜 거울 자리(왼쪽 앞에선 난간에 가려 안 보임)보다 앞·위로 당겨 보이게
  halos: [[-72, -330, 1.05], [-205, 262, 0.95], [30, 420, 1.15]], // 고리 탑: x · y · 크기
  // 앞쪽에 크게 보이는 전광판: s · 옆 · 위 · 너비 · 높이 · 그림 · 길 쪽으로 돌린 각 · 휜 각
  boards: [[1428, 27, 17, 14, 21, 1, 0.5, 0.9], [1512, 27, 15, 13, 19, 0, 0.45, -0.7], [1196, 21, 14, 11, 17, 2, 0.4, 1.0], [1268, -17, 13, 10, 16, 1, 0.4, 0.8], [1640, 25, 13, 12, 18, 3, 0.4, 0.9]],
};
const TALL = ['twist', 'pine', 'sail', 'lobes', 'gate', 'crystal', 'needle', 'tubes', 'moons', 'brace', 'saucer'], HIGH = ['twist', 'dancer', 'pine', 'sail', 'saucer', 'moons', 'flag', 'stack', 'crystal', 'tubes', 'brace', 'gate'], MID = ['dancer', 'flag', 'stack', 'drum', 'tubes', 'twist', 'capsule', 'brace'], LOW = ['corner', 'terrace', 'vault', 'capsule', 'drum'];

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
    if (LOOK.halos.some(([x, y, k]) => Math.hypot(b.x - x, b.y - y) < 18 * k + r)) continue;
    const low = b.kind === 0, h = low ? b.h : Math.max(b.h, 46), k = pick(low ? LOW : b.row === 2 && b.kind === 2 ? TALL : h > 78 ? HIGH : MID, b, h), pod = !low && b.row === 1 && track.z[q.i] < CITY.deck + 2, hue1 = hue(), it = { k, x: b.x, y: b.y, z: base, a: b.a, w: b.w, d: b.d, h, seed: b.seed, hue: hue1, hue2: hue(), lit: 0.45 + 0.33 * rnd(), neon: [0.12, 0.35, 0.65, 0.95][Math.floor(rnd() * 4)], row: b.row, s: q.s, side: q.d > 0 ? 1 : -1 };
    if (pod) { list.push({ ...it, k: 'podium', h: 13.4, seed: (b.seed * 3.7) % 1 }); it.w *= 0.86; it.d *= 0.86; it.z = base + 12; it.h = h - 12; } list.push(it);
    if (b.row === 1 && !low && rnd() < 0.42 && !['saucer', 'needle', 'capsule', 'crystal'].includes(k)) { const w = Math.min(15, b.w * 0.5), hh = w * 1.5, z = Math.max(base + 20, track.z[q.i] + 6) + hh / 2 + rnd() * 8; if (z + hh / 2 < base + h * 0.8) ads.push({ x: b.x + Math.cos(b.a) * (it.d / 2 + 0.9), y: b.y + Math.sin(b.a) * (it.d / 2 + 0.9), z, w, h: hh, a: b.a, k: rnd(), t: Math.floor(rnd() * 6), bend: k === 'pine' || k === 'tubes' || k === 'drum' ? 1.1 : 0.55 }); }
  }
  for (const [x, y, k] of LOOK.halos) list.push({ k: 'halo', x, y, z: base, a: 0, w: 66 * k, d: 66 * k, h: 208 * k, seed: rnd(), hue: 0.1 + rnd() * 0.45, hue2: 0.7 + rnd() * 0.2, lit: 0.55 });
  // 2) 길 바로 오른쪽 긴 유리 건물, 그 위의 건물 셋, 밑의 상가
  const hl = H.y0 - H.y1, hy = (H.y0 + H.y1) / 2, cx = H.x - H.d / 2, one = (o) => list.push({ a: 0, seed: rnd(), hue: hue(), hue2: hue(), lit: 0.55, ...o });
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
  // 바닥에 번지는 불빛: 상가·낮은 건물은 제 네온 색과 가게 불빛, 가로등은 흰 보라
  const LC = [[0.07, 0.3, 1], [0.05, 0.62, 1], [0.42, 0.1, 1], [1, 0.07, 0.62], [1, 0.42, 0.1]], lc = (k) => LC[k < 0.4 ? 0 : k < 0.6 ? 1 : k < 0.82 ? 2 : k < 0.95 ? 3 : 4], lights = [];
  for (const b of list) { if (b.geo || b.z > base + 1 || b.k === 'pier' || b.k === 'hero') continue; if (b.k === 'lamp') { lights.push({ x: b.x + Math.cos(b.a) * 3, y: b.y + Math.sin(b.a) * 3, r: 1, R: 15, col: [1.5, 1.35, 1.7] }); continue; } const c = lc(b.hue), w = lc((b.seed * 5.3) % 0.95), r = Math.min(b.w, b.d) * 0.46; lights.push({ x: b.x, y: b.y, r, R: r + 12, col: [0.5 + c[0] * 1.3 + w[0] * 0.7, 0.34 + c[1] * 1.3 + w[1] * 0.7, 0.55 + c[2] * 1.3 + w[2] * 0.7] }); }
  // 부딪히는 자리: 건물 둘레를 둥근 기둥으로 이어 붙임 (it: 부서질 유리벽의 건물). 기둥·가로등·터널 벽도
  const solids = [], solid = (x, y, z, r, h, it = null) => solids.push({ x, y, z, r, h, it });
  for (const b of list) {
    if (b.geo) continue; const q = track.closest(b.x, b.y, -1, null, {}); if (b.k !== 'hero' && Math.abs(q.d) > 95 + Math.max(b.w, b.d) / 2) continue;
    if (b.k === 'lamp') { if (b.z < CITY.street + 1) solid(b.x, b.y, b.z - 0.5, 0.16, 8, b); continue; } if (b.k === 'pier') { solid(b.x, b.y, b.z - 0.5, 1.5, b.h, b); continue; }
    if (b.z > base + 16 && b.k !== 'hero') continue; const slim = { crystal: 0.94, saucer: 0.42, needle: 0.34, halo: 0.45, lobes: 0.62, capsule: 0.72 }[b.k] || 0.93, e = b.k === 'hero' ? 9 : ['podium', 'corner', 'brace', 'stack', 'vault'].includes(b.k) ? 4.6 : 2.6, w = (b.w / 2) * slim, d = (b.d / 2) * slim, r = Math.min(3, w * 0.8, d * 0.8), c = Math.cos(b.a), sn = Math.sin(b.a), n = Math.max(6, Math.ceil(((w + d) * 3.4) / (r * 0.9)));
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, C1 = Math.cos(t), S1 = Math.sin(t), l = Math.sign(C1) * Math.abs(C1) ** (2 / e) * (w - r), f = Math.sign(S1) * Math.abs(S1) ** (2 / e) * (d - r); solid(b.x + f * c - l * sn, b.y + f * sn + l * c, b.z - 1, r, Math.min(b.h, 60) + 1, b); }
  }
  for (let i = 0; i < track.count; i += 2) if (track.z[i] < CITY.street - 0.7) for (const e of [1, -1]) { const d = e * (CITY.tunnel.wall + 3); solid(track.x[i] - track.ty[i] * d, track.y[i] + track.tx[i] * d, track.z[i] - 0.5, 3, 12); }
  return { list, ads, L, lights, solids };
}
// 터널 갈비뼈(빛 고리)와 문: 건물 그물에 같이 넣음 (js/env/cityview.js)
export function tunnelRibs(track, q) {
  const G = new Geo(q), at = sampler(track), [t0, t1] = track.tunnel, W = CITY.tunnel.wall, m = G.pick(20, 14, 8), arc = (s, k, dy = 0, out = 0) => { const p = at(s), hh = CITY.roof - p.z + dy; return Array.from({ length: m + 1 }, (_, j) => { const a = (j / m) * Math.PI, c = Math.cos(a), sn = Math.sin(a), d = Math.sign(c) * Math.abs(c) ** (2 / 3.4) * W * k, z = Math.abs(sn) ** (2 / 2.5) * (hh * k + 0.35) - 0.35 + out; return [p.x - p.ty * d, p.z + z, -(p.y + p.tx * d)]; }); };
  for (let s = Math.ceil(t0 / 8) * 8; s < t1; s += 8) { for (const e of G.q ? [-0.42, 0.42] : [0]) G.tube(arc(s + e, 0.985), 0.17, G.pick(6, 4, 3), { part: PART.shell, glow: 0.5 }); G.tube(arc(s, 0.978), 0.085, G.pick(5, 4, 3), { part: Math.floor(s / 8) % 5 > 2 ? PART.led2 : PART.led, glow: 1.1 }); }
  for (const [s, e] of [[t0, -1], [t1, 1]]) for (let i = 0; i < 4; i++) { G.tube(arc(s + e * (0.2 + i * 0.75), 1.02 + i * 0.055, 0.1, i * 0.12), 0.34 - i * 0.03, G.pick(8, 5, 4), { part: PART.shell, glow: 0.6 }); G.tube(arc(s + e * (0.6 + i * 0.75), 1.0 + i * 0.055, 0.1, i * 0.12), 0.07, 5, { part: i % 2 ? PART.led : PART.led2, glow: 1.2 }); }
  return G;
}
