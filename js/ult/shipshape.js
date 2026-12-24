// 8비트 필살기 '슈팅 모드'의 전투기 모양: 차와 같은 네모를 쌓은 것 (위에서 내려다보는 그림이라 윗면을 가장 공들임). 순수 JS
//   자리: x 가운데에서 옆으로 몇 칸 (0 ~ 17, 양쪽 같이 놓음) · j 아래 → 위 · k 앞 → 뒤. 색은 차와 같은 색표(js/bit/shape.js C)라 차 색을 그대로 물려받음
import { C, S } from '../bit/shape.js';

export const SHIP = { ni: 35, nj: 9, nk: 37, k: 1.2 }; // 칸 수 · 네모 크기 (차 네모의 몇 배 → 15cm: 날개폭 5.2m · 길이 5.5m)
const M = (SHIP.ni - 1) / 2;
export const shipAt = (i, j, k) => [(i - M) * S * SHIP.k, (j + 0.5) * S * SHIP.k, (k - (SHIP.nk - 1) / 2) * S * SHIP.k];
export const shipIdx = (i, j, k) => i + SHIP.ni * (j + SHIP.nj * k);
export const NOZZLE = shipAt(M + 4, 3, SHIP.nk - 1); // 오른쪽 배기구 (왼쪽은 x를 뒤집음)
export const MUZZLE = shipAt(M + 4, 2, 4); // 오른쪽 총구

