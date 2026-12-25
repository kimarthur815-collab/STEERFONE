// 도시 맵에 무엇을 어디에: 건물(모양 고르기)·구름다리·가로등·기둥·전광판·바닥 불빛·부딪히는 자리 (자리의 바탕은 js/city.js cityLayout). 순수 JS
import { CITY, cityLayout, alleyAt } from '../city.js';
import { SHAPES, shapeGeo, tubeBridge } from './cityshape.js';
import { wallPosts } from './citysolid.js';
import { Geo, PART, HUE, LEDC, sampler } from './citygeo.js';
import { ZONES, zoneAt } from './cityzone.js';
import { run } from '../steps.js';
import { Obstacles } from '../obstacles.js';

// 전부 임시값
export const LOOK = {
  hero: { x: -110.65, y0: 132, y1: -38, d: 38, h: 74, z: 20.5 }, // 길 바로 오른쪽 긴 유리 건물: 앞면 x · 남북 끝 · 깊이 · 키 · 바닥 높이 (큰길 위에 떠 있음)
  over: { s: [1372, 1660], d: 19.75, up: 8.2, half: 4.6 }, // 왼쪽 머리 위 고가: 구간 · 길에서 옆으로 · 위로 · 반폭 m
  bridges: [[1105, 12.5, 2.9], [1360, 13.5, 3.4], [1572, 12, 3.1]], // 길을 건너는 유리 관 구름다리: s · 길에서 위로 m · 관 반지름
  ghost: { behind: 3, fwd: 9.5, up: 1.75, k: 2.1 }, // 유리에 비친 탈것: 진짜 거울 자리(왼쪽 앞에선 난간에 가려 안 보임)보다 앞·위로 당겨 보이게
  plaza: [-108, 260, 50, 46], // 홀로그램 용이 떠 있는 광장 (건물을 비움): x · y · 반폭 · 반깊이
  globe: [404, -8, 64, 25], // 큰길 끝에 떠서 도는 지구본: x · y · 가운데 높이 · 반지름
  wheel: [-478, -180, 1], // 내리막 끝에 보이는 관람차: x · y · 크기. 터널 위 건물은 낮게 (안 가리게)
  halos: [[-72, -330, 1.05], [-232, 262, 0.95], [30, 420, 1.15]], // 고리 탑: x · y · 크기
  // 앞쪽에 크게 보이는 전광판: s · 옆 · 위 · 너비 · 높이 · 그림 · 길 쪽으로 돌린 각 · 휜 각
  boards: [[1428, 29.25, 17, 14, 21, 1, 0.5, 0.9], [1512, 29.25, 15, 13, 19, 0, 0.45, -0.7], [1196, 23.25, 14, 11, 17, 2, 0.4, 1.0], [1352, -19.25, 13, 10, 16, 1, 0.4, 0.8], [1640, 27.25, 13, 12, 18, 3, 0.4, 0.9]],
};
const TALL = ['twist', 'pine', 'sail', 'lobes', 'gate', 'crystal', 'needle', 'tubes', 'moons', 'brace', 'saucer'], HIGH = ['twist', 'dancer', 'pine', 'sail', 'saucer', 'moons', 'flag', 'stack', 'crystal', 'tubes', 'brace', 'gate'], MID = ['dancer', 'flag', 'stack', 'drum', 'tubes', 'twist', 'capsule', 'brace'], LOW = ['corner', 'terrace', 'vault', 'capsule', 'drum'];

