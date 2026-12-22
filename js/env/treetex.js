// 잎 텍스처를 캔버스에 직접 그림 (에셋 파일 없이): 해송 솔잎 다발 · 사이프러스 잎 뭉치 · 야자수 잎 띠
// 색은 sRGB. 알파 = 잎이 있는 곳
import { run } from '../steps.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;

let SOFT = false; // 일꾼에서: 그림판을 CPU로만 (그려서 바로 읽어 낼 것이라)
const pen = (c) => c.getContext('2d', SOFT ? { willReadFrequently: true } : undefined);
function canvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// 해송 솔잎 다발: 아래 가운데에서 위로 뻗은 잔가지 + 양옆으로 비스듬히 뻗은 긴 솔잎(두 개씩), 끝은 부채꼴
function pineTuft(g, x0, y0, S, seed) {
  const r = rng(seed);
  const cx = x0 + S / 2, by = y0 + S * 0.98, ty = y0 + S * 0.16;
  const bend = (r() - 0.5) * S * 0.12;
  const at = (s) => [cx + bend * s * s, lerp(by, ty, s)];
  g.lineCap = 'round';
  // 잔가지
  g.strokeStyle = rgb(70, 52, 36);
  g.lineWidth = S * 0.018;
  g.beginPath(); g.moveTo(...at(0)); for (let s = 0.1; s <= 1.001; s += 0.1) g.lineTo(...at(s)); g.stroke();
  const needle = (s, side, ang, Ls) => {
    const [px, py] = at(s);
    const a = -Math.PI / 2 + side * ang; // 위쪽 기준
    const ex = px + Math.cos(a) * Ls, ey = py + Math.sin(a) * Ls;
    const mx = (px + ex) / 2 + side * Ls * 0.06, my = (py + ey) / 2 + Ls * 0.04; // 살짝 휨
    const k = r();
    g.strokeStyle = rgb(lerp(26, 62, k), lerp(46, 84, k), lerp(20, 38, k));
    g.lineWidth = S * lerp(0.007, 0.011, r());
    g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    if (r() < 0.2) { // 윗면 반짝임
      g.strokeStyle = rgb(70, 94, 50);
      g.lineWidth = S * 0.004;
      g.beginPath(); g.moveTo(lerp(px, ex, 0.3), lerp(py, ey, 0.3)); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    }
  };
  for (let s = 0.1; s < 0.97; s += 0.02) {
    const Ls = S * lerp(0.36, 0.24, s) * lerp(0.75, 1.15, r());
    for (const side of [-1, 1]) {
      needle(s, side, lerp(28, 75, r()) * Math.PI / 180, Ls);
      needle(s + 0.01, side, lerp(18, 55, r()) * Math.PI / 180, Ls * 0.92);
    }
  }
  for (let k = 0; k < 26; k++) needle(0.97, r() < 0.5 ? -1 : 1, r() * 0.6, S * lerp(0.12, 0.2, r()));
}

// 사이프러스 잎 뭉치: 비늘잎이 줄줄이 달린 납작한 가지들이 부채처럼 겹침 (빽빽)
function cypressSpray(g, x0, y0, S, seed) {
  const r = rng(seed);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const seg = (x, y, a, L, w, depth) => {
    const n = Math.max(2, Math.round(L / (S * 0.035)));
    let px = x, py = y, aa = a;
    const pts = [[px, py]];
    for (let i = 0; i < n; i++) {
      aa += (r() - 0.5) * 0.18;
      px += Math.cos(aa) * (L / n); py += Math.sin(aa) * (L / n);
      pts.push([px, py]);
    }
    const k = r();
    g.strokeStyle = rgb(lerp(30, 52, k), lerp(56, 84, k), lerp(28, 40, k));
    g.lineWidth = w;
    g.beginPath(); g.moveTo(...pts[0]); for (const q of pts) g.lineTo(...q); g.stroke();
    // 비늘잎 마디 (밝은 점)
    g.fillStyle = rgb(lerp(70, 96, k), lerp(98, 124, k), lerp(44, 58, k));
    for (let i = 1; i < pts.length; i += 1) {
      g.beginPath(); g.arc(pts[i][0], pts[i][1], w * 0.32, 0, Math.PI * 2); g.fill();
    }
    if (depth < 3) {
      for (let i = 1; i < pts.length - 1; i++) {
        if (r() < (depth === 0 ? 0.95 : 0.75)) {
          const side = i % 2 ? 1 : -1;
          seg(pts[i][0], pts[i][1], aa + side * lerp(0.45, 0.9, r()), L * lerp(0.35, 0.55, r()) * (1 - i / pts.length * 0.5), w * 0.72, depth + 1);
        }
      }
    }
  };
  for (let k = 0; k < 3; k++) {
    seg(x0 + S * lerp(0.42, 0.58, r()), y0 + S * 0.96, -Math.PI / 2 + (k - 1) * 0.45 + (r() - 0.5) * 0.2, S * lerp(0.65, 0.8, r()), S * 0.03, 0);
  }
}

