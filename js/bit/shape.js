// 8비트 (v0.163) 모양: 옛날 게임 화면 속 도트 자동차를 네모(복셀)로 쌓은 것. 네모 한 변 S = 12.5cm 하나로 통일 (차·바퀴·운전자 모두 같은 크기 — 도트 그림은 점 크기가 다 같아야 그럴듯함)
//   자리: i 왼 → 오 (0~15) · j 아래 → 위 · k 앞 → 뒤 (0~35). 모델 좌표(오른쪽 +x · 위 +y · 앞 −z)로는 at(i, j, k)
//   사용자 주문: 복셀 · 그럴듯하게 · 옛날 게임 느낌 (오락실·동전 요소 없음)
export const S = 0.125, NI = 16, NJ = 11, NK = 36;
export const at = (i, j, k) => [(i - (NI - 1) / 2) * S, (j + 0.5) * S, (k - (NK - 1) / 2) * S];
export const idx = (i, j, k) => i + NI * (j + NJ * k);
export const WHEEL = { k: [8, 28], j: 2, r: 2, w: 2 }; // 앞·뒤 바퀴 가운데 칸 · 5×5칸 · 두께 2칸

// 색 (선형 RGB). 차 색은 네 단계로: 밝음 · 보통 · 그늘 · 짙은 그늘
export const C = { hi: 1, base: 2, lo: 3, dk: 4, black: 5, coal: 6, grey: 7, silver: 8, white: 9, glass: 10, glassB: 11, glassC: 12, head: 13, tail: 14, tailB: 15, amber: 16, yellow: 17, seat: 18, gut: 19, gutB: 20, visor: 21, pipe: 22 };
const FIX = { 5: [0.012, 0.012, 0.016], 6: [0.035, 0.036, 0.045], 7: [0.14, 0.145, 0.16], 8: [0.5, 0.52, 0.56], 9: [0.56, 0.56, 0.53], 10: [0.016, 0.03, 0.085], 11: [0.04, 0.14, 0.36], 12: [0.3, 0.72, 0.92], 13: [1, 0.93, 0.66], 14: [0.17, 0.002, 0.005], 15: [0.36, 0.005, 0.008], 16: [0.95, 0.3, 0.02], 17: [0.95, 0.66, 0.05], 18: [0.17, 0.055, 0.03], 19: [0.028, 0.03, 0.042], 20: [0.075, 0.08, 0.105], 21: [0.02, 0.028, 0.05], 22: [0.3, 0.31, 0.34] };
export const GLOW = { 13: 1, 14: 2, 15: 2 }; // 1 앞등 · 2 뒷등
// 차 색 네 단계: 밝은 쪽은 노랑으로, 그늘은 보라로 색을 조금씩 틀어 줌 (도트 그림에서 쓰는 법 — 흰색·검정만 섞으면 칙칙하거나 분홍이 됨)
export function palette(base) { // base: 선형 RGB [r, g, b]
  const P = { ...FIX }, g = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), G = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), [r, e, b] = base.map(g);
  const mx = Math.max(r, e, b), mn = Math.min(r, e, b), l = (mx + mn) / 2, d = mx - mn, sat = d < 1e-4 ? 0 : d / (1 - Math.abs(2 * l - 1)), hue = d < 1e-4 ? 220 : 60 * (mx === r ? ((e - b) / d + 6) % 6 : mx === e ? (b - r) / d + 2 : (r - e) / d + 4);
  const tone = (to, k, s2, l2) => { const h = (hue + (((to - hue + 540) % 360) - 180) * k + 360) % 360, c = (1 - Math.abs(2 * l2 - 1)) * Math.min(1, s2), x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l2 - c / 2, q = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6]; return q.map((v) => G(v + m)); };
  const grey = sat < 0.2, dark = grey && l < 0.25, pale = grey && l > 0.7, S1 = grey ? 0.1 : Math.min(1, sat * 1.06 + 0.05), L = dark ? 0.17 : l;
  P[1] = pale ? tone(60, 0, 0.1, 0.97) : tone(52, 0.15, S1 * 0.94, dark ? 0.3 : Math.min(0.72, L + 0.14)); P[2] = pale ? tone(60, 0, 0.1, 0.88) : tone(52, 0.04, S1, L + (dark ? 0 : 0.02));
  P[3] = pale ? tone(222, 1, 0.22, 0.7) : tone(268, 0.1, S1, dark ? 0.105 : L * 0.68); P[4] = pale ? tone(228, 1, 0.25, 0.46) : tone(268, 0.2, S1 * 0.95, dark ? 0.06 : L * 0.42);
  return P;
}

