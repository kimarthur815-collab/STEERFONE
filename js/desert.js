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
  // 벽 층층이 (바닥 끝에서 바깥으로 m, 그동안 오르는 높이 m): 절벽 · 비탈(턱) 번갈아 — 땅 셰이더가 높이로 지층 띠 색
  steps: [[13, 15], [16, 3.5], [11, 14], [17, 3], [13, 12.5]],
  plateauNoise: 1.4, // 절벽 위 들쭉날쭉 (점프대 다리 밑이 도로보다 높아지지 않게 작게)
  island: { x: -415, y: 38, r: 24, h: 24 }, // 바위섬 (길이 북쪽으로 돌아감)
  // 마른 강바닥 지름길: 두 끝 (길에서 가드레일 구멍), 폭
  wash: { a: [-282, -5], b: [-548, 6], half: 9, depth: 0.8 },
  railHole: 18, // 가드레일 구멍 길이 (m)
  // 양 끝 원형 골짜기 (길이 말발굽으로 돌며 오르내림): 가운데, 반지름, 바닥이 북쪽으로 오르는 기울기
  bowls: [{ x: -615, y: 118, rx: 82, ry: 82, k: 0.15 }, { x: 440, y: 100, rx: 90, ry: 90, k: 0.15 }],
  gorge: { x0: 200, x1: 238, y0: 150, depth: 34 },
  eastRamp: { x0: 380, k: 0.16 }, // 동쪽 끝은 협곡 바닥이 차츰 높아짐 (내려오는 길이 바닥에 사뿐히 닿게) // 점프로 넘는 옆 협곡 (남북으로, 본 협곡으로 이어짐)
  // 2단 절벽: 절벽 위 평지 뒤로 한 번 더 솟는 벽 (협곡 바닥에서 보면 벽이 두 겹 — 그랜드 캐년처럼 깊어 보이게). 길에서 70m 넘게 떨어진 곳만
  //   north: 이 y보다 북쪽 (절벽 위 길은 y 217 근처), south: 남쪽 벽 끝에서 이만큼 더 바깥
  tier: { north: 300, south: 60, steps: [[10, 22], [14, 4], [9, 20], [16, 4], [10, 18]] },
  farMesas: 0.62, // 멀리 솟은 메사·뷰트 (노이즈 문턱, 낮을수록 많음)
  sun: { startEl: 64, endEl: -5, startAz: 175, endAz: 262, ease: 1.25 }, // 한낮(남쪽 높이) → 서쪽 협곡 끝으로 노을
};

// 협곡 가운데 금 (살짝 구불)
export const canyonY = (x) => 9 * Math.sin(x / 170 + 0.4) + 5 * Math.sin(x / 61);

// 벽 단면: 바닥 끝에서 바깥으로 e m → 바닥에서 오른 높이 (절벽은 가파르게, 턱은 완만하게)
function wallRise(e, steps = DESERT.steps) {
  let z = 0, at = 0;
  for (const [w, rise] of steps) {
    if (e <= at) break;
    const t = clamp((e - at) / w, 0, 1), cliff = rise > 6;
    z += rise * (cliff ? smooth(0, 1, t) ** 0.8 : t);
    at += w;
  }
  return z;
}
const WALL_W = DESERT.steps.reduce((a, s) => a + s[0], 0);
const WALL_H = DESERT.steps.reduce((a, s) => a + s[1], 0);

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

// 기본 지형 높이 (지형 격자·먼 땅이 같이 씀)
export function desertBase(x, y) {
  const F = floorAt(x), wk = (DESERT.rim - F) / WALL_H;
  // 본 협곡: 가운데 금에서 떨어진 정도 (가장자리를 노이즈로 휘게 — 벽이 곧지 않게)
  const warp = (vnoise(x / 47, y / 47) - 0.5) * 22 + (vnoise(x / 13 + 7, y / 13) - 0.5) * 5;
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
  const base = { name: '사막 협곡', roadHalf: 4.5, wallHalf: 6, points: POINTS, desert: true };
  const t0 = new Track(base);
  const sAt = (x, y) => t0.closest(x, y).s;
  const jump = { ...JUMP, s: Math.round(sAt(...GAP_AT)) };
  // 가드레일 구멍 (왼쪽 = 0: 서쪽으로 갈 때 남쪽): 강바닥 두 끝
  const H = DESERT.railHole;
  const railGaps = [DESERT.wash.a, DESERT.wash.b].map(([x, y]) => { const s = sAt(x, y); return { side: 0, s0: s - H / 2, s1: s + H / 2 }; });
  _def = { ...base, jump, railGaps, terrain: { base: desertBase, kindOf: desertKind, cell: 5, margin: 420, reach: 40 } };
  return _def;
}

// 소품 자리 (Tripo 모델 · 없으면 임시 모양): { kind, x, y, s(크기), r(돌림) } — 길·가드레일·점프 틈을 비켜서
// kind: butte 뷰트(큰 바위산) · hoodoo 바위 기둥 · rocks 바위 더미 · saguaro 사와로 선인장 · shrub 마른 덤불
export function desertProps(track, roadDistAt, heightAt) {
  const out = [];
  let seed = 9173;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const [cx, cy] = [-60, 90];
  const ok = (x, y, clear) => roadDistAt(x, y) > clear && washDist(x, y) > DESERT.wash.half + 3;
  const put = (kind, n, R, clear, sMin, sMax, where) => {
    for (let k = 0, tries = 0; k < n && tries < n * 40; tries++) {
      const x = cx + (rnd() * 2 - 1) * R * 1.7, y = cy + (rnd() * 2 - 1) * R;
      if (!where(x, y) || !ok(x, y, clear)) continue;
      out.push({ kind, x, y, s: sMin + (sMax - sMin) * rnd(), r: rnd() * Math.PI * 2 });
      k++;
    }
  };
  const onFloor = (x, y) => heightAt(x, y) < DESERT.floor + 3;
  const onTop = (x, y) => heightAt(x, y) > DESERT.rim - 4;
  // 큰 뷰트: 절벽 위 멀찍이 (길에서 70m 넘게)
  put('butte', 9, 900, 70, 0.8, 1.5, (x, y) => onTop(x, y) && Math.abs(y - 90) > 260);
  put('mesa', 7, 750, 45, 0.8, 1.3, (x, y) => onFloor(x, y) && Math.max(heightAt(x, y + 55), heightAt(x, y - 55)) > DESERT.floor + 15); // 바닥, 벽 가까이
  put('hoodoo', 26, 750, 14, 0.7, 1.3, (x, y) => onFloor(x, y) || onTop(x, y));
  put('rocks', 60, 700, 9, 0.6, 1.4, () => true);
  put('saguaro', 70, 700, 8, 0.8, 1.25, (x, y) => onFloor(x, y) || onTop(x, y));
  put('shrub', 160, 650, 7.5, 0.6, 1.3, () => true);
  return out;
}

// 소품 크기 (m, 키) — Tripo 모델을 이 키로 맞춤. 충돌 반지름(키 대비)도
export const PROP_SIZE = {
  butte: { h: 70, r: 0.42, solid: true },
  hoodoo: { h: 16, r: 0.18, solid: true },
  mesa: { h: 30, r: 0.32, solid: true }, // 절벽 조각 + 무너진 돌 비탈 (바닥 벽 가까이)
  rocks: { h: 3.2, r: 0.7, solid: true },
  saguaro: { h: 9, r: 0.06, solid: true },
  shrub: { h: 1.2, r: 0, solid: false },
};
