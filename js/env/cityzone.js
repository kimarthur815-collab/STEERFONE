// 도시 맵의 구역: 코스를 따라 색·네온·공기·난간 무늬가 바뀜 (2026-12-22 사용자 "네온이랑 맵이 약간 너무 단조로워"). 전부 임시값. 순수 JS + 셰이더 글자
import { HUE, sm } from './citygeo.js';

const { blue, cyan, violet, pink, red, orange, gold, green, teal, white } = HUE;
// s 시작하는 코스 자리 m · led 건물 네온 짝 [첫 색, 둘째 색] · wall 난간과 노면 빛 [첫 색, 둘째 색] · air 밤공기 [지평선 둘, 하늘 꼭대기] · lamp 가로등 (1 흰빛, 2 따뜻한 빛)
//   media 벽 전체가 화면인 건물 몫 · love 잘 서는 건물 모양 · art 그림 네온 · ads 전광판 그림 · cap 둘레 비침을 찍는 자리 [s, 위로 m] · sun 탈것을 비추는 큰 빛 [색, 세기]
export const ZONES = [
  { id: 'main', s: 0, led: [[cyan, white], [blue, gold], [white, blue], [cyan, blue], [gold, cyan]], wall: [[0.08, 0.40, 1], [1, 0.90, 0.98]], air: [[0.014, 0.062, 0.235], [0.045, 0.045, 0.225], [0.004, 0.008, 0.034]], lamp: 1,
    media: 0.55, love: ['drum', 'stack', 'flag', 'tubes', 'brace'], art: ['a_robot', 'a_bolt', 'a_crown', 'a_moon'], ads: [0, 4, 5, 7, 9], cap: [60, 4], sun: [[0.80, 0.86, 1.2], 1.5] },
  { id: 'market', s: 505, led: [[red, gold], [orange, red], [red, teal], [gold, pink], [orange, gold], [pink, red]], wall: [[1, 0.13, 0.05], [1, 0.60, 0.16]], air: [[0.160, 0.040, 0.040], [0.115, 0.022, 0.095], [0.011, 0.005, 0.018]], lamp: 2,
    media: 0, love: ['corner', 'terrace', 'capsule'], art: ['a_fish', 'a_bowl', 'a_cat', 'a_glass', 'a_fish', 'a_bowl'], ads: [8, 7, 9], cap: [720, 4], sun: [[1.15, 0.78, 0.72], 1.45] },
  { id: 'climb', s: 925, led: [[pink, violet], [violet, pink], [pink, white], [violet, blue], [pink, blue]], wall: [[1, 0.07, 0.60], [0.40, 0.11, 1]], air: [[0.085, 0.020, 0.215], [0.185, 0.028, 0.180], [0.008, 0.004, 0.030]], lamp: 1,
    media: 0.3, love: ['pine', 'crystal', 'twist', 'moons'], art: ['a_heart', 'a_moon', 'a_flower'], ads: [1, 3, 2, 4], cap: [1120, 5], sun: [[1.05, 0.72, 1.15], 1.45] },
  { id: 'deck', s: 1285, led: [[cyan, blue], [blue, violet], [cyan, white], [blue, pink], [violet, cyan]], wall: [[0.05, 0.50, 1], [1, 0.14, 0.66]], air: [[0.013, 0.070, 0.235], [0.075, 0.036, 0.235], [0.003, 0.008, 0.036]], lamp: 1,
    media: 0.18, love: ['sail', 'gate', 'lobes', 'needle'], art: ['a_wave', 'a_bolt', 'a_moon'], ads: [1, 0, 2, 3], cap: [1490, 5], sun: [[0.80, 0.82, 1.25], 1.5] },
  { id: 'dusk', s: 1690, led: [[orange, pink], [gold, orange], [pink, gold], [orange, violet], [red, orange]], wall: [[1, 0.36, 0.05], [1, 0.07, 0.42]], air: [[0.215, 0.072, 0.030], [0.160, 0.030, 0.105], [0.012, 0.007, 0.024]], lamp: 2,
    media: 0.25, love: ['dancer', 'saucer', 'terrace', 'vault'], art: ['a_palm', 'a_wave', 'a_glass', 'a_palm'], ads: [6, 0, 6, 9], cap: [1800, 5], sun: [[1.25, 0.82, 0.66], 1.5] },
  { id: 'tunnel', s: 1911, led: [[violet, pink], [blue, violet]], wall: [[0.36, 0.20, 1], [1, 0.90, 0.98]], air: [[0.040, 0.030, 0.190], [0.110, 0.030, 0.200], [0.005, 0.006, 0.026]], lamp: 1,
    media: 0, love: ['vault', 'terrace'], art: [], ads: [6, 4], cap: [2046, 3.4], sun: [[0.60, 0.60, 1.35], 1.3] },
  { id: 'exit', s: 2183, led: [[green, teal], [teal, gold], [green, gold], [teal, white], [gold, green]], wall: [[0.05, 1, 0.46], [0.06, 0.70, 1]], air: [[0.010, 0.078, 0.066], [0.018, 0.046, 0.135], [0.003, 0.009, 0.022]], lamp: 1,
    media: 0.12, love: ['terrace', 'vault', 'capsule', 'pine'], art: ['a_flower', 'a_cat', 'a_fish', 'a_heart'], ads: [8, 4, 7], cap: [2340, 4], sun: [[0.78, 1.0, 0.92], 1.4] },
];
export const LAP = 2492; // 코스 길이 (시험에서 확인)
export const zoneAt = (s) => { s = ((s % LAP) + LAP) % LAP; let k = 0; while (k + 1 < ZONES.length && s >= ZONES[k + 1].s) k++; return k; };
// 코스 자리 s의 밤공기 [지평선, 지평선, 꼭대기]: 경계 앞뒤 70m에 걸쳐 섞음
const _A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
export function airAt(s, out = _A) {
  s = ((s % LAP) + LAP) % LAP; const k = zoneAt(s), n = ZONES.length, z = ZONES[k], end = k + 1 < n ? ZONES[k + 1].s : LAP, R = 70, near = s - z.s < end - s, o = ZONES[near ? (k + n - 1) % n : (k + 1) % n], d = near ? s - z.s : end - s, t = 0.5 + 0.5 * sm(0, R, d);
  for (let i = 0; i < 3; i++) for (let c = 0; c < 3; c++) out[i][c] = o.air[i][c] + (z.air[i][c] - o.air[i][c]) * t; return out;
}
// 모든 재질이 같이 보는 밤공기 값(three Vector3 셋)을 s 자리 색으로 k만큼 다가가게
export function airTo(AIR, s, k = 1) { const a = airAt(s); AIR.value.forEach((v, i) => { v.x += (a[i][0] - v.x) * k; v.y += (a[i][1] - v.y) * k; v.z += (a[i][2] - v.z) * k; }); }