// 부서지는 거리 물건: 반지름 m · 치었을 때 남는 속도 · 무거움 (사용자 결정 "물건에 따라 다름" — 숫자는 내가 정한 임시값)
export const PROPS = { cone: { r: 0.26, keep: 0.996 }, trash: { r: 0.55, keep: 0.992 }, crate: { r: 0.55, keep: 0.982 }, barrel: { r: 0.36, keep: 0.975 }, kiosk: { r: 0.32, keep: 0.95 }, stall: { r: 1.15, keep: 0.86, hard: 3 }, willow: { r: 0.4, keep: 0.88, hard: 3 }, bloom: { r: 0.4, keep: 0.88, hard: 3 }, npalm: { r: 0.4, keep: 0.86, hard: 4 }, vending: { r: 0.62, keep: 0.8, hard: 5 } };
// 건물 앞면이 가운데에서 옆으로 lx m 간 자리에서 얼마나 앞에 있나 (모양의 유리 점에서 잼, 키 40m까지)
const FR = new Map();
export function frontOf(b, lx) {
  const S = SHAPES[b.k]; if (!FR.has(b.k)) { const G = shapeGeo(b.k, 1), n = 24, A = new Float32Array(n + 1).fill(-1); for (let i = 0; i < G.P.length / 3; i++) { const pr = G.A[i * 4 + 3], y = G.P[i * 3 + 1], z = G.P[i * 3 + 2]; if ((pr !== 0 && pr !== 8) || y > 40 || z < 0) continue; const k = Math.round((G.P[i * 3] / S.W + 0.5) * n); if (k >= 0 && k <= n) A[k] = Math.max(A[k], z); } for (let k = 1; k <= n; k++) if (A[k] < 0) A[k] = A[k - 1]; for (let k = n - 1; k >= 0; k--) if (A[k] < 0) A[k] = A[k + 1]; FR.set(b.k, A); }
  const A = FR.get(b.k), q = Math.min(24, Math.max(0, (lx / b.w + 0.5) * 24)), i = Math.min(23, Math.floor(q)); return ((A[i] + (A[i + 1] - A[i]) * (q - i)) * b.d) / S.D;
}
export const cityScene = (track, fine) => run(citySteps(track, fine));
export function* citySteps(track, fine = 2) { // fine: 화면에 그리는 가장 자세한 그물 (부딪히는 벽도 같은 그물로)
  const H = LOOK.hero, O = LOOK.over, base = CITY.street - 0.3, list = [], ads = [], L = cityLayout(track), at = sampler(track); let seed = 41; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const side = (s, d) => { const p = at(s); return { x: p.x - p.ty * d, y: p.y + p.tx * d, z: p.z, a: p.a }; }, ZN = (s) => ZONES[zoneAt(s)], any = Object.values(HUE);
  // 구역 색에서 네온 짝 하나 (열에 하나는 아무 색이나 섞어 지루하지 않게)
  const duo = (s) => { const Z = ZN(s).led, d = Z[Math.floor(rnd() * Z.length)]; return rnd() < 0.1 ? [any[Math.floor(rnd() * 10)], d[0]] : d; };
  const last = []; // 이웃끼리 같은 모양이 안 겹치게
  const pick = (names, b, h, love) => { let best = null, bc = 1e9; for (const k of names) { const S = SHAPES[k], near = last.reduce((c, q) => c + (q.k === k && Math.hypot(q.x - b.x, q.y - b.y) < 130 ? 1.1 : 0), 0), c = Math.abs(Math.log((b.w / b.d) / (S.W / S.D))) * 0.9 + Math.abs(Math.log((h / Math.sqrt(b.w * b.d)) / (S.H / Math.sqrt(S.W * S.D)))) * 0.75 + near + rnd() * 0.55 + (k === 'capsule' ? 0.45 : 0) - (love.includes(k) ? 0.42 : 0); if (c < bc) { bc = c; best = k; } } last.push({ k: best, x: b.x, y: b.y }); return best; };
  // 1) 건물 (자리는 js/city.js): 높은 탑은 받침 상가 위에
  yield; for (const b of L.blds) {
    yield; const q = track.closest(b.x, b.y, -1, null, {}), r = Math.hypot(b.w, b.d) / 2;
    if (b.x < H.x + 4 + r && b.x > H.x - H.d - r - 4 && b.y < H.y0 + r + 3 && b.y > H.y1 - r - 3) continue; // 긴 유리 건물 자리
    if (q.s > O.s[0] - 20 && q.s < O.s[1] + 20 && q.d > 0 && q.d < O.d + O.half + 2 + r) continue; // 머리 위 고가 자리
    if (Math.abs(b.x - LOOK.plaza[0]) < LOOK.plaza[2] + r && Math.abs(b.y - LOOK.plaza[1]) < LOOK.plaza[3] + r) continue;
    if (LOOK.halos.some(([x, y, k]) => Math.hypot(b.x - x, b.y - y) < 18 * k + r) || Math.hypot(b.x - LOOK.globe[0], b.y - LOOK.globe[1]) < LOOK.globe[3] + 4 + r || Math.hypot(b.x - LOOK.wheel[0], b.y - LOOK.wheel[1]) < 40 + r) continue;
    if (q.s > 1880 && q.s < 2130 && Math.abs(q.d) < 70 || Math.hypot(b.x - LOOK.globe[0], b.y - LOOK.globe[1]) < 85 && b.x < LOOK.globe[0]) { b.h = Math.min(b.h, 12 + rnd() * 7); b.kind = 0; }
    const low = b.kind === 0, h = low ? b.h : Math.max(b.h, 46), Z = ZN(q.s), k = pick(low ? LOW : b.row === 2 && b.kind === 2 ? TALL : h > 78 ? HIGH : MID, b, h, Z.love), pod = !low && b.row === 1 && track.z[q.i] < CITY.deck + 2, [hue1, hue2] = duo(q.s), it = { k, x: b.x, y: b.y, z: base, a: b.a, w: b.w, d: b.d, h, seed: b.seed, hue: hue1, hue2, media: !low && h > 40 && !['saucer', 'needle', 'capsule'].includes(k) && rnd() < Z.media * (b.row === 1 ? 1 : 0.35) ? 1 + Math.floor(rnd() * 6) : 0, lit: 0.45 + 0.33 * rnd(), neon: [0.12, 0.35, 0.65, 0.95][Math.floor(rnd() * 4)], row: b.row, s: q.s, side: q.d > 0 ? 1 : -1 };
    if (pod) { list.push({ ...it, k: 'podium', h: 13.4, seed: (b.seed * 3.7) % 1 }); it.w *= 0.86; if (it.media) it.neon = 0.95; it.d *= 0.86; it.z = base + 12; it.h = h - 12; } if (it.k === 'vault') for (const q of ['hue', 'hue2']) if (it[q] > 0.5 && it[q] < 0.72) it[q] = it[q] < 0.6 ? HUE.pink : HUE.teal; list.push(it); // (vault의 노란 아치 셋은 어느 가게 상표처럼 보여서 다른 색으로)
    if (b.row === 1 && !low && !it.media && rnd() < 0.5 && !['saucer', 'needle', 'capsule', 'crystal'].includes(k)) { const w = Math.min(Z.id === 'main' ? 19 : 15, b.w * (Z.id === 'main' ? 0.66 : 0.5)), hh = w * 1.5, z = Math.max(base + 20, track.z[q.i] + 6) + hh / 2 + rnd() * 8; if (z + hh / 2 < base + h * 0.8) ads.push({ x: b.x + Math.cos(b.a) * (it.d / 2 + 0.9), y: b.y + Math.sin(b.a) * (it.d / 2 + 0.9), z, w, h: hh, a: b.a, k: rnd(), t: Z.ads[Math.floor(rnd() * Z.ads.length)], bend: k === 'pine' || k === 'tubes' || k === 'drum' ? 1.1 : 0.55 }); }
  }
  for (const [x, y, k] of LOOK.halos) list.push({ k: 'halo', x, y, z: base, a: 0, w: 66 * k, d: 66 * k, h: 208 * k, seed: rnd(), hue: HUE.cyan, hue2: HUE.pink, lit: 0.55 });
  // 2) 길 바로 오른쪽 긴 유리 건물, 그 위의 건물 셋, 밑의 상가
  const hl = H.y0 - H.y1, hy = (H.y0 + H.y1) / 2, cx = H.x - H.d / 2, one = (o) => { const [h1, h2] = duo(track.closest(o.x, o.y, -1, o.z, {}).s), b = { a: 0, seed: rnd(), hue: h1, hue2: h2, lit: 0.55, ...o }; list.push(b); return b; };
  one({ k: 'hero', x: cx, y: hy, z: H.z, w: hl, d: H.d, h: H.h, seed: 0.137, hue: HUE.cyan, hue2: HUE.violet, lit: 0.94, hero: 1 });
  one({ k: 'stack', x: cx - 3, y: hy + 52, z: H.z + H.h - 9, w: 38, d: 32, h: 84, hue: HUE.blue }); one({ k: 'flag', x: cx - 2, y: hy - 2, z: H.z + H.h - 9, w: 50, d: 24, h: 66, hue: HUE.cyan, hue2: HUE.pink }); one({ k: 'twist', x: cx - 2, y: hy - 56, z: H.z + H.h - 9, w: 32, d: 32, h: 118, hue: HUE.violet, hue2: HUE.blue });
  for (const [y, w] of [[118, 32], [84, 34], [50, 34], [-27, 26]]) one({ k: 'podium', x: cx - 1, y, z: base, w, d: H.d - 3, h: H.z - base + 0.8 });
  yield; // 3) 구름다리 · 가로등 · 고가 기둥
  for (const [s, up] of LOOK.bridges) { const p = at(s), g = LOOK.bridges.findIndex((B) => B[0] === s); one({ geo: meshOf(track, ['bridge', g]), g: ['bridge', g], x: p.x, y: p.y, z: p.z + up - 4, w: 112, d: 112, h: 8, r: 10, rooms: 3, lit: 1, fh: 4.2, hue: ZN(s).led[0][0], hue2: ZN(s).led[0][1] }); }
  for (const l of L.lamps) { const p = side(l.s, l.side * (track.wallHalf + 0.62)); one({ k: 'lamp', x: p.x, y: p.y, z: track.z[track.closest(p.x, p.y, -1, l.z, {}).i], a: p.a - (l.side * Math.PI) / 2, w: 1, d: 5, h: 8, hue: ZN(l.s).lamp, hue2: ZN(l.s).lamp, ls: 0.6, seed: 0.01 }); }
  const [d0, d1] = track.decks[0]; for (let s = d0 + 6; s < d1; s += 36) { const p = side(s, 0), h = p.z - 2.0 - base; if (h < 2.5 || track.closest(p.x, p.y, -1, CITY.street, {}).z < p.z - 6 && Math.abs(track.closest(p.x, p.y, -1, CITY.street, {}).d) < track.wallHalf + 6) continue; one({ k: 'pier', x: p.x, y: p.y, z: base, a: p.a, w: 15, d: 3, h, ls: 0.7 }); }
  for (let s = O.s[0] + 20; s < O.s[1]; s += 46) { const p = side(s, O.d), h = p.z + O.up - 1.4 - base; if (Math.abs(p.y) > 12) one({ k: 'pier', x: p.x, y: p.y, z: base, a: p.a, w: 9, d: 2.6, h, ls: 0.7 }); }
  for (const [s, d, up, w, h, t, turn, bend] of LOOK.boards) { const p = side(s, d), e = Math.sign(d), a = p.a - (e * Math.PI) / 2 - e * turn; ads.push({ x: p.x, y: p.y, z: p.z + up, w, h, a, k: rnd(), t, bend }); one({ k: 'pier', x: p.x - Math.cos(a) * 2.2, y: p.y - Math.sin(a) * 2.2, z: base, a, w: w * 0.8, d: 2.4, h: p.z + up + h * 0.2 - base, ls: 0.7 }); }
  yield; // 4) 터널 빛 고리와 문
  // (여섯 토막: 주황 → 분홍 → 보라 → 파랑 → 하늘 → 초록)
  { const [t0, t1] = track.tunnel, H6 = ['orange', 'pink', 'violet', 'blue', 'cyan', 'green']; for (let k = 0; k < 6; k++) { const a = t0 + ((t1 - t0) * k) / 6, b = t0 + ((t1 - t0) * (k + 1)) / 6, p = at((a + b) / 2); one({ geo: meshOf(track, ['ribs', k]), g: ['ribs', k], x: p.x, y: p.y, z: 0, w: 50, d: 50, h: 10, r: 26, hue: HUE[H6[k]], hue2: k < 5 ? HUE[H6[k + 1]] : HUE.white, neon: 1, seed: 0.01 }); } }
  yield; // 5) 길을 건너는 빛 문, 시장의 등불 줄, 골목의 등불 줄
  const over = (k, s, o = {}) => { const p = at(s), S = SHAPES[k], [h1, h2] = ZN(s).led[Math.round(s / 9) % ZN(s).led.length]; return one({ k, x: p.x, y: p.y, z: p.z - 0.05, a: p.a + Math.PI, w: S.W, d: S.D, h: S.H, hue: h1, hue2: h2, neon: 0.9, ls: 0.8, still: 1, ...o }); };
  for (const s of [28, 172, 236, 300, 364, 428]) over('arch', s); for (const s of [546, 934]) over('mgate', s, { hue: HUE.red, hue2: HUE.gold, seed: 0.01 }); for (let s = 975, k = 0; s < 1262; s += 34, k++) over('hoop', s, { hue: k % 2 ? HUE.violet : HUE.pink, hue2: k % 2 ? HUE.pink : HUE.white, seed: 0.03 }); // (고리: 오르막 고가를 감쌈)
  for (let s = 556, k = 0; s < 900; s += 15, k++) { const p = at(s), e = k % 2 ? 0.5 : -0.5; one({ k: 'string', x: p.x, y: p.y, z: p.z + 6.6 + (k % 3) * 0.5, a: p.a + e * 0.22, w: 25.5, d: 1, h: 2.4, hue: HUE.gold, hue2: [0.2, 0.6, 0.9][k % 3], ls: 0.5, still: 1 }); }
  const AP = CITY.alley.path, props = []; let run = 0; const prop = (k, x, y, a, z = base + 0.02, o = {}) => { const S = SHAPES[k], g = 0.94 + rnd() * 0.12; props.push(one({ k, x, y, z, a, w: S.W * g, d: S.D * g, h: S.H * g, ls: 0.32, prop: 1, neon: 0.9, ...o })); };
  for (let i = 0; i < AP.length - 1; i++) { const [ax, ay] = AP[i], ex = AP[i + 1][0] - ax, ey = AP[i + 1][1] - ay, l = Math.hypot(ex, ey), a = Math.atan2(ey, ex); for (let t = 6 - (run % 11); t < l; t += 11) if (t > 0) { const x = ax + (ex * t) / l, y = ay + (ey * t) / l; if (run + t > 8 && run + t < 194) one({ k: 'cable', x, y, z: base + 4.6 + (Math.round(t) % 3) * 0.5, a: a + (rnd() - 0.5) * 0.3, w: 10, d: 1, h: 2, hue: HUE.gold, hue2: [0.2, 0.6, 0.9][Math.round(t / 11) % 3], ls: 0.4, still: 1 }); }
    for (let t = 3; t < l; t += 3.2 + rnd() * 3.4) { if (run + t < 9 || run + t > 192) continue; const e = rnd() < 0.5 ? 1 : -1, r0 = rnd(), k = r0 < 0.26 ? 'crate' : r0 < 0.44 ? 'trash' : r0 < 0.6 ? 'barrel' : r0 < 0.76 ? 'vending' : r0 < 0.86 ? 'stall' : r0 < 0.95 ? 'kiosk' : 'cone', o = e * (CITY.alley.half - (k === 'stall' ? 1.05 : k === 'vending' ? 0.6 : 0.55 + rnd() * 0.5)); prop(k, ax + (ex * t) / l - (ey / l) * o, ay + (ey * t) / l + (ex / l) * o, a - (e * Math.PI) / 2 + (rnd() - 0.5) * (k === 'vending' || k === 'stall' ? 0.1 : 1.2)); if (k === 'crate' && rnd() < 0.55) prop('crate', ax + (ex * (t + 1.05)) / l - (ey / l) * o, ay + (ey * (t + 1.05)) / l + (ex / l) * o, a + rnd()); }
    run += l; }
  yield; // 갓길의 가벼운 물건 (난간 안쪽: 밟고 지나가면 부서짐) · 보도의 자판기와 노점
  const [ts0, ts1] = track.tunnel; for (let s = 50; s < track.length - 80; s += 21 + rnd() * 26) { const mk = s > 520 && s < 930; if ((s > d0 - 10 && s < d1 + 10 && rnd() < 0.55) || (s > ts0 - 30 && s < ts1 + 30)) continue; const e = rnd() < 0.5 ? 1 : -1, p = side(s, e * (7.35 + rnd() * 0.35)), r0 = rnd(), k = mk ? (r0 < 0.4 ? 'cone' : r0 < 0.7 ? 'crate' : 'barrel') : r0 < 0.75 ? 'cone' : 'barrel'; prop(k, p.x, p.y, p.a + rnd() * 3, p.z + 0.005); if (k === 'cone') for (let q = 1; q < 3; q++) { const p2 = side(s + q * 2.6, e * (7.4 + rnd() * 0.2)); prop('cone', p2.x, p2.y, rnd() * 3, p2.z + 0.005); } }
  for (let s = 20; s < 930; s += 13 + rnd() * 17) { const mk = s > 520, e = rnd() < 0.5 ? 1 : -1, d = e * (mk ? 10.75 : 11.85 + rnd()), p = side(s, d), q = alleyAt(p.x, p.y); if (q.d < CITY.alley.half + 2.5 || track.closest(p.x, p.y, -1, p.z, {}).d * e < 9.85) continue; const r0 = rnd(), k = r0 < 0.42 ? 'vending' : r0 < 0.72 ? 'stall' : 'kiosk'; prop(k, p.x, p.y, p.a - (e * Math.PI) / 2 + (rnd() - 0.5) * 0.15); }
  yield; // 구역마다 다른 길가: 내리막 끝은 네온 야자수, 터널 뒤는 네온 나무 거리. 굽이 바깥에는 화살표
  const curb = (k, s, e, d, o = {}) => { const p = side(s, e * d), S = SHAPES[k], g = 0.86 + rnd() * 0.3, z = track.z[track.closest(p.x, p.y, -1, null, {}).i]; if (z > CITY.street + 6 && d < 11.25) return; props.push(one({ k, x: p.x, y: p.y, z: base, a: rnd() * 6.28, w: S.W * g, d: S.D * g, h: S.H * g, ls: 0.75, prop: 1, neon: 0.95, ...o })); };
  for (let s = 1796, k = 0; s < 1906; s += 15, k++) for (const e of [1, -1]) curb('npalm', s + (e > 0 ? 0 : 7), e, 10.95, { hue: k % 2 ? HUE.pink : HUE.orange, hue2: k % 2 ? HUE.gold : HUE.pink });
  for (let s = 2204, k = 0; s < 2486; s += 13, k++) for (const e of [1, -1]) { const w = (k + (e > 0 ? 0 : 1)) % 3; curb(w ? 'willow' : 'bloom', s + (e > 0 ? 0 : 6), e, 10.75, { hue: w ? [HUE.green, HUE.teal][w - 1] : k % 2 ? HUE.pink : HUE.white, hue2: w ? [HUE.gold, HUE.green][w - 1] : k % 2 ? HUE.white : HUE.pink }); }
  const curveOf = (s) => { const a = at(s - 9).a, b = at(s + 9).a; return Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 18; };
  for (let s = 24; s < track.length - 20; s += 17) { const k = curveOf(s), e = k > 0 ? -1 : 1; if (Math.abs(k) < 0.0105 || (s > track.tunnel[0] - 60 && s < track.tunnel[1] + 40)) continue; const p = side(s, e * (track.wallHalf + 0.95)); if (alleyAt(p.x, p.y).d < CITY.alley.half + 2) continue; const [h1, h2] = ZN(s).led[0]; one({ k: k > 0 ? 'a_arrowL' : 'a_arrow', x: p.x, y: p.y, z: p.z + 1.35, a: p.a + Math.PI + (e * -0.5), w: 3.1, d: 0.37, h: 2.1, hue: h1, hue2: h2, neon: 0.95, seed: 0.55 / 13.7, ls: 0.5, still: 1 }); }
  yield; // 그림 네온: 길가 첫 줄 건물 앞면에 (고가 옆은 고가 높이에)
  let artN = 0; for (const b of [...list]) { if (b.geo || b.still || b.prop || b.row === 2 || b.row === undefined || b.media || !['corner', 'terrace', 'vault', 'drum', 'stack', 'flag', 'brace', 'gate', 'podium', 'dancer'].includes(b.k)) continue; const Z = ZN(b.s), rz = track.z[Math.round(b.s / track.seg) % track.count]; if (!Z.art.length || rnd() > (Z.id === 'market' ? 0.6 : 0.62) || (b.k === 'podium' && rnd() < 0.5)) continue;
    const big = rz > CITY.deck + 3, w = Math.min(b.w * 0.62, big ? 9 + rnd() * 6 : 4.4 + rnd() * 2.6), z0 = big ? rz + 1 + rnd() * 8 : b.k === 'podium' ? base + 5.6 : base + 5.6 + rnd() * Math.max(0, Math.min(b.h, 24) - 7 - w), k = Z.art[artN++ % Z.art.length]; if (z0 + w > b.z + b.h * 0.96 || (b.k === 'podium' && w > 7.4)) continue; const [h1, h2] = duo(b.s), lx = (rnd() - 0.5) * (b.w - w) * 0.5, f = frontOf(b, lx) + 0.55, c = Math.cos(b.a), sn = Math.sin(b.a); b.pic = [lx, z0, w]; one({ k, x: b.x + f * c - lx * sn, y: b.y + f * sn + lx * c, z: z0, a: b.a, w, d: w * 0.12, h: w, hue: h1 > 0.9 ? HUE.cyan : h1, hue2: h2 > 0.9 ? HUE.gold : h2, neon: w > 7 ? 0.42 : 0.62, ls: 0.5, still: 1 }); }
  // 큰길 끝의 지구본, 내리막 끝의 관람차 (도는 것: spin 초속 라디안, 축)
  { const [x, y, z, r] = LOOK.globe; one({ k: 'globe', x, y, z, a: Math.PI, w: r * 2, d: r * 2, h: r * 2, hue: HUE.cyan, hue2: HUE.gold, neon: 0.95, seed: 0.01, ls: 2, still: 1, spin: 0.22, axis: 'y' }); one({ k: 'podium', x, y, z: base, a: Math.PI, w: 40, d: 34, h: 13.4, hue: HUE.cyan, hue2: HUE.gold }); one({ k: 'drum', x, y, z: base + 12, a: Math.PI, w: 26, d: 24, h: 18, hue: HUE.gold, hue2: HUE.cyan }); }
  { const [x, y, k] = LOOK.wheel, o = { x, y, a: 0.06, hue: HUE.orange, hue2: HUE.pink, neon: 0.95, seed: 0.72 / 13.7, ls: 1.6, still: 1 }; one({ ...o, k: 'wheel', z: base + 47 * k, w: 74 * k, d: 6 * k, h: 74 * k, spin: 0.10, axis: 'z' }); one({ ...o, k: 'legs', z: base, w: 44 * k, d: 16 * k, h: 48 * k }); }
  yield; // 6) 네온 간판: 낮은 건물과 받침 상가 앞면. 세로 간판은 튀어나와 달리는 쪽을 봄
  const signs = [], sign = (b, lx, z, w, h, blade, tile, col = Math.floor(duo(b.s ?? track.closest(b.x, b.y, -1, base, {}).s)[rnd() < 0.6 ? 0 : 1] * 10)) => { if (b.pic && Math.abs(lx - b.pic[0]) < (b.pic[2] + (blade ? 0.6 : w)) / 2 + 0.3 && Math.abs(z - b.pic[1] - b.pic[2] / 2) < (b.pic[2] + h) / 2) return; const c = Math.cos(b.a), sn = Math.sin(b.a), f = frontOf(b, lx) + (blade ? w / 2 + 0.25 : 0.22); signs.push({ x: b.x + f * c - lx * sn, y: b.y + f * sn + lx * c, z, w, h, a: blade ? b.a + Math.PI / 2 : b.a, blade, tile, col, seed: rnd(), host: list.indexOf(b) }); }; // (host: 달린 건물 번호)
  for (const b of list) { if (b.geo || b.row === 2 || b.z > base + 1) continue; const low = LOW.includes(b.k), pd = b.k === 'podium'; if (!low && !pd) continue; const n = low ? 2 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 2.4), top = Math.min(b.h - 1, low ? 13 : 11.5);
    for (let i = 0; i < n; i++) { const lx = ((i + 0.5) / n - 0.5) * b.w * 0.62 + (rnd() - 0.5) * 1.5; if (rnd() < 0.62) { const h = 2.6 + rnd() * 2.6, w = h * 0.25, z = base + 5.4 + h / 2 + rnd() * Math.max(0, top - 5.6 - h); sign(b, lx, z, w, h, true, Math.floor(rnd() * 16)); } else { const w = Math.min(b.w * 0.45, 2.8 + rnd() * 2.4), h = w * 0.5; sign(b, lx * 0.7, base + 5.7 + h / 2 + rnd() * Math.max(0, top - 6 - h), w, h, false, 16 + Math.floor(rnd() * 16)); } } }
  yield; // 7) 드론: 코스를 따라 떠다님 · 홀로그램: 용 하나(고가 굽이 앞)와 잉어 넷
  const drones = Array.from({ length: 16 }, (_, i) => ({ s: (i / 16) * track.length, d: (i % 2 ? 1 : -1) * (3 + rnd() * 7), up: 9.5 + rnd() * 5, v: (i % 3 ? 1 : -1) * (5 + rnd() * 6), k: rnd() })), holos = [{ m: 'dragon', x: LOOK.plaza[0] - 4, y: LOOK.plaza[1] + 2, z: 19, size: 25, a: -0.9, k: 0 }, { m: 'koi', x: 210, y: 0, z: 40, size: 24, R: 34, w: 0.16, k: 0.1 }, { m: 'koi', x: 210, y: 0, z: 52, size: 18, R: 26, w: -0.2, k: 0.6 }, { m: 'koi', x: 392, y: 190, z: 42, size: 20, R: 30, w: 0.18, k: 0.35 }, { m: 'koi', x: -300, y: -40, z: 44, size: 26, R: 40, w: -0.14, k: 0.85 }];
  // 바닥에 번지는 불빛: 상가·낮은 건물은 제 네온 색과 가게 불빛, 가로등은 흰 보라
  const lc = (k) => (k > 1.5 ? [1, 0.74, 0.42] : k > 0.999 ? [1, 0.9, 1] : LEDC[Math.floor(k * 10)]), lights = [];
  for (const b of list) { if (b.geo || b.still || b.prop || b.z > base + 1 || b.k === 'pier' || b.k === 'hero') continue; if (b.k === 'lamp') { lights.push({ x: b.x + Math.cos(b.a) * 3, y: b.y + Math.sin(b.a) * 3, r: 1, R: 15, col: lc(b.hue).map((x) => 0.3 + x * 1.35) }); continue; } const c = lc(b.hue), w = lc(b.hue2), r = Math.min(b.w, b.d) * 0.46; lights.push({ x: b.x, y: b.y, r, R: r + 12, col: [0.5 + c[0] * 1.3 + w[0] * 0.7, 0.34 + c[1] * 1.3 + w[1] * 0.7, 0.55 + c[2] * 1.3 + w[2] * 0.7] }); }
  // 부딪히는 자리: 보이는 벽을 따라 둥근 기둥 (js/env/citysolid.js, it: 부서질 유리벽의 건물). 기둥·가로등·터널 벽도
  const solids = [], solid = (x, y, z, r, h, it = null) => solids.push({ x, y, z, r, h, it });
  for (const b of list) {
    yield; if (b.geo || b.still || b.prop) continue;
    if (b.k === 'lamp') { if (b.z < CITY.street + 1) solid(b.x, b.y, b.z - 0.5, 0.16, 8, b); continue; } if (b.k === 'pier') { solid(b.x, b.y, b.z - 0.5, 1.5, b.h, b); continue; }
    const q = track.closest(b.x, b.y, -1, null, {}), gap = Math.abs(q.d) - Math.max(b.w, b.d) / 2, top = b.z + b.h, high = gap < 45 && track.z[q.i] > CITY.street + 6 && b.z < base + 14 && top > base + 15; // high: 고가 옆 — 떨어지며 부딪히는 높이의 벽도 따로
    if (b.z < base + 1.5) for (const [x, y, r] of wallPosts(b, base + 0.8, fine, gap > 95)) solid(x, y, base - 1, r, (high ? 6 : Math.min(top - base, 60)) + 1, b);
    if (high) for (const [x, y, r] of wallPosts(b, base + 14, fine)) solid(x, y, base + 6, r, Math.min(top - base, 40) - 6, b);
  }
  for (const b of list) if (b.k === 'mgate') for (const l of [-10.05, 10.05]) solid(b.x - Math.sin(b.a) * l, b.y + Math.cos(b.a) * l, b.z - 0.5, 0.7, 9, b);
  for (let i = 0; i < track.count; i++) if (track.z[i] < CITY.street - 0.7) for (const e of [1, -1]) { const d = e * (CITY.tunnel.wall + 1), z = track.z[i] - 0.5, top = track.s[i] > track.tunnel[0] && track.s[i] < track.tunnel[1] ? CITY.roof - 0.2 : CITY.street + 0.75; solid(track.x[i] - track.ty[i] * d, track.y[i] + track.tx[i] * d, z, 1, top - z); }
  // (v0.236) 나는 썰매 높이에서 튀어나온 것(가게 차양·간판 받침): 길가 건물을 3.2·4·4.8m에서 잘라, 땅의 벽보다 0.8m 넘게 나온 자리만 기둥으로 [x, y, 반지름, …] — 땅의 차는 그 밑으로 지나감
  yield; const air = [], G0 = new Obstacles(), G1 = new Obstacles(); for (const p of solids) if (p.z < base + 3) G0.add(p.x, p.y, p.r, p.z, p.h);
  for (const b of list) {
    if (b.geo || b.still || b.prop || b.k === 'lamp' || b.k === 'pier' || b.z > base + 1.5 || Math.abs(track.closest(b.x, b.y, -1, null, {}).d) - Math.hypot(b.w, b.d) / 2 - track.wallHalf > 14) continue; yield;
    for (const h of [3.2, 4, 4.8]) for (const [x, y, r] of wallPosts(b, base + h, 1)) if (!G0.near(x, y, 9).some((o) => Math.hypot(o.x - x, o.y - y) - o.r + r < 0.8) && !G1.near(x, y, 4).some((o) => Math.hypot(o.x - x, o.y - y) + r < o.r + 0.35)) { G1.add(x, y, r, 0, 1); air.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10, r); }
  }
  // 불꽃놀이(비가 그친 뒤)가 터지는 하늘 [x, y, 높이, 퍼진 반지름] · 하늘을 훑는 빛기둥 [x, y, 밑 높이, 색]
  const fires = [[LOOK.wheel[0] - 20, LOOK.wheel[1], 100, 90], [LOOK.globe[0] + 30, LOOK.globe[1], 124, 90]], beams = [[404, -60, 40, HUE.cyan], [404, 44, 40, HUE.gold], [120, 420, 20, HUE.pink], [-160, 330, 20, HUE.violet], [-250, 60, 60, HUE.cyan], [-560, -240, 20, HUE.orange], [-530, -110, 20, HUE.pink], [-420, 120, 30, HUE.green], [470, 200, 30, HUE.red]];
  return { list, ads, L, lights, solids, air, props, signs, drones, holos, fires, beams };
}
// 모양 이름이 없는 것의 그물 [가까이, 중간, 멀리] (top보다 자세한 것은 안 만듦): 구름다리 · 터널 빛 고리 한 토막
function meshOf(track, [k, i], top = 2) {
  const at = sampler(track), each = (f) => [2, 1, 0].map((q) => (q > top ? null : f(q)));
  if (k === 'ribs') { const [t0, t1] = track.tunnel, s = (n) => t0 + ((t1 - t0) * n) / 6; return each((q) => tunnelRibs(track, q, s(i), s(i + 1))); }
  const [s, up, R] = LOOK.bridges[i], p = at(s), c = Math.cos(p.a), sn = Math.sin(p.a), e = 56, A = (n) => [p.x - sn * e * n, p.z + up, -(p.y + c * e * n)]; return each((q) => { const G = new Geo(q); tubeBridge(G, A(1), A(-1), R * 1.15, R); return G; });
}
// 미리 셈해 둔 것 (v0.204: 맵을 고를 때마다 0.4초쯤 걸리던 셈 → tools/build.mjs가 묶을 때 해서 dist/city1.json·city2.json으로)
//   같은 것을 가리키는 자리는 번호로, 그물은 빼고 풀 때 다시 만듦. 부딪히는 자리는 1mm 단위로
export function packCity(D) {
  const at = new Map(D.list.map((b, i) => [b, i])), mm = (v) => Math.round(v * 1000) / 1000;
  return { ...D, L: 0, list: D.list.map((b) => (b.geo ? { ...b, geo: 0 } : b)), props: D.props.map((p) => at.get(p)), solids: D.solids.flatMap((s) => [mm(s.x), mm(s.y), mm(s.z), mm(s.r), mm(s.h), s.it ? at.get(s.it) : -1]) };
}
export function* unpackCity(J, track, top) {
  const { list, solids: S } = J, solids = []; J.props = J.props.map((i) => list[i]); yield;
  for (let i = 0; i < S.length; i += 6) solids.push({ x: S[i], y: S[i + 1], z: S[i + 2], r: S[i + 3], h: S[i + 4], it: S[i + 5] < 0 ? null : list[S[i + 5]] }); J.solids = solids;
  for (const b of list) if (b.g) { yield; b.geo = meshOf(track, b.g, top); } return J;
}
// 터널 갈비뼈(빛 고리)와 문: 건물 그물에 같이 넣음 (js/env/cityview.js)
export function tunnelRibs(track, q, a, b) {
  const G = new Geo(q), at = sampler(track), [t0, t1] = track.tunnel, W = CITY.tunnel.wall, m = G.pick(20, 14, 8), arc = (s, k, dy = 0, out = 0) => { const p = at(s), hh = CITY.roof - p.z + dy; return Array.from({ length: m + 1 }, (_, j) => { const a = (j / m) * Math.PI, c = Math.cos(a), sn = Math.sin(a), d = Math.sign(c) * Math.abs(c) ** (2 / 3.4) * W * k, z = Math.abs(sn) ** (2 / 2.5) * (hh * k + 0.35) - 0.35 + out; return [p.x - p.ty * d, p.z + z, -(p.y + p.tx * d)]; }); };
  for (let s = Math.ceil(a / 8) * 8; s < b; s += 8) { for (const e of G.q ? [-0.42, 0.42] : [0]) G.tube(arc(s + e, 0.985), 0.17, G.pick(6, 4, 3), { part: PART.shell, glow: 0.5 }); G.tube(arc(s, 0.978), 0.085, G.pick(5, 4, 3), { part: Math.floor(s / 8) % 5 > 2 ? PART.led2 : PART.led, glow: 1.1 }); }
  for (const [s, e] of [[t0, -1], [t1, 1]]) if (s >= a - 1 && s <= b + 1) for (let i = 0; i < 4; i++) { G.tube(arc(s + e * (0.2 + i * 0.75), 1.02 + i * 0.055, 0.1, i * 0.12), 0.34 - i * 0.03, G.pick(8, 5, 4), { part: PART.shell, glow: 0.6 }); G.tube(arc(s + e * (0.6 + i * 0.75), 1.0 + i * 0.055, 0.1, i * 0.12), 0.07, 5, { part: i % 2 ? PART.led : PART.led2, glow: 1.2 }); }
  return G;
}
