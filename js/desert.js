// 사막 협곡 맵 (v0.116, 사용자 요청 "트리포.ai 활용해서 사막맵 · 그랜드 캐년 느낌"). 사용자 결정 (2026-12-18):
//   1 길: 협곡 바닥을 달리다 절벽 위로 올라갔다 내려오기 · 2 협곡을 뛰어넘는 점프 + 마른 강바닥 지름길 · 3 빛: 한낮 → 노을 · 4 Tripo 크레딧은 편하게
// 해안 맵처럼 가드레일 있는 길 (Track · Rails · buildRoad 그대로), 점프대도 해안과 같은 방식 (track.jump)
// 코스 (X 동쪽, Y 북쪽, 높이 m): 출발(협곡 바닥, 서쪽으로) → 바위섬을 북쪽으로 도는 굽이 (남쪽 마른 강바닥은 곧게 = 지름길, 가드레일에 구멍)
//   → 서쪽 끝 원형 골짜기를 말발굽처럼 돌아 북쪽 절벽 위로 (약 48m 오르막) → 절벽 위를 동쪽으로, 곧은 길 끝에서 옆 협곡을 뛰어넘음
//   → 동쪽 끝 원형 골짜기를 돌아 내려와 협곡 바닥을 서쪽으로 → 출발
// 해안 계획의 8자(점프로 자기 길 위를 건넘)는 바꿈: 옆 협곡 위를 뛰어넘음 (틈에 떨어져도 밑에 다른 길이 없어 이득 볼 일이 없음)
// 순수 JS: 화면·물리·테스트가 같이 씀
import { Track } from './track.js';

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 결정적 값 노이즈 (0~1) — terrain.js와 같은 식
function hash2(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// 전부 임시값 (사용자가 바꿀 수 있게 한곳에)
export const DESERT = {
  floor: 18, // 협곡 바닥 높이
  rim: 66, // 절벽 위 평평한 땅 (바닥에서 48m)
  halfFloor: 95, // 협곡 바닥 반폭 (가운데 금에서)
  // 벽 층층이 (바닥 끝에서 바깥으로 m, 그동안 오르는 높이 m): 무너진 돌 비탈 → 절벽 → 턱 → 절벽 → 턱 → 갓돌 절벽 — 지층 색은 env/deserttex.js가 높이로
  //   (v0.117 "디테일 살려줘": 모래 언덕처럼 완만하던 벽을 가파르게)
  steps: [[17, 7.5], [6, 13.5], [15, 4], [6, 12], [12, 3], [5, 8]],
  plateauNoise: 1.4, // 절벽 위 들쭉날쭉 (점프대 다리 밑이 도로보다 높아지지 않게 작게)
  island: { x: -415, y: 38, r: 24, h: 24 }, // 바위섬 (길이 북쪽으로 돌아감)
  // 마른 강바닥 지름길: 두 끝 (길에서 가드레일 구멍), 폭
  wash: { a: [-282, -5], b: [-548, 6], half: 9, depth: 0.8,
    // (v0.207 사용자 "6.해": 지름길 이득 줄이기) 길을 번갈아 막는 바위 [x, y, 크기, 돌림]: 사이로 구불구불 지나감 — 곧게 달리던 4초 이득 → 2초쯤 (v0.210 길이 넓어져 길로도 1초 빨라진 만큼 바위 사이를 1m씩 벌림)
    rocks: [[-340, -0.3, 0.95, 0.4], [-336.5, 2.9, 0.75, 2.1], [-342.5, 5.5, 0.6, 4.4], [-398, -2.5, 0.95, 3.3], [-394.5, -5.7, 0.75, 5.2], [-400.5, -8.3, 0.6, 1.2], [-456, 4.5, 0.95, 5.7], [-452.5, 7.7, 0.75, 0.9], [-458.5, 10.3, 0.6, 2.8]],
    path: [[-195, -3], [-225, -6.5], [-250, -9.5], [-282, -8.6], [-312, -6.2], [-340, -4.4], [-398, 1.6], [-456, 0.4], [-520, 4], [-548, 7], [-575, 10], [-605, 12]] }, // AI가 다니는 길
  railHole: [[-20, 38], [-38, 20]], // 가드레일 구멍 둘 (강바닥 끝에서 코스로 m: 부터, 까지). v0.249 사용자 "지름길 … 더 자유롭게": 18m → 58m — 굽이를 조금 돌다가도 들어가고, 덜 꺾어도 나옴
  // 양 끝 원형 골짜기 (길이 말발굽으로 돌며 오르내림): 가운데, 반지름, 바닥이 북쪽으로 오르는 기울기
  bowls: [{ x: -615, y: 118, rx: 82, ry: 82, k: 0.15 }, { x: 440, y: 100, rx: 90, ry: 90, k: 0.15 }],
  gorge: { x0: 200, x1: 238, y0: 150, depth: 34 },
  eastRamp: { x0: 380, k: 0.16 }, // 동쪽 끝은 협곡 바닥이 차츰 높아짐 (내려오는 길이 바닥에 사뿐히 닿게) // 점프로 넘는 옆 협곡 (남북으로, 본 협곡으로 이어짐)
  // 2단 절벽: 절벽 위 평지 뒤로 한 번 더 솟는 벽 (협곡 바닥에서 보면 벽이 두 겹 — 그랜드 캐년처럼 깊어 보이게). 길에서 70m 넘게 떨어진 곳만
  //   north: 이 y보다 북쪽 (절벽 위 길은 y 217 근처), south: 남쪽 벽 끝에서 이만큼 더 바깥
  tier: { north: 300, south: 60, steps: [[14, 6], [7, 17], [13, 4], [7, 18], [13, 4], [7, 19]] },
  // (v0.117 사용자 결정 '둘 다 있게') 절벽 위 길에서 협곡이 내려다보이는 구간: x0~x1 사이는 길 남쪽 가드레일 바로 너머가 낭떠러지, 그 뒤는 예전처럼 평평한 땅
  //   코스 1040~1360m — 여기서 떨어져 바닥을 질러가도 코스 절반을 넘게 건너뛴 셈이라 바퀴로 안 쳐줌 (js/race.js)
  overlook: { x0: -500, x1: -215, fade: 45, gap: 12.25, reach: [11.05, 15.75], steps: [[16, 7], [5, 14], [5, 1.5], [5, 14], [3, 1], [4, 10.5]] },
  farMesas: 0.62, // 멀리 솟은 메사·뷰트 (노이즈 문턱, 낮을수록 많음)
  sun: { startEl: 64, endEl: -5, startAz: 175, endAz: 357, ease: 1.25 }, // 한낮(남쪽 높이) → 노을: 레이스는 흐름의 절반(0.5)에서 끝나니 그때 해가 협곡 서쪽 끝(266°)에 지게 (v0.117 — 예전엔 남쪽 절벽 뒤로 져서 안 보였음)
};

// 협곡 가운데 금 (살짝 구불)
export const canyonY = (x) => 9 * Math.sin(x / 170 + 0.4) + 5 * Math.sin(x / 61);

// 벽 단면: 바닥 끝에서 바깥으로 e m → 바닥에서 오른 높이 (절벽은 가파르게, 턱은 완만하게)
function wallRise(e, steps = DESERT.steps) {
  let z = 0, at = 0;
  for (const [w, rise] of steps) {
    if (e <= at) break;
    z += rise * clamp((e - at) / w, 0, 1);
    at += w;
  }
  return z;
}
const WALL_W = DESERT.steps.reduce((a, s) => a + s[0], 0);
const WALL_H = DESERT.steps.reduce((a, s) => a + s[1], 0);
const OVER_W = DESERT.overlook.steps.reduce((a, s) => a + s[0], 0);

// 협곡 바닥 높이 (동쪽 끝은 차츰 오름)
const floorAt = (x) => DESERT.floor + Math.min(DESERT.rim - DESERT.floor - 12, Math.max(0, x - DESERT.eastRamp.x0) * DESERT.eastRamp.k);

// 바닥 높이 (원형 골짜기 안은 북쪽으로 오름) — 없으면 null
function bowlAt(x, y) {
  let best = null;
  for (const b of DESERT.bowls) {
    const r = Math.hypot((x - b.x) / b.rx, (y - b.y) / b.ry);
    const fl = floorAt(x) + Math.max(0, y - (b.y - b.ry * 0.4)) * b.k;
    // 타원 밖으로 m (대략): 벽이 그만큼 오름
    const out = (r - 1) * Math.min(b.rx, b.ry);
    if (out >= WALL_W) continue; // (벽 바깥은 이 골짜기와 상관없음 — 2단 절벽을 깎지 않게)
    const h = out <= 0 ? fl : fl + wallRise(out) * ((DESERT.rim - fl) / WALL_H);
    if (best === null || h < best) best = h;
  }
  return best;
}

// 절벽 위 길 (대략 — POINTS와 같은 점): x → 길 가운데 y, 높이
const TOP = [[-545, 212, 52], [-500, 209, 56], [-445, 206, 60], [-374, 207, 64.5], [-330, 208, 66.5], [-200, 214, 67.8], [-70, 216, 68]];
function topRoad(x, k) {
  let i = 0;
  while (i < TOP.length - 2 && x > TOP[i + 1][0]) i++;
  const a = TOP[i], b = TOP[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
  return a[k] + (b[k] - a[k]) * t;
}
// 내려다보이는 구간인 정도 0~1
const overlookAt = (x) => { const O = DESERT.overlook; return smooth(O.x0 - O.fade, O.x0, x) * (1 - smooth(O.x1, O.x1 + O.fade, x)); };
// 도로 높이를 땅에 이어 붙이는 폭 [여기까지 도로 높이, 여기부터 제 높이] (terrain.js): 내려다보이는 구간의 남쪽은 좁게 (바로 낭떠러지)
export function desertReach(x, y) {
  const k = overlookAt(x);
  if (k <= 0 || y > topRoad(x, 1) || y < topRoad(x, 1) - 60) return null;
  const R = DESERT.overlook.reach;
  return [9.75 + (R[0] - 9.75) * k, 40 + (R[1] - 40) * k];
}

// 기본 지형 높이 (지형 격자·먼 땅이 같이 씀)
export function desertBase(x, y) {
  const F = floorAt(x), wk = (DESERT.rim - F) / WALL_H;
  // 본 협곡: 가운데 금에서 떨어진 정도 (가장자리를 노이즈로 휘게 — 벽이 곧지 않게. v0.117 큰 굽이와 잔 굽이를 더함: 튀어나온 바위 코·움푹한 골)
  const warp = (vnoise(x / 83 + 11, y / 83) - 0.5) * 30 + (vnoise(x / 31, y / 31 + 5) - 0.5) * 17 + (vnoise(x / 11 + 7, y / 11) - 0.5) * 6;
  const hf = DESERT.halfFloor + 10 * Math.sin(x / 230 + 1.1);
  const e = Math.abs(y - canyonY(x)) - hf + warp;
  let h;
  if (e <= 0) h = F + (vnoise(x / 23, y / 23) - 0.5) * 1.2; // 바닥: 낮은 모래 둔덕
  else if (e < WALL_W) h = F + wallRise(e) * wk;
  else {
    h = DESERT.rim + (vnoise(x / 90, y / 90) - 0.5) * 2 * DESERT.plateauNoise + (vnoise(x / 17, y / 17) - 0.5) * 0.6;
    // 2단 절벽 (북쪽은 절벽 위 길 뒤, 남쪽은 남쪽 벽 뒤)
    const Tr = DESERT.tier, w2 = (vnoise(x / 61 + 3, y / 61) - 0.5) * 34 + (vnoise(x / 15, y / 15 + 9) - 0.5) * 6;
    const e2 = y > canyonY(x) ? y - Tr.north + w2 : e - WALL_W - Tr.south + w2;
    if (e2 > 0) h += wallRise(e2, Tr.steps);
  }
  // 내려다보이는 구간: 북쪽 벽을 절벽 위 길 남쪽 가드레일 바로 너머까지 당김 (꼭대기 = 그 자리 길 높이, 더 깎아지른 단면)
  const ov = y > canyonY(x) ? overlookAt(x) : 0;
  if (ov > 0) {
    const O = DESERT.overlook, ry = topRoad(x, 1), rim = ry - O.gap, top = topRoad(x, 2) - 0.3;
    if (y < ry + 18) {
      const e1 = OVER_W + (y - rim) + (vnoise(x / 17, y / 17 + 2) - 0.5) * 6 * smooth(rim, rim - 20, y) + (vnoise(x / 41 + 8, y / 41) - 0.5) * 18 * smooth(rim - 10, rim - 40, y);
      const h1 = e1 <= 0 ? F + (vnoise(x / 23, y / 23) - 0.5) * 1.2 : e1 < OVER_W ? F + wallRise(e1, O.steps) * ((top - F) / WALL_H) : top;
      h += (h1 - h) * ov * (1 - smooth(ry - 2, ry + 18, y));
    }
  }
  // 양 끝 원형 골짜기
  const bw = bowlAt(x, y);
  if (bw !== null && bw < h) h = bw;
  // 점프로 넘는 옆 협곡 (본 협곡 벽에서 북쪽으로 파고듦)
  const G = DESERT.gorge;
  const gx = Math.max(G.x0 - x, x - G.x1, 0), gw = (vnoise(y / 19, 3) - 0.5) * 6;
  if (y > G.y0 - 40 && gx < 14 + gw) {
    const inner = smooth(14 + gw, 2, gx); // 0 벽 위 ~ 1 골 바닥
    const deep = G.depth * smooth(G.y0 - 40, G.y0 + 10, y) * (1 - smooth(G.y0 + 240, G.y0 + 330, y));
    h = Math.min(h, h - deep * inner);
  }
  // 바위섬 (길이 북쪽으로 돌아감) — 둘레는 가파른 절벽, 위는 둥긂
  const I = DESERT.island, ri = Math.hypot(x - I.x, (y - I.y) * 1.25) + (vnoise(x / 9, y / 9) - 0.5) * 8;
  if (ri < I.r + 10) h = Math.max(h, DESERT.floor + I.h * smooth(I.r + 10, I.r - 6, ri) * (0.9 + 0.1 * vnoise(x / 5, y / 5)));
  // 마른 강바닥: 살짝 패인 물길
  const wd = washDist(x, y);
  if (wd < DESERT.wash.half + 6) h -= DESERT.wash.depth * smooth(DESERT.wash.half + 6, DESERT.wash.half - 2, wd);
  // 멀리 메사·뷰트: 평평한 땅 위로 층층이 솟은 덩어리 (코스에서 1km 넘게 떨어진 곳만)
  const far = Math.hypot(x / 1.6, y - 60);
  if (far > 1100) {
    const m = vnoise(x / 620 + 31, y / 620 - 5) * 0.75 + vnoise(x / 190, y / 190) * 0.25;
    const top = smooth(DESERT.farMesas, DESERT.farMesas + 0.05, m) * 0.55 + smooth(DESERT.farMesas + 0.07, DESERT.farMesas + 0.1, m) * 0.45;
    h += top * (90 + 160 * vnoise(x / 900, y / 900)) * smooth(1100, 1900, far);
  }
  return h;
}

// 마른 강바닥 선분까지 거리
export function washDist(x, y) {
  const [ax, ay] = DESERT.wash.a, [bx, by] = DESERT.wash.b;
  const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
  const k = clamp(((x - ax) * ex + (y - ay) * ey) / L2, 0, 1);
  return Math.hypot(ax + ex * k - x, ay + ey * k - y);
}

// 땅 종류 (terrain.js KIND): 1 흙(강바닥·바위) · 2 모래(협곡 바닥) — 강바닥은 모래보다 덜 느려서 잘 지나면 1~2초 이득
export function desertKind(x, y, h) {
  if (washDist(x, y) < DESERT.wash.half) return 1;
  return h < floorAt(x) + 2.5 ? 2 : 1;
}

// 코스 제어점 [x, y, 높이] (달리는 순서, 출발선 (0, 0)에서 서쪽으로)
const POINTS = [
  [0, 0, 18], [-150, 3, 18], [-262, -7, 18], [-322, 16, 18.5], [-376, 66, 19.5], [-440, 84, 20], [-500, 58, 19.5], [-546, 11, 19],
  [-610, 12, 20], [-668, 48, 22], [-697, 115, 28], [-683, 182, 36], [-627, 217, 44], [-545, 212, 52], [-445, 206, 60], [-330, 208, 66.5],
  [-200, 214, 67.8], [-70, 216, 68], [40, 215, 68.2], [140, 215, 68.4], [196, 215, 68.4], [262, 214, 67.6], [324, 213, 67], [388, 212, 64],
  [452, 204, 58], [512, 178, 52], [546, 128, 46], [533, 74, 39], [492, 27, 32], [420, -11, 25], [330, -27, 20], [200, -22, 18.5], [90, -9, 18],
];

// 점프대: 틈은 옆 협곡 위 (x 196~238 근처). jump.s는 코스에서 그 자리를 찾아 정함
const JUMP = { gap: 36, ramp: 42, rise: 5.1, kick: 2.4, span: 50, edge: 2.5, face: 0.2 };
const GAP_AT = [DESERT.gorge.x0 - 4, 215];

let _def = null;
export function desertDef() {
  if (_def) return _def;
  const base = { name: '사막 협곡', roadHalf: 6.75, wallHalf: 8.25, points: POINTS, desert: true };
  const t0 = new Track(base);
  const sAt = (x, y) => t0.closest(x, y).s;
  const jump = { ...JUMP, s: Math.round(sAt(...GAP_AT)) };
  // 가드레일 구멍 (왼쪽 = 0: 서쪽으로 갈 때 남쪽): 강바닥 두 끝 둘레
  const railGaps = [DESERT.wash.a, DESERT.wash.b].map((p, k) => { const s = sAt(...p), H = DESERT.railHole[k]; return { side: 0, s0: s + H[0], s1: s + H[1] }; });
  _def = { ...base, jump, railGaps, cuts: [{ mu: 7, path: DESERT.wash.path }], terrain: { base: desertBase, kindOf: desertKind, cell: 5, margin: 420, reach: 40, reachAt: desertReach } };
  return _def;
}

// 소품 자리: { kind, x, y, s(크기), r(돌림) } — 길·가드레일·점프 틈·강바닥을 비켜서
// kind: arch 바위 아치 · mitten 미튼 뷰트(엄지 달린 바위산) · butte 뷰트 · spires 바위 기둥 무리 · hoodoo 바위 기둥 · rocks 돌덩이 · saguaro 사와로 선인장 · gas 버려진 주유소 · block 안 보이는 부딪힘(아치 다리·주유소, h 키)
//   (v0.117) 예전엔 넓은 땅에 고르게 뿌려서 거의 안 보이는 데 있었음 → 큰 것은 자리를 정하고, 나머지는 길 둘레에 모음
export const ARCH = { s: 152, k: 1.15, legs: [[-26, 9.5], [26.5, 9], [40, 7]] }; // 길 위 바위 아치: 코스 거리, 크기, 다리 [길 가운데에서 옆 m(+ 왼쪽), 반지름]
const BIG = [
  // 협곡 서쪽 끝 (출발선에서 아치 사이로 보임) · 동쪽 끝 (절벽 위 길 끝에서 앞에 보임) · 절벽 위 평지
  ['mitten', -985, -28, 0.84, 0.15], ['mitten', -1240, 60, 1.0, 1.3], ['mitten', 845, 20, 0.8, 2.7], ['mitten', 1150, -60, 1.0, 0.4],
  ['mitten', 25, 275, 0.4, 0.5], ['mitten', 560, 305, 0.5, 2.2], ['mitten', -800, 250, 0.5, 0.2],
  ['butte', -182, 372, 1.2, 1.1], ['butte', 300, 420, 1.1, 2.0], ['butte', -520, 520, 1.3, 0.3], ['butte', 130, -330, 1.0, 4.0], ['butte', -420, -330, 1.2, 5.2],
  ['spires', -318, 78, 0.75, 0.4], ['spires', -560, 70, 0.8, 1.9], ['spires', -585, -58, 0.95, 0.2], ['spires', -120, -66, 0.8, 2.6], ['spires', 150, 60, 0.85, 0.9],
  ['spires', 152, 246, 0.62, 1.0], ['spires', 282, 248, 0.7, 2.3], ['spires', 405, 60, 0.8, 0.3], ['spires', 250, -72, 0.9, 1.6], ['spires', -260, 250, 0.7, 2.9],
];
export const GAS = { x: 118, y: 9, r: 22, a: -0.85, solid: [[-4.1, 2.3, 4.2, 4.5], [-4.1, -2.3, 4.2, 4.5], [5.9, 4.1, 0.7, 2.6], [5.9, -4.1, 0.7, 2.6]] }; // 버려진 주유소 터 (길 북쪽, 결승선 앞 곧은 길): 가운데, 비워 둘 반지름, 돌린 각도(지붕 쪽이 달려오는 차를 봄), 부딪힘 [앞 m, 옆 m, 반지름, 키] = 건물 둘 · 주유기 둘
export function desertProps(track, roadDistAt, heightAt) {
  const out = [];
  let seed = 9173;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const N = track.count, at = (s) => ((Math.round(s / track.seg) % N) + N) % N;
  // 아치 (길 방향에 맞춰 세움) + 다리 부딪힘
  const ai = at(ARCH.s), ax = track.x[ai], ay = track.y[ai], tx = track.tx[ai], ty = track.ty[ai];
  out.push({ kind: 'arch', x: ax, y: ay, s: ARCH.k, r: Math.atan2(ty, tx) - Math.PI / 2 });
  for (const [d, r] of ARCH.legs) out.push({ kind: 'block', x: ax - ty * d, y: ay + tx * d, s: r, r: 0 });
  for (const [kind, x, y, s, r] of BIG) out.push({ kind, x, y, s, r });
  out.push({ kind: 'gas', x: GAS.x, y: GAS.y, s: 1, r: GAS.a });
  for (const [f, d, r, h] of GAS.solid) out.push({ kind: 'block', x: GAS.x + f * Math.cos(GAS.a) - d * Math.sin(GAS.a), y: GAS.y + f * Math.sin(GAS.a) + d * Math.cos(GAS.a), s: r, h, r: 0 });
  for (const [x, y, s, r] of DESERT.wash.rocks) out.push({ kind: 'rocks', x, y, s, r });
  for (const run of desertSide(track, heightAt).runs) for (const p of run) out.push({ kind: 'pole', x: p.x, y: p.y, s: 1, r: 0 });
  const slope = (x, y) => Math.hypot(heightAt(x + 4, y) - heightAt(x - 4, y), heightAt(x, y + 4) - heightAt(x, y - 4)) / 8;
  const clearOf = (x, y, m) => {
    if (Math.hypot(x - GAS.x, y - GAS.y) < GAS.r + m) return false;
    for (const p of out) { // 큰 것·아치와 겹치지 않게
      const S = PROP_SIZE[p.kind], R = p.kind === 'arch' ? 48 : S.keep ? S.keep * S.h * p.s : 0;
      if (R && Math.hypot(x - p.x, y - p.y) < R + m) return false;
    }
    return true;
  };
  // 길을 따라: 코스 아무 데나 · 어느 쪽 · 길 가운데에서 d m
  const put = (kind, n, { d0, d1, pow = 1.6, sMin, sMax, clear, steep = 0.35, keep = 2 }) => {
    for (let k = 0, tries = 0; k < n && tries < n * 60; tries++) {
      const i = Math.floor(rnd() * N), side = rnd() < 0.5 ? 1 : -1, d = side * (d0 + (d1 - d0) * rnd() ** pow), q = rnd(), s = sMin + (sMax - sMin) * rnd() ** 1.4;
      const x = track.x[i] - track.ty[i] * d, y = track.y[i] + track.tx[i] * d;
      if (track.bridge[i] || roadDistAt(x, y) < clear + PROP_SIZE[kind].r * PROP_SIZE[kind].h * s || washDist(x, y) < DESERT.wash.half + 3) continue;
      if (slope(x, y) > steep || !clearOf(x, y, keep)) continue;
      out.push({ kind, x, y, s, r: q * Math.PI * 2 });
      k++;
    }
  };
  put('hoodoo', 22, { d0: 28, d1: 132, pow: 1, sMin: 0.55, sMax: 1.15, clear: 16.25, steep: 0.5, keep: 8 });
  put('rocks', 46, { d0: 16, d1: 122, pow: 1.2, sMin: 0.45, sMax: 1.5, clear: 11.25, steep: 0.6, keep: 3 });
  put('rocks', 120, { d0: 12, d1: 62, pow: 1.4, sMin: 0.12, sMax: 0.42, clear: 10.25, steep: 0.7, keep: 1 });
  put('saguaro', 96, { d0: 12, d1: 152, pow: 1.5, sMin: 0.55, sMax: 1.25, clear: 10.75, steep: 0.3, keep: 3 });
  return out;
}

// 길가 소품 자리: 나무 전봇대 줄 (코스 구간 · 어느 쪽 + 왼쪽) · 낡은 표지판. 그림은 env/desertside.js
const POLES = [{ s0: 1030, s1: 1705, d: 13.25 }, { s0: 2335, s1: 2755, d: 13.25 }, { s0: 34, s1: 246, d: 13.25 }]; // 절벽 위 길 북쪽 · 결승선 앞 곧은 길 남쪽 · 출발선에서 아치 밑을 지나
const SIGNS = [{ s: 705, d: -10.85, kind: 'rocks' }, { s: 985, d: -11.05, kind: 'view' }, { s: 1588, d: -10.85, kind: 'jump' }, { s: 2462, d: -11.15, kind: 'gas' },
  { s: 328, d: 10.85, kind: 'cut', k: 1.4 }]; // (v0.207 지름길: 갈라지는 자리 — v0.249 구멍이 길어진 만큼 뒤로 · v0.213 사용자 결정 "1": 그 앞 s 235에 있던 작은 것은 뺌)
export function desertSide(track, heightAt) {
  let seed = 4409;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), N = track.count;
  const at = (s, d) => { const i = ((Math.round(s / track.seg) % N) + N) % N, x = track.x[i] - track.ty[i] * d, y = track.y[i] + track.tx[i] * d; return { x, y, z: heightAt(x, y), a: Math.atan2(track.ty[i], track.tx[i]) - Math.PI / 2 }; };
  return {
    runs: POLES.map(({ s0, s1, d }) => { const n = Math.round((s1 - s0) / 37), out = []; for (let k = 0; k <= n; k++) out.push({ ...at(s0 + ((s1 - s0) * k) / n, d), lean: (rnd() - 0.5) * 0.09, tip: (rnd() - 0.5) * 0.1 }); return out; }),
    signs: SIGNS.map((g) => ({ ...at(g.s, g.d), kind: g.kind, k: g.k || 1, lean: (rnd() - 0.5) * 0.06, tip: (rnd() - 0.5) * 0.12 })),
  };
}

// 소품 크기 (m, 키) — 모델을 이 키로 맞춤. r: 부딪힘 반지름(키 대비), keep: 다른 소품이 비켜서는 반지름(키 대비)
//   metric: 모델이 이미 m 단위 (키로 안 맞춤)
export const PROP_SIZE = {
  arch: { h: 28, r: 0, solid: false, metric: true },
  block: { h: 1, r: 1, solid: true },
  mitten: { h: 100, r: 0.3, solid: true, keep: 0.56, metric: true }, // 엄지 달린 바위산 + 둘레 돌 비탈
  spires: { h: 38, r: 0.2, solid: true, keep: 0.45, metric: true }, // 바위 기둥 다섯
  butte: { h: 70, r: 0.42, solid: true, keep: 0.6 },
  hoodoo: { h: 16, r: 0.18, solid: true, keep: 0.3 },
  rocks: { h: 3.2, r: 0.7, solid: true },
  saguaro: { h: 9, r: 0.06, solid: true },
  gas: { h: 10.6, r: 0, solid: false }, // 버려진 주유소 (간판 기둥까지 키)
  pole: { h: 8.5, r: 0.02, solid: true }, // 나무 전봇대 (그림은 env/desertside.js)
};
