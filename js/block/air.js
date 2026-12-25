// 네모 세상: 스테이지마다 빛과 하늘 (한 바퀴 = 하루). 색은 화면에 보이는 색 그대로 (0xRRGGBB) — 순수 JS. 전부 임시값
//   sun 해가 비치는 색·세기 · el·az 해가 있는 쪽 (높이°, 동쪽 0 · 북쪽 90) · sky 위에서 고이는 빛 · gnd 아래·옆에서 도는 빛 · fog 먼 데 색·짙기 (1/m) · fogS 해 쪽 먼 데 색
//   dome 하늘 띠 [지평선, 낮은 데, 가운데, 꼭대기] · disc 해·달 [색, 반지름°, 줄무늬] · star 별 · aur 오로라 · cloud 구름 [햇빛, 그늘] · em 창문·네온이 빛나는 정도 · lamp 앞등 · car 탈것을 비추는 [해 세기, 둘레 빛]
import { BLOCK, smooth, stageAt } from '../block.js';

const L = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const Z = [
  { id: 'grass', sun: [0xfff0cf, 0.86], el: 47, az: 222, sky: [0xbcdcff, 0.5], gnd: [0x9fc08a, 0.3], fog: [0xc4ecff, 1 / 900], fogS: 0xd8f3ff, dome: [0xd2f4ff, 0x9adcff, 0x4fa8f8, 0x2a72e0], disc: [0xfffbe0, 4.2, 0], star: 0, aur: 0, cloud: [0xffffff, 0xbfdcf6], em: 0, lamp: 0, car: [3.1, 0.5] },
  { id: 'desert', sun: [0xffe6ad, 0.95], el: 52, az: 205, sky: [0xc8dcf0, 0.42], gnd: [0xe0b070, 0.36], fog: [0xffe2ac, 1 / 780], fogS: 0xffedc4, dome: [0xffe7b0, 0xf8d59a, 0x6fc4e8, 0x2f8fd8], disc: [0xfffff0, 5, 0], star: 0, aur: 0, cloud: [0xfffaf0, 0xf0d0a0], em: 0, lamp: 0, car: [3.3, 0.55] },
  { id: 'sea', sun: [0xffb070, 1.25], el: 12, az: 164, sky: [0xe0a8d8, 0.62], gnd: [0xe08a80, 0.46], fog: [0xf28f86, 1 / 950], fogS: 0xffbb68, dome: [0xffc268, 0xff866c, 0xb8529c, 0x46348f], disc: [0xfff07a, 10.5, 1], star: 0.12, aur: 0, cloud: [0xffb070, 0xa8509c], em: 0.5, lamp: 0.25, car: [2.9, 0.62] },
  { id: 'snow', sun: [0xdbe6ff, 0.62], el: 40, az: 255, sky: [0x9db4ff, 0.74], gnd: [0x7886d6, 0.44], fog: [0x8ea4ea, 1 / 620], fogS: 0xb8b4f0, dome: [0xb4b8f4, 0x7484d8, 0x36489c, 0x141c56], disc: [0xf4f8ff, 6.5, 2], star: 0.7, aur: 1, cloud: [0xaab8f0, 0x5868b8], em: 1, lamp: 0.8, car: [2.0, 0.6] },
  { id: 'city', sun: [0x9a8cff, 0.32], el: 50, az: 130, sky: [0x6a55d0, 0.5], gnd: [0x7a3aa8, 0.42], fog: [0x5a2490, 1 / 520], fogS: 0xa8389c, dome: [0xc43c9c, 0x6a2a98, 0x2a1660, 0x0c0a2c], disc: [0xfff4d8, 5, 2], star: 1, aur: 0, cloud: [0x6a3aa0, 0x32185e], em: 1.6, lamp: 1, car: [1.5, 0.85] },
];
const mul = (a, k) => a.map((v) => v * k);
export const AIRS = Z.map((z) => { const a = (z.az * Math.PI) / 180, e = (z.el * Math.PI) / 180; return { id: z.id, sun: mul(L(z.sun[0]), z.sun[1]), dir: [Math.cos(e) * Math.cos(a), Math.sin(e), -Math.cos(e) * Math.sin(a)], sky: mul(L(z.sky[0]), z.sky[1]), gnd: mul(L(z.gnd[0]), z.gnd[1]), fog: L(z.fog[0]), fogK: z.fog[1], fogS: L(z.fogS), d0: L(z.dome[0]), d1: L(z.dome[1]), d2: L(z.dome[2]), d3: L(z.dome[3]), disc: L(z.disc[0]), discR: z.disc[1], bars: z.disc[2] === 1 ? 1 : 0, moon: z.disc[2] === 2 ? 1 : 0, star: z.star, aur: z.aur, cl: L(z.cloud[0]), cd: L(z.cloud[1]), em: z.em, lamp: z.lamp, car: z.car[0], env: z.car[1] }; }); // dir: 화면 좌표 (x 동 · y 위 · z 남)
// 코스 자리 s의 빛: 문을 지나며 R m에 걸쳐 바뀜 (out에 담음)
const R = [-14, 66], KEYS = ['sun', 'dir', 'sky', 'gnd', 'fog', 'fogS', 'd0', 'd1', 'd2', 'd3', 'disc', 'cl', 'cd'], NUM = ['fogK', 'discR', 'bars', 'moon', 'star', 'aur', 'em', 'lamp', 'car', 'env'];
export const copyAir = (a, o = {}) => { for (const k of KEYS) { const v = o[k] || (o[k] = [0, 0, 0]); v[0] = a[k][0]; v[1] = a[k][1]; v[2] = a[k][2]; } for (const k of NUM) o[k] = a[k]; return o; };
export const mixAir = (a, b, t, o = {}) => { for (const k of KEYS) { const v = o[k] || (o[k] = [0, 0, 0]); for (let i = 0; i < 3; i++) v[i] = a[k][i] + (b[k][i] - a[k][i]) * t; } const n = Math.hypot(...o.dir) || 1; for (let i = 0; i < 3; i++) o.dir[i] /= n; for (const k of NUM) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
export function airAt(s, len, o = {}) {
  s = ((s % len) + len) % len; for (let k = 0; k < 5; k++) { let d = s - BLOCK.gates[k]; d -= Math.round(d / len) * len; if (d > R[0] && d < R[1]) { const t = smooth(R[0], R[1], d); mixAir(AIRS[(k + 4) % 5], AIRS[k], t, o); o.from = (k + 4) % 5; o.to = k; o.mix = t; return o; } } copyAir(AIRS[stageAt(s, len)], o); o.from = o.to = stageAt(s, len); o.mix = 0; return o;
}