// ---------- 차 한 대 쌓기 ----------
export function buildShape() {
  const V = new Uint8Array(NI * NJ * NK), put = (i, j, k, c) => { if (i >= 0 && i < NI && j >= 0 && j < NJ && k >= 0 && k < NK) V[idx(i, j, k)] = c; }, get = (i, j, k) => (i >= 0 && i < NI && j >= 0 && j < NJ && k >= 0 && k < NK ? V[idx(i, j, k)] : 0);
  const both = (i, j, k, c) => { put(i, j, k, c); put(NI - 1 - i, j, k, c); };
  // 높이 (이 칸 밑까지): 앞뒤 바퀴 위는 불룩하고 문은 한 칸 낮게 · 가운데(보닛·엔진 덮개)는 옆보다 낮게
  const side = (k) => (k < 1 ? 3 : k < 4 ? 4 : k < 5 ? 5 : k < 13 ? 6 : k < 21 ? 5 : k < 23 ? 6 : k < 32 ? 7 : 6), mid = (k) => (k < 3 ? 3 : k < 12 ? 4 : k < 14 ? 5 : 6);
  // 1) 몸통을 꽉 채움 (속은 짙은 부품 색 — 겉 네모가 떨어지면 보임)
  for (let k = 0; k < NK; k++) for (let i = 0; i < NI; i++) {
    const e = Math.min(i, NI - 1 - i), top = e < 3 ? side(k) : mid(k), cut = (k === 0 || k === NK - 1) && e === 0; // 앞뒤 모서리는 한 칸 깎음
    for (let j = 1; j < top; j++) if (!cut) put(i, j, k, (i * 7 + j * 5 + k * 3) % 11 === 0 ? C.gutB : C.gut);
  }
  // 2) 바퀴 집: 바깥 두 칸을 파냄 · 그 안쪽은 검정
  for (const kc of WHEEL.k) for (let dk = -3; dk <= 3; dk++) for (let j = 0; j <= 4; j++) {
    if (Math.abs(dk) === 3 && j === 4) continue;
    for (const e of [0, 1]) both(e, j, kc + dk, 0); if (get(2, j, kc + dk)) both(2, j, kc + dk, C.black);
  }
  // 3) 실내: 지붕 없음
  for (let k = 15; k <= 22; k++) for (let i = 2; i <= 13; i++) { for (let j = 3; j < 7; j++) put(i, j, k, 0); put(i, 2, k, C.coal); }
  for (const s of [3, 9]) { for (let i = s; i < s + 4; i++) { for (let k = 18; k <= 21; k++) put(i, 3, k, C.seat); for (let j = 4; j <= 6; j++) put(i, j, 22, C.seat); } put(s, 6, 22, 0); put(s + 3, 6, 22, 0); for (let j = 3; j <= 4; j++) { put(s, j, 21, C.seat); put(s + 3, j, 21, C.seat); } }
  for (let i = 2; i <= 13; i++) { put(i, 5, 14, C.black); put(i, 4, 15, C.coal); put(i, 3, 15, C.black); } // 계기판
  put(10, 5, 15, C.glassC); put(11, 5, 15, C.amber); // 계기판 불빛 두 점
  // 4) 겉 칠 (네모 하나 = 색 하나). 위를 보는 가장자리 줄은 밝게, 옆은 아래로 갈수록 어둡게, 사이 한 줄만 바둑판
  const open = (i, j, k) => !get(i, j, k), shell = [];
  for (let k = 0; k < NK; k++) for (let j = 1; j < NJ; j++) for (let i = 0; i < NI; i++) { const c = get(i, j, k); if ((c === C.gut || c === C.gutB) && (open(i + 1, j, k) || open(i - 1, j, k) || open(i, j + 1, k) || open(i, j - 1, k) || open(i, j, k + 1) || open(i, j, k - 1))) shell.push([i, j, k]); }
  for (const [i, j, k] of shell) {
    const up = open(i, j + 1, k), e = Math.min(i, NI - 1 - i), ch = (i + j + k) & 1; let c;
    if (j === 1) c = C.black;
    else if (up) { const lip = open(i, j, k - 1), out = e < 3 && (e === 0 || (open(i + 1, j, k) || open(i - 1, j, k))); c = lip || out ? C.hi : k >= 32 && !ch ? C.lo : C.base; if (k < 3 && !lip) c = ch ? C.hi : C.base; } // 앞 끝은 밝게 디더
    else c = j === 2 ? C.dk : j === 3 ? (ch ? C.lo : C.base) : C.base;
    if (!up && k === NK - 1) c = j === 2 ? C.lo : C.base; put(i, j, k, c);
  }
  // 5) 앞유리: 뒤로 눕는 두 줄 + 검은 테
  for (let i = 1; i <= 14; i++) { const f = i === 1 || i === 14; put(i, 5, 13, f ? C.black : C.glass); put(i, 6, 14, f ? C.black : C.glass); put(i, 7, 15, f ? C.black : C.coal); if (f) put(i, 7, 14, C.black); }
  for (const [i, j, k, c] of [[3, 5, 13, C.glassB], [4, 5, 13, C.glassC], [4, 6, 14, C.glassB], [5, 6, 14, C.glassC], [6, 6, 14, C.glassB], [10, 5, 13, C.glassB], [11, 6, 14, C.glassB]]) put(i, j, k, c); // 비스듬한 반짝임
  // 6) 앞: 낮은 코, 검은 공기 구멍, 깜빡이, 튀어나온 앞등
  for (let i = 4; i <= 11; i++) put(i, 1, 0, C.black); for (let i = 4; i <= 11; i++) put(i, 2, 0, i === 4 || i === 11 ? C.black : (i & 1) ? C.coal : C.black);
  both(1, 2, 0, C.amber); both(2, 2, 0, C.white); both(3, 2, 0, C.white);
  for (const i of [0, 1, 2]) { both(i, 4, 2, 0); both(i, 4, 3, i ? C.head : C.lo); both(i, 4, 4, i ? C.hi : C.base); } // 앞등 상자
  // 보닛: 흰 판에 검은 8 (8비트)
  for (let k = 4; k <= 10; k++) for (let i = 5; i <= 10; i++) { const cn = (k === 4 || k === 10) && (i === 5 || i === 10); put(i, 3, k, cn ? C.base : C.white); }
  ['.##.', '#..#', '.##.', '#..#', '.##.'].forEach((r, n) => [...r].forEach((ch, m) => { if (ch === '#') put(6 + m, 3, 5 + n, C.coal); }));
  for (const i of [5, 6, 9, 10]) put(i, 4, 12, C.black); // 앞유리 밑 공기 구멍
  // 7) 옆: 흰 줄 (앞바퀴 뒤 낮은 데서 뒤로 가며 한 칸씩 올라감) · 문 금 · 공기 흡입구 · 거울
  for (let k = 12; k <= 24; k++) { const j = k < 17 ? 2 : k < 21 ? 3 : 4; if (get(0, j, k)) both(0, j, k, C.white); }
  for (let j = 2; j <= 4; j++) for (const k of [13, 21]) if (get(0, j, k) && get(0, j, k) !== C.white) both(0, j, k, C.dk);
  for (const j of [2, 3]) for (const k of [22, 23]) { both(0, j, k, 0); both(1, j, k, C.black); }
  both(0, 5, 14, C.black); both(0, 6, 14, C.base); both(0, 6, 15, C.lo);
  // 8) 뒤: 머리 받침 혹 두 개 → 검은 환기 살 → 날개
  for (const s of [3, 9]) for (let i = s; i < s + 4; i++) { const c = i === s || i === s + 3; if (!c) put(i, 7, 23, C.hi); put(i, 6, 23, c ? C.lo : C.base); put(i, 6, 24, c ? C.base : C.hi); if (!c) put(i, 6, 25, C.base); }
  for (let k = 26; k <= 31; k++) for (let i = 4; i <= 11; i++) { put(i, 5, k, (k & 1) ? C.coal : 0); if (!(k & 1)) put(i, 4, k, C.black); }
  for (const j of [6, 7]) both(2, j, 34, C.black); both(2, 6, 33, C.black);
  for (let i = 0; i < NI; i++) { const t = i === 0 || i === NI - 1; put(i, 8, 33, t ? C.base : C.hi); put(i, 8, 34, C.base); put(i, 8, 35, t ? C.base : C.white); } for (const k of [33, 34, 35]) both(0, 7, k, k === 35 ? C.lo : C.base);
  // 뒤 얼굴: 검은 판에 네모 뒷등 둘씩, 번호판, 배기구
  for (let i = 1; i < NI - 1; i++) for (const j of [3, 4]) put(i, j, 35, C.black);
  for (const i of [1, 2, 4, 5]) { both(i, 4, 35, C.tailB); both(i, 3, 35, C.tail); }
  for (let i = 1; i < NI - 1; i++) { put(i, 5, 35, C.hi); put(i, 2, 35, i >= 6 && i <= 9 ? C.white : C.lo); put(i, 1, 35, C.black); } for (const i of [6, 9]) put(i, 1, 35, C.pipe);
  put(7, 3, 35, C.coal); put(8, 3, 35, C.coal);
  // 뒤 아래 모서리를 계단으로 깎음: 뒤에서도 바퀴가 보이게 (게임에선 늘 뒤를 봄)
  for (let k = 31; k < NK; k++) { for (const e of [0, 1]) for (const j of [1, 2]) both(e, j, k, 0); both(2, 1, k, 0); both(0, 3, k, 0); } for (let k = 32; k < NK; k++) both(2, 2, k, C.black);
  // 안 떨어지는 네모 (뼈대): 바닥판 · 실내 · 계기판 — 이게 남아 있어야 많이 부서져도 탈 수 있는 차로 보임
  const keep = new Uint8Array(V.length);
  for (let k = 3; k <= 33; k++) for (let i = 3; i <= 12; i++) for (let j = 1; j <= 2; j++) if (get(i, j, k)) keep[idx(i, j, k)] = 1;
  for (let k = 14; k <= 22; k++) for (let i = 2; i <= 13; i++) for (let j = 2; j <= 6; j++) if (get(i, j, k)) keep[idx(i, j, k)] = 1;
  return { V, keep };
}

