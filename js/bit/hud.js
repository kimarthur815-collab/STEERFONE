// 8비트 화면 (v0.163 사용자 "그리고 UI도 좀 도트 스럽게 만들어주고"): 이 차를 타면(관전하면) 속도판·순위표·게이지·안내가 도트 글꼴과 네모 테두리로 (모양은 css/bit.css, body.bitui)
//   도트 글꼴은 글꼴 한 칸이 화면 점 몇 개로 딱 떨어져야 또렷함 → 화면 크기·배율마다 가장 가까운 크기를 골라 넣음 (--t 글자, --p 글꼴 한 칸, --n1~4 굵은 숫자)
//   내구도 그림은 실제로 남은 네모를 위에서 본 그림 — 떨어진 자리는 그림에서도 빔
import { NI, NJ, NK, idx } from './shape.js';

const FONTS = [['Galmuri11', 12], ['Galmuri9', 10], ['Galmuri14', 15]];
const ui = { on: false, key: '' };
function fit(el, s, T, N) { // s: 이 판에 걸린 확대율 · T 보통 글자 크기(rem) · N 굵은 숫자 크기들(rem)
  const d = window.devicePixelRatio || 1, r = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, want = T * r * s * d; let best = null;
  for (const [f, e] of FONTS) { const n = Math.max(1, Math.round(want / e)), c = Math.abs(Math.log((n * e) / want)); if (!best || c < best.c) best = { c, f, px: (n * e) / (s * d), p: n / (s * d) }; }
  el.style.setProperty('--tf', `'${best.f}'`); el.style.setProperty('--t', `${best.px.toFixed(3)}px`); el.style.setProperty('--p', `${best.p.toFixed(3)}px`);
  N.forEach((v, i) => { const n = Math.max(1, Math.round((v * r * s * d) / 12 + (i ? 0 : 0.35))); el.style.setProperty(`--n${i + 1}`, `${((n * 12) / (s * d)).toFixed(3)}px`); });
}
const scaleOf = (el) => { const m = new DOMMatrixReadOnly(getComputedStyle(el).transform); return (Math.hypot(m.a, m.b) || 1) * (parseFloat(getComputedStyle(el).zoom) || 1); };
// on: 도트 화면 켬. 프레임마다 불러도 됨 (바뀔 때만 일함)
export function bitUi(on) {
  const key = on ? `${innerWidth}x${innerHeight}x${devicePixelRatio}${document.body.className.replace(/\bbit\w*/g, '')}` : '';
  if (on) { // 알림은 속도판 바로 위에 (드리프트 판이 뜨면 그만큼 더 위로)
    const b = document.getElementById('rb'), f = [...document.querySelectorAll('#rb #drift, #rb #hbLamp')].some((e) => !e.hidden) ? 1 : 0; if (b && (f !== ui.fx || key !== ui.key)) { ui.fx = f; requestAnimationFrame(() => { const q = b.getBoundingClientRect(); document.body.style.setProperty('--rbH', `${Math.round(q.height)}px`); document.body.style.setProperty('--rbW', `${Math.round(q.width)}px`); }); }
  }
  if (on === ui.on && key === ui.key) return; ui.on = on; ui.key = key; document.body.classList.toggle('bitui', on);
  for (const id of ['mmap', 'mmap2']) { const c = document.getElementById(id); if (c) { const w = on ? 224 : 512; if (c.width !== w) { c.width = w; c.height = (w * 9) / 16; } } }
  if (!on) return; const N = [0.8, 1.5, 2.6, 4.6];
  fit(document.documentElement, 1, 0.82, [0.82, 1.6, 2.6, 3.6]);
  for (const sel of ['#rb', '#rb2', '#raceHud', '#freeHud', '#p2Tag']) { const el = document.querySelector(sel); if (el) fit(el, scaleOf(el), sel.startsWith('#rb') ? 1.0 : 1.02, N); }
}

// 남은 네모를 위에서 본 그림: 칸마다 맨 위 네모의 색 (빠진 자리는 속이 보이거나 빔)
const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
export function drawBitCar(cv, car, dead) {
  if (!car) return; const L = car.look, key = `${L.serial}|${car.lv && car.lv.base}|${dead ? 1 : 0}`; if (cv._k === key) return; cv._k = key;
  const K = car.kit, W = NI + 2, H = NK + 2; if (cv.width !== W) { cv.width = W; cv.height = H; } const g = cv._g || (cv._g = cv.getContext('2d')), im = g.createImageData(W, H), P = car.pal;
  for (let k = 0; k < NK; k++) for (let i = 0; i < NI; i++) {
    let c = 0, j = NJ - 1; for (; j >= 0 && !c; j--) { const q = idx(i, j, k); c = K.head.V[q] || K.body.V[q] || (L.lost[q] ? 0 : K.V[q]); } if (!c) continue;
    const o = ((k + 1) * W + i + 1) * 4, h = 0.72 + 0.05 * Math.min(6, j + 1), p = P[c]; im.data[o] = srgb(p[0] * h); im.data[o + 1] = srgb(p[1] * h); im.data[o + 2] = srgb(p[2] * h); im.data[o + 3] = 255; // (높은 칸일수록 조금 밝게)
  }
  const A = (x, y) => x >= 0 && y >= 0 && x < W && y < H && im.data[(y * W + x) * 4 + 3] === 255, edge = []; // 한 칸 테두리
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!A(x, y) && (A(x + 1, y) || A(x - 1, y) || A(x, y + 1) || A(x, y - 1))) edge.push((y * W + x) * 4);
  for (const o of edge) { im.data[o] = im.data[o + 1] = 150; im.data[o + 2] = 170; im.data[o + 3] = 254; } g.putImageData(im, 0, 0);
}