export function buildShip() {
  const { ni, nj, nk } = SHIP, V = new Uint8Array(ni * nj * nk), put = (x, j, k, c) => { if (x < 0 || x > M || j < 0 || j >= nj || k < 0 || k >= nk) return; V[shipIdx(M + x, j, k)] = c; V[shipIdx(M - x, j, k)] = c; }, get = (x, j, k) => (x > M || j < 0 || j >= nj || k < 0 || k >= nk ? 0 : V[shipIdx(M + x, j, k)]);
  const box = (x0, x1, j0, j1, k0, k1, c) => { for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let x = x0; x <= x1; x++) put(x, j, k, typeof c === 'function' ? c(x, j, k) : c); };
  // 1) 주 날개: 뒤로 젖혀진 세모. 앞 가장자리는 밝게, 접힌 금은 그늘 색, 바깥쪽에 흰 띠
  for (let x = 3; x <= 16; x++) {
    const a = Math.round(14 + (x - 5) * 0.92), b = Math.round(30 + (x - 5) * 0.28); for (let k = a; k <= b; k++) { const lead = k === a, tail = k >= b - 1; put(x, 2, k, lead ? C.hi : tail ? C.lo : x === 13 || x === 14 ? C.white : x === 8 && k > a + 2 ? C.lo : (k - a === 4 || k === b - 4) && x < 13 ? C.lo : C.base); }
    if (x <= 8) for (let k = a + 2; k <= b - 2; k++) put(x, 1, k, C.dk); if (x <= 6) for (let k = a + 2; k <= b - 3; k++) put(x, 3, k, x === 6 ? C.hi : C.base);
  }
  // 날개 위의 8 (흰 판에 검은 글씨 — 차의 보닛과 같음)
  for (let k = 22; k <= 28; k++) for (let x = 8; x <= 12; x++) { const cn = (k === 22 || k === 28) && (x === 8 || x === 12); if (!cn) put(x, 2, k, C.white); } ['###', '#.#', '###', '#.#', '###'].forEach((r, n) => [...r].forEach((q, m) => { if (q === '#') put(9 + m, 2, 23 + n, C.coal); }));
  // 날개 끝: 앞으로 뻗은 가는 막대와 항법등
  box(16, 16, 2, 2, 19, 33, C.coal); put(16, 2, 18, C.amber); put(16, 3, 24, C.grey); put(16, 3, 25, C.grey); put(16, 3, 33, C.tailB); put(17, 2, 26, C.lo); put(17, 2, 27, C.lo); put(17, 2, 28, C.lo);
  // 2) 동체: 뾰족한 코 → 가운데가 불룩한 등
  box(0, 0, 2, 2, 0, 3, C.grey); box(0, 1, 1, 2, 3, 6, C.white); box(0, 0, 3, 3, 4, 6, C.white); box(0, 1, 1, 3, 6, 9, (x, j) => (j === 1 ? C.lo : x ? C.base : C.hi)); box(0, 2, 1, 3, 9, 32, (x, j, k) => (j === 1 ? C.dk : x === 2 ? (j === 3 ? C.hi : C.base) : C.base)); box(0, 1, 4, 4, 11, 32, (x, j, k) => (x ? C.base : C.hi)); box(0, 0, 5, 5, 19, 30, (x, j, k) => (k === 19 ? C.hi : k % 4 === 0 ? C.lo : C.white));
  for (const k of [12, 18, 25]) for (let x = 0; x <= 2; x++) put(x, x < 2 ? 4 : 3, k, C.lo); // 판 금
  // 조종석
  box(0, 1, 4, 4, 9, 16, C.glass); box(0, 0, 5, 5, 11, 15, C.glassB); put(1, 4, 11, C.glassB); put(1, 4, 12, C.glassC); put(0, 5, 11, C.glassC); put(1, 4, 9, C.black); put(0, 4, 8, C.black); for (const k of [9, 16]) put(1, 4, k, C.coal); put(0, 5, 16, C.coal);
  // 작은 앞날개
  for (let x = 2; x <= 6; x++) { const a = Math.round(7 + (x - 2) * 0.7), b = Math.round(10 + (x - 2) * 0.35); for (let k = a; k <= b; k++) put(x, 2, k, k === a ? C.hi : x === 6 ? C.white : C.base); }
  // 총열 둘 (총알이 나오는 자리: x 4칸)
  box(4, 4, 2, 2, 5, 14, C.grey); put(4, 2, 4, C.black); box(4, 4, 3, 3, 9, 13, C.coal); put(4, 3, 10, C.silver);
  // 3) 엔진 둘: 공기 흡입구 → 몸통 → 배기구 (안쪽은 빛남)
  box(3, 5, 1, 4, 15, 34, (x, j, k) => (j === 1 ? C.dk : j === 4 ? (x === 4 ? C.hi : C.base) : C.base)); box(3, 5, 2, 3, 15, 15, C.black); box(3, 5, 4, 4, 15, 16, C.hi); for (const k of [20, 26]) box(3, 5, 4, 4, k, k, C.lo); box(3, 5, 1, 4, 32, 34, (x, j, k) => (k === 33 ? C.coal : C.silver)); box(3, 5, 4, 4, 22, 24, (x) => (x === 4 ? C.coal : C.base));
  box(3, 5, 2, 3, 35, 35, C.coal); box(4, 4, 2, 3, 35, 35, C.head); box(3, 5, 2, 3, 34, 34, C.head); for (const j of [1, 4]) box(3, 5, j, j, 35, 35, 0);
  // 4) 꼬리 날개: 엔진 바깥에서 비스듬히 선 두 장
  for (let j = 3; j <= 7; j++) { const x = 6 + (j > 5 ? 1 : 0), a = Math.round(26 + (j - 3) * 1.3), b = 34 + (j > 5 ? 1 : 0); for (let k = a; k <= b; k++) put(x, j, k, k === a ? C.hi : j === 7 ? C.white : j === 6 ? C.white : k === b ? C.lo : C.base); } put(7, 7, 35, C.tailB);
  box(0, 0, 4, 5, 31, 34, C.lo); put(0, 3, 33, C.coal); put(0, 3, 34, C.coal); put(1, 3, 33, C.lo); put(2, 3, 33, C.lo); put(1, 2, 33, C.lo); put(2, 2, 33, C.lo);
  // 겉에 보이는 칸 (흩어졌다 모일 때 쓰는 네모)
  const list = [], shell = []; const full = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < ni && j < nj && k < nk && V[shipIdx(i, j, k)] > 0;
  for (let k = 0; k < nk; k++) for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const c = V[shipIdx(i, j, k)]; if (!c) continue; list.push([i, j, k]); if (!full(i + 1, j, k) || !full(i - 1, j, k) || !full(i, j + 1, k) || !full(i, j - 1, k) || !full(i, j, k + 1) || !full(i, j, k - 1)) shell.push([i, j, k, c]); }
  void get; return { V, list, shell };
}