// 운전자: 헬멧 · 몸 · 팔 (같은 네모). 머리는 따로 — 핸들 쪽으로 한 칸씩 고개를 돌림
export function buildDriver() {
  const body = [], head = [];
  for (let i = 3; i <= 6; i++) for (let j = 4; j <= 6; j++) for (const k of [19, 20, 21]) { if (j === 6 && k === 21) continue; body.push([i, j, k, i === 3 || i === 6 ? C.lo : j === 5 && k === 19 ? C.white : C.base]); }
  for (const i of [3, 6]) { body.push([i, 5, 18, C.base], [i, 5, 17, C.lo], [i, 5, 16, C.black]); } body.push([4, 5, 16, C.coal], [5, 5, 16, C.coal]); // 팔 · 핸들
  for (let i = 3; i <= 6; i++) for (let j = 7; j <= 9; j++) for (let k = 18; k <= 21; k++) {
    const c = (i === 3 || i === 6 ? 1 : 0) + (k === 18 || k === 21 ? 1 : 0); if (j === 9 && c === 2) continue;
    const mid2 = i === 4 || i === 5; head.push([i, j, k, j === 8 && (k === 18 || (k === 19 && !mid2)) ? (i === 4 && k === 18 ? C.glassC : C.visor) : mid2 && (j === 9 || k === 21) ? C.white : j === 9 ? C.hi : j === 7 ? C.lo : C.base]);
  }
  return { body, head, pivot: [4.5, 7, 19.5] };
}

// 바퀴 5×5×2칸: 도는 모습은 그림 두 장을 번갈아 (옛날 게임처럼 — 진짜로 돌리면 네모가 비뚤어짐)
export function buildWheel(frame) {
  const out = [];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    if (Math.abs(a) === 2 && Math.abs(b) === 2) continue;
    const r = Math.max(Math.abs(a), Math.abs(b)), plus = a === 0 || b === 0, hub = r < 2;
    const c = !hub ? (((a + b) & 1) !== frame ? C.coal : C.black) : a === 0 && b === 0 ? C.grey : plus === !!frame ? C.silver : C.coal;
    out.push([0, b, a, c], [1, b, a, C.black]); // [바깥에서 몇 번째, 위아래, 앞뒤, 색]
  }
  return out;
}
