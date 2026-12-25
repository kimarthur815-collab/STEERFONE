// 네모 세상: 물건을 어디에 둘지 (순수 JS, 늘 같은 자리). planOf(track, ground) → { items, crowd, solids }
//   items: { m 모양 이름, x, y, z, a 앞이 보는 쪽(게임 각도, 동쪽 0 · 북쪽 90°), s 크기 배율, k 스테이지, t 밝기, w 때 } · mov: 움직이는 법
import { BLOCK, M as MIX, mixAt, stageAt, vnoise } from '../block.js';
import { MODELS } from './models.js';
import { run } from '../steps.js';

const PI = Math.PI;
export const planOf = (track, ground, o) => run(planSteps(track, ground, o));
// (만드는 동안 화면이 안 멈추게 조금씩: yield마다 쉼)
export function* planSteps(track, ground, { dens = 1 } = {}) {
  const N = track.count, L = track.length, W = track.wallHalf, items = [], solids = [], big = [], info = new Map(); let seed = 88; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const inf = (m) => { let o = info.get(m); if (!o) { const q = MODELS[m](), v = q.v; info.set(m, (o = { ...q, w: v.nx * q.u, d: v.nz * q.u, h: v.ny * q.u, r: Math.hypot(v.nx, v.nz) * q.u * 0.5 })); } return o; };
  const at = (s, d) => { s = ((s % L) + L) % L; const f = s / track.seg, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f), l = (A) => A[i] + (A[j] - A[i]) * u, tx = l(track.tx), ty = l(track.ty); return { x: l(track.x) - ty * d, y: l(track.y) + tx * d, z: l(track.z), a: Math.atan2(ty, tx), i }; };
  const Q = {}, off = (x, y) => Math.abs(track.closest(x, y, -1, null, Q).d);
  const put = (m, x, y, a = -PI / 2, o = {}) => { const I = inf(m), s = o.s || 1, z = o.z ?? ground(x, y), k = o.k ?? (mixAt(x, y), MIX.k), it = { m, x, y, z, a, s, k, t: o.t ?? 0.95 + rnd() * 0.1, w: rnd(), mov: o.mov || null }; items.push(it); if (I.solid && !o.soft) { const [r, h] = I.solid; if (I.big || r > 1.6) { // 넓은 것: 네모 둘레를 기둥으로
        const hw = (I.w * s) / 2, hd = (I.d * s) / 2, c = Math.cos(a), n = Math.sin(a), rr = Math.min(hw, hd, 3), od = I.org ? (I.v.nz / 2 - I.org[2]) * I.u * s : 0 /* 기준점이 가운데가 아닌 것 (관중석은 앞줄이 기준) */; for (let p = -hw + rr; p <= hw - rr + 0.01; p += Math.max(0.6, Math.min(rr * 1.2, Math.max(0.6, hw * 2 - rr * 2)))) for (const q of [-hd + rr, hd - rr]) solids.push({ x: x + c * (q + od) - n * p, y: y + n * (q + od) + c * p, r: rr, z: z - 1, h: h * s + 1 }); for (let q = -hd + rr; q <= hd - rr + 0.01; q += Math.max(0.6, Math.min(rr * 1.2, Math.max(0.6, hd * 2 - rr * 2)))) for (const p of [-hw + rr, hw - rr]) solids.push({ x: x + c * (q + od) - n * p, y: y + n * (q + od) + c * p, r: rr, z: z - 1, h: h * s + 1 }); } else solids.push({ x, y, r: r * s, z: z - 0.5, h: h * s + 0.5 }); } if (o.keep) big.push([x, y, o.keep]); return it; };
  const clear = (x, y, r) => { for (const [a, b, c] of big) if (Math.hypot(a - x, b - y) < c + r) return false; return true; };
  const side = (s, d, m, o = {}) => { const p = at(s, d); return put(m, p.x, p.y, p.a + (o.face === 'on' ? PI : o.face === 'go' ? 0 : d > 0 ? -PI / 2 : PI / 2) + (o.turn || 0), o); }; // 길가: 앞이 길을 봄 (face 'on' 다가오는 차를 봄)
  const span = (s, m, o = {}) => { const p = at(s, 0); return put(m, p.x, p.y, p.a + PI, { z: p.z, k: stageAt(s, L), soft: true, t: 1, ...o }); };
  const post2 = (s, r, h) => { for (const e of [1, -1]) { const p = at(s, e * r); solids.push({ x: p.x, y: p.y, r: 0.9, z: p.z - 2, h: h + 2 }); } };

  // ---------- 스테이지 문 ----------
  BLOCK.gates.forEach((s, k) => { span(s, `gate${k}`, { k }); post2(s, 10.4, 9); });
  // ---------- 급한 굽이 바깥: 화살표 판 ----------
  for (let s = 0; s < L; s += 9) { const a = at(s - 5, 0).a, b = at(s + 5, 0).a, c = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 10; if (Math.abs(c) < 1 / 62) continue; const e = c > 0 ? -1 : 1, p = at(s, e * (W + 1.5)); put(c > 0 ? 'arrowL' : 'arrowR', p.x, p.y, p.a + PI + e * 0.35, { z: p.z - 0.1, t: 1 }); }

  yield;
  // ---------- 0 초원 ----------
  for (const [s, e] of [[16, 1], [56, 1], [30, -1]]) { const p = at(s, e * (W + 3.2)), it = side(s, e * (W + 3.2), 'stand', { keep: 20 }); it.z = p.z - 0.4; it.seats = true; big.push([at(s, e * 18).x, at(s, e * 18).y, 22]); }
  for (const s of [-92, 46, 98]) span(s, 'bunting');
  for (let s = -100; s < 210; s += 21) for (const e of [1, -1]) { const p = at(s + 6, e * 14.5); if (s > -12 && s < 80 && (e > 0 || s < 56)) continue; put((s / 21 + 200) % 2 < 1 ? 'cherry' : 'round0', p.x, p.y, -PI / 2, { s: 0.95 + rnd() * 0.15 }); big.push([p.x, p.y, 3]); }
  { const f = (s, d, m, turn = 0, keep = 9, o = {}) => side(s, d, m, { turn, keep, ...o }); f(168, 44, 'barn', 0.5, 14); f(150, 58, 'silo', 0, 7); f(141, 55, 'silo', 0, 7); f(128, 36, 'house', -0.3, 10); f(232, -40, 'house', 0.4, 10); f(326, 32, 'mill', 0.35, 11); f(96, -78, 'mill', -0.3, 12); f(262, -62, 'barn', -0.5, 14); f(418, -34, 'house', 0.3, 10); }
  for (const [s, d] of [[190, 30], [186, 27.5], [181, 31], [246, -28], [250, -30.5], [110, 24], [306, 24], [430, 22], [434, 24.5]]) side(s, d, 'hay', { turn: rnd() * 0.8 - 0.4 });
  for (let r = 0; r < 7; r++) for (let q = 0; q < 17; q++) { const p = at(92 + q * 4.6, -(16.5 + r * 3)); put('sunflower', p.x, p.y, p.a + PI * 0.9, { soft: true }); if (q % 4 === 0) big.push([p.x, p.y, 8]); }
  for (const [s, d] of [[232, 24], [240, 29], [252, 22], [262, 31], [36, -62], [52, -70], [64, -58], [20, -74], [376, 26], [388, 31], [399, 24]]) side(s, d, 'cow', { turn: rnd() * 6.28, s: 1 });
  for (const [s, d] of [[288, -22], [292, -26], [297, -21.5], [303, -27], [300, -33], [310, -23], [316, -29], [352, 25], [357, 29], [364, 24]]) side(s, d, 'sheep', { turn: rnd() * 6.28 });
  for (const [x, y, z, m] of [[210, 120, 58, 'balloon0'], [70, 150, 78, 'balloon1'], [330, -60, 52, 'balloon2'], [430, 160, 88, 'balloon1'], [150, -120, 66, 'balloon0'], [-40, -90, 74, 'balloon2']]) put(m, x, y, rnd() * 6.28, { z, k: 0, mov: 'float' });

  yield;
  // ---------- 1 사막 ----------
  for (let s = 486; s < 575; s += 22) for (const e of [1, -1]) side(s, e * 12.5, 'obelisk', { face: 'on', keep: 3 });
  span(612, 'arch'); post2(612, 11.4, 9);
  for (const [x, y, s] of BLOCK.pyramids) if (off(x, y) > 40 * s + 14) put('pyramid', x, y, -PI / 2, { s, keep: 42 * s });
  side(694, -27, 'sphinx', { keep: 12, turn: -0.25 }); side(896, 24, 'sphinx', { keep: 12, turn: 0.2, s: 0.8 });
  for (let k = 0; k < 11; k++) { const a = (k / 11) * 2 * PI, R = 11.5 + rnd() * 2.5, x = 619 + Math.cos(a) * R * 1.32, y = 238 + Math.sin(a) * R * 0.92; if (off(x, y) > 11.5) put(`palm${k % 3}`, x, y, rnd() * 6.28, { s: 0.85 + rnd() * 0.2, k: 1 }); } big.push([622, 238, 21]); // 오아시스
  for (const [x, y, m, a] of [[596, 247, 'tent0', 0.4], [592, 234, 'tent1', 0.1], [601, 224, 'tent2', -0.5]]) put(m, x, y, a, { k: 1 });
  for (const [x, y, a] of [[606, 240, 2], [609, 233, 2.5], [640, 226, 0.6], [645, 250, -1.8], [583, 240, 0.2]]) put('camel', x, y, a, { k: 1 });
  for (let s = 890; s < 992; s += 17) for (const e of [1, -1]) if (!(e > 0 && s < 912)) side(s, e * 12.3, rnd() < 0.55 ? 'column' : 'ruin', { face: 'on', keep: 2.5 });

  for (const [x, y, a] of [[614, 239, 0.4], [620, 235, 2.2], [326, 6, 0.6], [330, 1, 0.9], [335, 7, 1.2], [348, -3, 3], [352, 2, 2.4]]) put('duck', x, y, a, { z: y > 200 ? 9.9 : 10.4, mov: 'bob', s: 1.15 });
  for (let k = 0; k < 22; k++) { const a = rnd() * 6.28, far = k < 6, [cx, cy, rx, ry] = far ? [618, 238, 11, 7.5] : [336, 2, 30, 17], q = 1.03 + rnd() * 0.12; put('reeds', cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q, -PI / 2, { k: far ? 1 : 0 }); } put('dock', 336, 22, -PI / 2, { z: 9.6, k: 0 }); big.push([336, 2, 34], [336, 22, 5]);

  yield;
  // ---------- 2 바다 ----------
  for (let s = 1012; s < 1128; s += 15) for (const e of [1, -1]) { const p = at(s, e * 12.4); put(`palm${Math.floor(rnd() * 3)}`, p.x, p.y, p.a + (e > 0 ? -PI / 2 : PI / 2), { s: 0.95 + rnd() * 0.15, keep: 2.5 }); }
  for (const s of [1176, 1276, 1376, 1476, 1562]) { span(s, 'pylon'); post2(s, 11.2, 14); }
  { let last = -1e9; for (let i = 0; i < N; i++) { if (!track.bridge[i] || track.s[i] - last < 14) continue; last = track.s[i]; for (const e of [-5.4, 5.4]) put('pier', track.x[i] - track.ty[i] * e, track.y[i] + track.tx[i] * e, Math.atan2(track.ty[i], track.tx[i]), { z: track.z[i] - 1.4, k: 2 }); } } // 다리 기둥 (부딪히는 기둥은 js/obstacles.js가 같은 간격으로)
  { const [x, y] = BLOCK.isles[5]; put('light', x, y, -PI / 2, { keep: 12, k: 2 }); }
  for (let x = 176, k = 0; x < 452; x += 13.5, k++) { let y = 470; while (y > 380 && (mixAt(x, y), MIX.sea) < 15) y -= 1; put(`hut${k % 4}`, x, y, PI / 2, { k: 2, keep: 3 }); }
  for (let k = 0; k < 74; k++) { const x = 132 + k * 4.5 + rnd() * 3, want = 3.4 + rnd() * 9; let y = 470; while (y > 380 && (mixAt(x, y), MIX.sea) < want) y -= 0.7; if (!clear(x, y, 1.6)) continue; const r = rnd(); put(r < 0.66 ? `brolly${Math.floor(rnd() * 3)}` : r < 0.76 ? 'boards' : `man${Math.floor(rnd() * 6)}`, x, y, PI / 2 + (rnd() - 0.5), { k: 2, keep: 2 }); } // 바닷가를 따라 파라솔
  for (const x of [214, 318, 418]) { let y = 470; while (y > 380 && (mixAt(x, y), MIX.sea) < 5) y -= 1; put('guard', x, y, PI / 2, { k: 2, keep: 4 }); }
  for (const [x, y, a, m] of [[350, 590, 0.3, 'sail0'], [250, 570, 2.6, 'sail1'], [150, 600, 0.8, 'sail0'], [430, 660, -0.4, 'sail1'], [330, 454, 2.9, 'sail0'], [246, 452, 0.2, 'sail1'], [40, 610, 0.5, 'sail1'], [560, 600, 1.9, 'sail0'], [200, 720, 0.2, 'sail0'], [410, 452, 3.4, 'sail1']]) put(m, x, y, a, { z: 0, k: 2, mov: 'bob', s: 1.1 });
  put('ship', 260, 960, 0.12, { z: 0, k: 2, mov: 'cruise' });
  for (let s = 1144; s < 1590; s += 34) for (const e of [1, -1]) { const p = at(s, e * 24); if ((mixAt(p.x, p.y), MIX.sea) < -4) put('buoy', p.x, p.y, 0, { z: 0, k: 2, mov: 'bob' }); }
  for (let k = 0; k < 9; k++) put('gull', 180 + k * 34, 512 + (k % 3) * 26, 0, { z: 17 + (k % 4) * 4, k: 2, mov: 'gull', s: 1.6 });

  yield;
  // ---------- 3 눈산 ----------
  for (const [s, d, m, t, k] of [[1716, 25, 'cabin', 0.2, 8], [1800, -26, 'cabin', -0.2, 8], [1872, -24, 'igloo', 0.1, 6], [2062, 24, 'cabin', 0, 8], [2300, -27, 'cabin', 0.3, 8], [2352, 24, 'cabin', -0.2, 8], [2238, 25, 'igloo', 0, 6]]) side(s, d, m, { turn: t, keep: k });
  for (const [x, y, m, a, k] of [[-262, 478, 'cabin', PI, 8], [-240, 462, 'igloo', 2.4, 5], [-276, 463, 'fire', 0, 3], [-280, 473, 'snowman', 3, 2], [-272, 470, 'man0', 2, 1], [-279, 459, 'man2', 0.6, 1], [-168, 408, 'cabin', 0, 8], [-150, 416, 'snowman', 0, 2], [-146, 402, 'snowman', 0.4, 2]]) if (off(x, y) > W + 1.5) put(m, x, y, a, { k: 3, keep: k });
  for (let s = 1650, q = 0; s < 2410; s += 29, q++) side(s, (q & 1 ? 1 : -1) * (W + 1.6), 'post', { keep: 1.5 });
  for (let s = 1662; s < 2404; s += 11) { const a = at(s - 5, 0).a, b = at(s + 5, 0).a, c = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 10; if (Math.abs(c) > 1 / 60) side(s, (c > 0 ? 1 : -1) * (W + 1.4), (s / 11) & 1 ? 'slalomR' : 'slalomB', { face: 'on' }); }
  for (let k = 0; k < 26; k++) side(1650 + rnd() * 750, (rnd() < 0.5 ? 1 : -1) * (W + 2.6 + rnd() * 3), 'snowman', { turn: rnd() - 0.5, keep: 1.5 });
  // 스키 리프트
  { const A = [-262, 560], B = [-40, 322], n = 6; const lift = { a: [], y0: 0 }; for (let k = 0; k <= n; k++) { const t = k / n, x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t, z = ground(x, y); lift.a.push([x, y, z + 15]); if (off(x, y) > W + 2) put('tower', x, y, Math.atan2(B[1] - A[1], B[0] - A[0]), { k: 3, keep: 3 }); } items.lift = lift; for (let k = 0; k < 26; k++) put('chair', A[0], A[1], 0, { z: 0, k: 3, mov: 'lift' }).q = k / 26; }

  yield;
  // ---------- 4 밤 도시 ----------
  for (let s = 2512, k = 0; s < 2632; s += 12, k++) span(s, `hoop${k & 1}`);
  for (let s = 2440, k = 0; s < 3010; s += 26, k++) side(s, (k & 1 ? 1 : -1) * (W + 1.3), 'lamp', { turn: 0, keep: 1.5 });
  { // 길가 첫 줄: 가게와 빌딩을 번갈아 · 뒷줄과 먼 데는 빌딩 숲
    const lots = [], R = (m, s = 1) => inf(m).r * s, meet = (x, y, r) => lots.some(([a, b, c]) => Math.hypot(a - x, b - y) < (c + r) * 0.8), add = (m, x, y, a, s = 1) => { const r = R(m, s); if (off(x, y) < W + 2.6 + r * 0.72 || meet(x, y, r) || !clear(x, y, r * 0.5)) return false; lots.push([x, y, r]); put(m, x, y, a, { s, k: 4 }); return true; };
    // 길가 줄: 앞면이 길에서 gap m, 굽이에서도 모서리가 길에 안 들어오게
    const front = (m, s, e, gap) => { const I = inf(m), p = at(s + I.w / 2, e * (W + gap + I.d / 2)), a = p.a + (e > 0 ? -PI / 2 : PI / 2), c = Math.cos(a), n = Math.sin(a); for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const v of [0.5, -0.5]) if (off(p.x + c * I.d * v - n * I.w * u, p.y + n * I.d * v + c * I.w * u) < W + gap * 0.7) return false; for (const u of [-0.32, 0, 0.32]) if (lots.some(([x, y, r]) => Math.hypot(x - (p.x - n * I.w * u), y - (p.y + c * I.w * u)) < r * 0.72 + Math.min(I.w, I.d) * 0.55)) return false; if (!clear(p.x, p.y, Math.min(I.w, I.d) * 0.4)) return false; for (const u of [-0.3, 0, 0.3]) lots.push([p.x - n * I.w * u, p.y + c * I.w * u, Math.max(I.d, I.w * 0.4) * 0.55]); put(m, p.x, p.y, a, { k: 4 }); return I; };
    for (const e of [1, -1]) for (let s = 2446, q = 0; s < 3012;) { const shop = s > 2636 && (q++ % 5 < 3), m = shop ? `shop${Math.floor(rnd() * 5)}` : `tw${Math.floor(rnd() * 5)}`, I = front(m, s, e, shop ? 3.4 : 5.6); if (I && !shop && s > 2630) { const g = at(s + 2.5, e * (W + 4.3)); put(`sign${Math.floor(rnd() * 5)}`, g.x, g.y, g.a + PI, { z: g.z + 7 + rnd() * 5, k: 4, t: 1 }); } s += I ? I.w + 1.2 + rnd() * 2.4 : 5; }
    for (let k = 0; k < 900; k++) { const p = at(2430 + rnd() * 600, (rnd() < 0.5 ? 1 : -1) * (34 + 300 * rnd() ** 1.4)); mixAt(p.x, p.y); if (MIX.k !== 4 || MIX.w[4] < 0.45 || MIX.sea < 30) continue; const s = 0.85 + rnd() * 0.75; add(`tw${Math.floor(rnd() * 5)}`, p.x, p.y, Math.round(rnd() * 3) * (PI / 2), s); }
    for (let k = 0; k < 46; k++) { const s = 2640 + rnd() * 370, e = rnd() < 0.5 ? 1 : -1, r = rnd(), m = r < 0.4 ? `vend${Math.floor(rnd() * 3)}` : r < 0.7 ? `car${Math.floor(rnd() * 3)}` : `man${Math.floor(rnd() * 6)}`, p = at(s, e * (W + (m[0] === 'c' ? 3.4 : 2.7))); if (lots.every(([a, b, c]) => Math.hypot(a - p.x, b - p.y) > c * 0.82) && clear(p.x, p.y, 1.6)) put(m, p.x, p.y, p.a + (m[0] === 'c' ? (e > 0 ? PI : 0) : e > 0 ? -PI / 2 : PI / 2), { k: 4, keep: 1.8 }); }
    for (const [s, e] of [[2744, -1], [2850, -1], [2948, 1]]) side(s, e * (W + 1.6), 'signal', { face: 'on', keep: 1.5 }); }

  yield;
  // ---------- 광고판: 스테이지마다 두셋 ----------
  for (const [s, e, m] of [[118, 1, 'ad0'], [262, 1, 'ad2'], [402, 1, 'ad3'], [566, -1, 'ad1'], [742, -1, 'ad3'], [962, 1, 'ad4'], [1096, 1, 'ad5'], [1612, -1, 'ad0'], [1762, 1, 'ad4'], [1986, -1, 'ad2'], [2270, 1, 'ad1'], [2476, 1, 'ad6'], [2660, -1, 'ad7'], [2806, -1, 'ad6'], [2912, 1, 'ad7'], [2990, -1, 'ad0']]) side(s, e * (W + 6.4), m, { face: 'on', turn: e * 0.42, keep: 4 });
  // ---------- 구경하는 사람: 관중석 · 문 옆 · 급한 굽이 ----------
  const crowd = []; for (const it of items) if (it.seats) { const c = Math.cos(it.a), n = Math.sin(it.a); for (let r = 0; r < 7; r++) for (let q = -17.2; q < 17.4; q += 1.25) if (rnd() < 0.8) { const f = -0.6 - 1.2 * r, l = q + (rnd() - 0.5) * 0.4; crowd.push({ x: it.x + c * f - n * l, y: it.y + n * f + c * l, z: it.z + (2 + r) * 0.6, a: it.a, k: it.k }); } }
  const row = (s0, s1, e, d, gap) => { for (let s = s0; s < s1; s += gap) { const p = at(s, e * (d + rnd() * 1.6)); if (clear(p.x, p.y, 0.3)) crowd.push({ x: p.x, y: p.y, z: ground(p.x, p.y), a: p.a + (e > 0 ? -PI / 2 : PI / 2) + (rnd() - 0.5) * 0.6, k: stageAt(s, L) }); } };
  for (const g of [BLOCK.gates[1], BLOCK.gates[2], BLOCK.gates[4]]) for (const e of [1, -1]) row(g - 22, g - 3, e, W + 1.8, 1.1); row(745, 800, -1, W + 2.4, 1.2); row(1925, 1985, -1, W + 2.4, 1.3); row(2150, 2215, 1, W + 2.4, 1.3); for (const e of [1, -1]) row(-60, -8, e, W + 1.8, 1.2);
  for (const c of crowd) items.push({ m: `man${Math.floor(rnd() * 6)}`, ...c, s: 0.92 + rnd() * 0.16, t: 0.95 + rnd() * 0.1, w: rnd(), mov: null, hop: true });

  yield;
  // ---------- 숲과 자잘한 것: 땅 갈래마다 ----------
  const grid = new Map(), K = 8, free = (x, y, m) => { const gx = Math.floor(x / K), gy = Math.floor(y / K); for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) for (const [a, b] of grid.get(i * 4096 + j) || []) if (Math.hypot(a - x, b - y) < m) return false; return true; }, mark = (x, y) => { const k = Math.floor(x / K) * 4096 + Math.floor(y / K); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, y]); };
  const wild = function* (n, near, spread, f) { for (let q = 0; q < n; q++) { if (q % 600 === 599) yield; const i = Math.floor(rnd() * N), d = (rnd() < 0.5 ? -1 : 1) * (near + spread * rnd() ** 1.7), x = track.x[i] - track.ty[i] * d, y = track.y[i] + track.tx[i] * d; f(x, y); } };
  yield* wild(8200, 12, 170, (x, y) => { mixAt(x, y); const k = MIX.k, sea = MIX.sea, d = MIX.d; if (sea < 6 || d < W + 2.6 || k === 4) return; const n = vnoise(x / 34 + 3, y / 34) * 0.7 + vnoise(x / 11, y / 11 + 8) * 0.3, z = ground(x, y); if (z < 0.5) return; let m, gap = 4, s = 0.85 + rnd() * 0.4;
    if (k === 0) { if (n < 0.52 + 0.12 * rnd()) return; const r = rnd(); m = r < 0.4 ? 'round0' : r < 0.72 ? 'round1' : r < 0.88 ? 'tall' : r < 0.95 ? 'apple' : 'cherry'; gap = 4.4; }
    else if (k === 1) { const r = rnd(); if (r > 0.34) return; m = r < 0.16 ? 'cactus0' : r < 0.23 ? 'cactus1' : r < 0.335 ? 'rock1' : 'bones'; gap = 7; }
    else if (k === 2) { if (n < 0.44 || rnd() > 0.5) return; m = `palm${Math.floor(rnd() * 3)}`; gap = 5; }
    else { if (n < 0.4 + 0.14 * rnd()) return; m = `pine${Math.floor(rnd() * 3)}`; gap = 3.8; if (rnd() < 0.06) m = 'rock2'; }
    if (off(x, y) < W + 2 + (m.startsWith('p') ? 2 : 1.4) || !clear(x, y, 2) || !free(x, y, gap)) return; mark(x, y); put(m, x, y, k === 1 || k === 2 ? (rnd() < 0.5 ? -PI / 2 : PI / 2) : -PI / 2, { s, k, z }); });
  yield* wild(3600 * dens, 9.4, 46, (x, y) => { mixAt(x, y); const k = MIX.k; if (k > 1 || MIX.sea < 6 || !clear(x, y, 0.5)) return; const r = rnd(), m = k === 0 ? (r < 0.5 ? 'tuft' : r < 0.84 ? 'flowers' : r < 0.95 ? 'bush' : 'rock0') : r < 0.1 ? 'rock1' : null; if (!m || off(x, y) < W + 0.9 + (m === 'rock0' || m === 'rock1' ? 1.4 : 0) || !free(x, y, 1.6)) return; mark(x, y); put(m, x, y, -PI / 2, { k, s: m.startsWith('rock') ? 0.4 + rnd() * 0.4 : 0.9 + rnd() * 0.3, soft: m.startsWith('rock') }); });
  return { items, solids, info };
}
