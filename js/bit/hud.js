// 8비트 화면 (v0.163 사용자 "그리고 UI도 좀 도트 스럽게 만들어주고"): 이 차를 타면(관전하면) 달리는 화면의 글자가 도트 글꼴, 막대가 칸칸이 (모양은 css/bit.css, body.bitui)
//   도트 글꼴은 글꼴 한 칸이 화면 점 몇 개로 딱 떨어져야 또렷함 → 화면 크기·배율마다 가장 가까운 크기를 골라 넣음 (--t 글자, --p 글꼴 한 칸, --n1~4 굵은 숫자)
//   내구도 그림은 실제로 남은 네모를 위에서 본 그림 — 떨어진 자리는 그림에서도 빔
import { NI, NJ, NK, idx } from './shape.js';

const FONTS = [['Galmuri11', 12], ['Galmuri9', 10], ['Galmuri14', 15]];
const ui = { on: false, key: '' };
const hpx = () => { const a = document.getElementById('hud'), q = document.createElement('i'); q.style.cssText = 'position:absolute;width:calc(100 * var(--h));height:0;visibility:hidden'; a.append(q); const w = q.getBoundingClientRect(), v = Math.hypot(w.width, w.height) / 100; q.remove(); return v || 1; }; // 설계 1px (css --h, 2인용은 더 작음)
function fit(T, N) { // T 보통 글자 크기 · N 굵은 숫자 크기들 (설계 px)
  const d = window.devicePixelRatio || 1, r = hpx(), want = T * r * d, st = document.body.style; let best = null;
  for (const [f, e] of FONTS) { const n = Math.max(1, Math.round(want / e)), c = Math.abs(Math.log((n * e) / want)); if (!best || c < best.c) best = { c, f, px: (n * e) / d, p: n / d }; }
  st.setProperty('--tf', `'${best.f}'`); st.setProperty('--t', `${best.px.toFixed(3)}px`); st.setProperty('--p', `${best.p.toFixed(3)}px`);
  N.forEach((v, i) => { const n = Math.max(1, Math.round((v * r * d) / 12)); st.setProperty(`--n${i + 1}`, `${((n * 12) / d).toFixed(3)}px`); });
}
// on: 도트 화면 켬. 프레임마다 불러도 됨 (바뀔 때만 일함)
export function bitUi(on) {
  const key = on ? `${innerWidth}x${innerHeight}x${devicePixelRatio}${document.body.className.replace(/\bbit\w*/g, '')}` : '';
  if (on === ui.on && key === ui.key) return; ui.on = on; ui.key = key; document.body.classList.toggle('bitui', on);
  for (const id of ['mmap', 'mmap2']) { const c = document.getElementById(id), w = on ? 112 : 320; if (c && c.width !== w) { c.width = w; c.height = w * 0.75; } }
  if (on) fit(13.5, [17, 25, document.body.classList.contains('split') ? 34 : 48, document.body.classList.contains('touch') ? 60 : 74]);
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