// 야자수 잎 띠 한 장 (가로: 잎줄기 0 → 잎 끝, 세로: 잎줄기 따라 반복): 잎 끝 쪽(위)으로 비스듬한 작은 잎들
function palmStrip(g, x0, W, Hh, seed, dead) {
  const r = rng(seed);
  const n = 26;
  for (let i = 0; i < n; i++) {
    const y0 = (i / n) * Hh + (r() - 0.5) * 8;
    const ang = lerp(28, 40, r()) * Math.PI / 180; // 위쪽(잎 끝 방향)으로 기운 각
    const reach = W * (dead ? lerp(0.55, 0.95, r()) : lerp(0.82, 0.985, r()));
    const Ll = reach / Math.cos(ang);
    const k = r();
    const col = dead ? [lerp(112, 150, k), lerp(88, 118, k), lerp(56, 76, k)] : [lerp(52, 92, k), lerp(86, 122, k), lerp(36, 52, k)];
    for (const wrap of [-Hh, 0, Hh]) {
      const sx = x0, sy = y0 + wrap;
      const ex = sx + Math.cos(ang) * Ll, ey = sy - Math.sin(ang) * Ll;
      const nx = Math.sin(ang), ny = Math.cos(ang); // 잎 너비 방향
      const wid = (t) => (dead ? 9 : 12) * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.7 + 1.2;
      const droop = (t) => (dead ? 10 : 6) * t * t; // 끝이 살짝 처짐 (아래로)
      g.fillStyle = rgb(...col);
      g.beginPath();
      for (let t = 0; t <= 1.0001; t += 0.05) {
        const px = lerp(sx, ex, t), py = lerp(sy, ey, t) + droop(t);
        g.lineTo(px + nx * wid(t), py + ny * wid(t));
      }
      for (let t = 1; t >= -0.0001; t -= 0.05) {
        const px = lerp(sx, ex, t), py = lerp(sy, ey, t) + droop(t);
        g.lineTo(px - nx * wid(t), py - ny * wid(t));
      }
      g.closePath(); g.fill();
      // 가운데 잎맥
      g.strokeStyle = dead ? rgb(170, 140, 96) : rgb(128, 140, 78);
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(sx, sy);
      for (let t = 0.1; t <= 1.0001; t += 0.1) g.lineTo(lerp(sx, ex, t), lerp(sy, ey, t) + droop(t));
      g.stroke();
    }
  }
}

// 잎 덩어리 (중간 거리 나무용): 다발 여러 개를 둥글게 겹쳐 그린 한 장 → 적은 수의 카드로 같은 덮임 (겹쳐 그리는 양이 줄어 가벼움)
function* clump(g, x0, y0, S, seed, draw) {
  const r = rng(seed);
  const n = 16;
  for (let k = 0; k < n; k++) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * S * 0.2;
    const cx = x0 + S / 2 + Math.cos(a) * rr, cy = y0 + S / 2 + Math.sin(a) * rr;
    const s = S * (0.45 + r() * 0.2);
    g.save();
    g.translate(cx, cy);
    g.rotate(r() * Math.PI * 2);
    draw(g, -s / 2, -s / 2, s, seed * 31 + k);
    g.restore(); yield;
  }
}

// 반환: { cards: 1024² (해송 2 + 사이프러스 2), palm: 1024² (왼쪽 초록 잎 띠, 오른쪽 마른 잎 띠), clumps: (왼쪽 해송 덩어리, 오른쪽 사이프러스 덩어리) } 캔버스
export function* leafTextureSteps(size = 1024) {
  const c1 = canvas(size, size), g1 = pen(c1);
  // 투명한 곳 색도 잎 평균색으로 (밉맵에서 가장자리가 까맣게 번지지 않게)
  g1.fillStyle = 'rgba(40,64,30,0)';
  g1.clearRect(0, 0, size, size);
  const S = size / 2;
  // 텍스처 좌표: 캔버스 위쪽 = v 1. ATLAS(treegen.js)의 해송 = v 0.5~1 → 캔버스 위 절반
  pineTuft(g1, 0, 0, S, 101); yield;
  pineTuft(g1, S, 0, S, 202); yield;
  cypressSpray(g1, 0, S, S, 303); yield;
  cypressSpray(g1, S, S, S, 404); yield;
  const c2 = canvas(size, size), g2 = pen(c2);
  palmStrip(g2, 2, size / 2 - 8, size, 505, false); yield;
  palmStrip(g2, size / 2 + 2, size / 2 - 8, size, 606, true); yield;
  const c3 = canvas(size, size / 2), g3 = pen(c3);
  yield* clump(g3, 0, 0, size / 2, 707, pineTuft);
  yield* clump(g3, size / 2, 0, size / 2, 808, cypressSpray);
  return { cards: c1, palm: c2, clumps: c3 };
}
// 같은 그림을 점 색으로: { 이름: { w, h, d } } (일꾼 js/work.js — 그림판 수천 번 긋기를 그래픽 카드 쪽에 맡기면 사용자 PC에서 0.3~0.5초 멈춤)
export function leafPixels(size) {
  SOFT = true; const cv = run(leafTextureSteps(size));
  return Object.fromEntries(Object.entries(cv).map(([k, c]) => [k, { w: c.width, h: c.height, d: pen(c).getImageData(0, 0, c.width, c.height).data }]));
}