const f = (x) => { const t = (+x).toFixed(3); return t; }, v3 = (c) => `vec3(${c.map(f).join(',')})`, Z8 = [...ZONES, { ...ZONES[0], s: LAP - 12 }];
// 셰이더에서 s → 구역 번호·두 색 (경계 12m에 걸쳐 섞음)
export const ZONE_GLSL = /* glsl */ `
const float ZS[8] = float[8](${Z8.map((z) => f(z.s)).join(',')});
const vec3 ZA[8] = vec3[8](${Z8.map((z) => v3(z.wall[0])).join(',')});
const vec3 ZB[8] = vec3[8](${Z8.map((z) => v3(z.wall[1])).join(',')});
int zoneI(float s) { int k = 0; for (int i = 1; i < 8; i++) if (s >= ZS[i]) k = i; return k == 7 ? 0 : k; }
vec3 zoneA(float s) { vec3 c = ZA[0]; for (int i = 1; i < 8; i++) c = mix(c, ZA[i], smoothstep(-12., 12., s - ZS[i])); return c; }
vec3 zoneB(float s) { vec3 c = ZB[0]; for (int i = 1; i < 8; i++) c = mix(c, ZB[i], smoothstep(-12., 12., s - ZS[i])); return c; }
// 터널: 들어가는 주황에서 분홍·보라·파랑·하늘을 지나 나가는 초록까지 (k 0~1)
vec3 tunCol(float k) { k = clamp(k, 0., 1.) * 5.; vec3 c = mix(vec3(1., .34, .05), vec3(1., .06, .50), smoothstep(0., 1., k)); c = mix(c, vec3(.46, .08, 1.), smoothstep(1., 2., k)); c = mix(c, vec3(.05, .28, 1.), smoothstep(2., 3., k)); c = mix(c, vec3(.03, .75, 1.), smoothstep(3., 4., k)); return mix(c, vec3(.05, 1., .46), smoothstep(4., 5., k)); }
`;
