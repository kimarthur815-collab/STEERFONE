// 사막 마른 식물 (v0.117 사용자 요청 "덤불 수정"): 세이지 덤불(회녹색 잔잎) · 말라 죽은 가지 덤불 · 마른 풀 포기
//   예전 덤불은 잎 없는 다각형 덩어리라 가까이서 검은 돌처럼 보였음 → 잎·가지를 그린 판을 둥글게 겹쳐 진짜 덤불처럼, 바람에 살랑임
//   카메라 가까이 것만 그림 (해안 덤불 env/props.js와 같은 방식). 멀리는 땅 셰이더의 덤불 점이 맡음
import * as THREE from 'three';
import { NearSet } from './props.js';
import { makeLeafMaterial, makeTreeDepth } from './trees.js';
import { washDist, DESERT, GAS } from '../desert.js';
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
function hash2(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + 40503) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---------- 잎 그림 (한 장에 네 칸: 왼위 세이지 · 오른위 마른 가지 · 왼아래 풀 포기 · 오른아래 세이지 2) ----------
// 가지가 갈라지며 뻗음: 마디마다 leaf를 불러 잎을 붙임. box: 이 칸 안의 둥근 자리 밖으로는 안 뻗음 (판 가장자리에서 잘려 보이지 않게)
function branch(g, r, x, y, a, L, w, depth, o) {
  const n = Math.max(3, Math.round(L / o.step));
  g.strokeStyle = o.col(r()); g.lineWidth = Math.max(0.8, w); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y);
  const pts = [], [cx, cy, rx, ry] = o.box;
  for (let i = 0; i < n; i++) {
    a += (r() - 0.5) * o.bend; x += Math.cos(a) * (L / n); y += Math.sin(a) * (L / n);
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1) break;
    g.lineTo(x, y); pts.push([x, y, a, i / n]);
  }
  g.stroke();
  for (const [px, py, pa, t] of pts) {
    if (depth > 0 && r() < o.fork) branch(g, r, px, py, pa + (r() < 0.5 ? -1 : 1) * lerp(0.35, 0.95, r()), L * lerp(0.34, 0.58, r()) * (1 - t * 0.4), w * 0.6, depth - 1, o);
    if (o.leaf) o.leaf(px, py, pa, t, depth);
  }
}
// 세이지 덤불 가지: 몇 줄기가 부채처럼 퍼지고 끝으로 갈수록 작은 회녹색 잎이 촘촘 — 사이사이 빈틈이 보임
function sage(g, x0, y0, S, seed) {
  const r = rng(seed), k = S / 256;
  const leaf = (px, py, pa, t, depth) => {
    if (t < 0.25 && depth > 0) return;
    const n = depth === 0 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = pa + (r() - 0.5) * 2.2, L = lerp(4.5, 9.5, r()) * k, b = r(), up = 1 - (py - y0) / S; // 위쪽 잎이 밝음
      const m = lerp(0.55, 1.15, up * 0.55 + b * 0.45);
      g.strokeStyle = rgb(lerp(112, 154, b) * m, lerp(112, 146, b) * m, lerp(76, 102, b) * m); g.lineWidth = lerp(1.9, 3.2, r()) * k; g.lineCap = 'round';
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * L, py + Math.sin(a) * L); g.stroke();
    }
  };
  const o = { step: 9 * k, bend: 0.3, fork: 0.4, leaf, col: (q) => rgb(lerp(84, 116, q), lerp(66, 88, q), lerp(48, 64, q)), box: [x0 + S * 0.5, y0 + S * 0.62, S * 0.46, S * 0.57] };
  for (let i = 0; i < 6; i++) branch(g, r, x0 + S * lerp(0.46, 0.54, r()), y0 + S * 0.985, -Math.PI / 2 + (i - 2.5) * 0.25 + (r() - 0.5) * 0.16, S * lerp(0.68, 0.92, r()), 3.2 * k, 1, o);
}
// 말라 죽은 덤불 가지
function twigs(g, x0, y0, S, seed) {
  const r = rng(seed), k = S / 256;
  const o = { step: 10 * k, bend: 0.42, fork: 0.46, leaf: null, col: (q) => rgb(lerp(104, 170, q), lerp(80, 134, q), lerp(56, 94, q)), box: [x0 + S * 0.5, y0 + S * 0.62, S * 0.46, S * 0.57] };
  for (let i = 0; i < 8; i++) branch(g, r, x0 + S * lerp(0.46, 0.54, r()), y0 + S * 0.985, -Math.PI / 2 + (i - 3.5) * 0.24 + (r() - 0.5) * 0.2, S * lerp(0.6, 0.9, r()), 3.4 * k, 2, o);
}
function grass(g, x0, y0, S, seed) {
  const r = rng(seed), k = S / 256;
  for (let i = 0; i < 170; i++) {
    const bx = x0 + S * (0.5 + (r() - 0.5) * 0.2), a = (r() - 0.5) * 1.75, L = S * lerp(0.42, 0.95, r()) * (1 - Math.abs(a) * 0.25), q = r(), m = lerp(0.62, 1.08, r());
    const ex = bx + Math.sin(a) * L * 0.62, ey = y0 + S * 0.99 - Math.cos(a) * L, cx = bx + Math.sin(a) * L * 0.16, cy = y0 + S * 0.99 - L * 0.62;
    const c = g.createLinearGradient(0, y0 + S, 0, ey); c.addColorStop(0, rgb(104 * m, 72 * m, 40 * m)); c.addColorStop(0.45, rgb(lerp(164, 184, q) * m, lerp(120, 140, q) * m, lerp(62, 78, q) * m)); c.addColorStop(1, rgb(202 * m, 162 * m, 98 * m));
    g.strokeStyle = c; g.lineWidth = lerp(1.3, 2.5, r()) * k; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx, y0 + S); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
    if (r() < 0.22) { g.fillStyle = rgb(186, 144, 86); g.beginPath(); g.ellipse(ex, ey, 1.7 * k, 5.5 * k, a, 0, 6.3); g.fill(); } // 이삭
  }
}
function plantTexture(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), S = size / 2;
  const cell = (i, j, f, seed) => { g.save(); g.beginPath(); g.rect(i * S + 1, j * S + 1, S - 2, S - 2); g.clip(); f(g, i * S, j * S, S, seed); g.restore(); };
  cell(0, 0, sage, 11); cell(1, 0, twigs, 23); cell(0, 1, grass, 37); cell(1, 1, sage, 41);
  // 투명한 곳의 색도 잎 색으로 (밉맵 가장자리가 까맣게 번지지 않게): 아주 옅은 바탕 (너무 옅으면 색이 뭉개져 분홍으로 번짐)
  g.globalCompositeOperation = 'destination-over';
  const under = (i, j, col) => { g.fillStyle = col; g.fillRect(i * S, j * S, S, S); };
  under(0, 0, 'rgba(104,102,72,0.07)'); under(1, 0, 'rgba(140,110,78,0.07)'); under(0, 1, 'rgba(166,122,66,0.07)'); under(1, 1, 'rgba(104,102,72,0.07)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const CELL = { sage: [0, 0.5], twig: [0.5, 0.5], grass: [0, 0], sage2: [0.5, 0] }; // 텍스처 칸 왼아래 (u, v)

// ---------- 모양: 그림판 여러 장 ----------
class Cards {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.w = []; this.m = []; this.i = []; this.R = 0; this.H = 0; }
  // 밑동 (x, y, z)에서 위 방향 up, 옆 방향 side로 w × h 판. nrm: 조명용 법선(덩어리 바깥), cell: 그림 칸, sway: 끝이 흔들리는 폭(m)
  add(o, side, up, w, h, nrm, cell, tint, ao, sway, flip = 1) {
    const [cu, cv] = CELL[cell], b = this.p.length / 3, e = 0.004;
    for (const [s, t] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      const P = [0, 1, 2].map((k) => o[k] + side[k] * s * w + up[k] * t * h);
      this.p.push(...P); this.n.push(...nrm);
      this.u.push(cu + e + (0.5 - 2 * e) * (flip > 0 ? s + 0.5 : 0.5 - s), cv + e + (0.5 - 2 * e) * t);
      this.c.push(tint, tint, tint); this.w.push(sway * t, sway * 0.5 * t, (o[0] * 3.1 + o[2] * 1.7) % 1, 0.25 * t); this.m.push(lerp(ao, 1, t), 0.8);
      this.R = Math.max(this.R, Math.hypot(P[0], P[2])); this.H = Math.max(this.H, P[1]);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('wind', f(this.w, 4)); g.setAttribute('misc', f(this.m, 2));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// 둥근 덤불: 가운데에서 사방으로 기운 판들. far면 몇 장만 크게
function bushShape(seed, cells, { W, H, n, far }) {
  const r = rng(seed * 7919 + 5), C = new Cards(), N = far ? 3 : n;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * (far ? 1 : 2) + r() * 0.5, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]];
    const lean = far ? 0 : lerp(0.05, 1.25, (k * 0.618) % 1), up = norm([out[0] * lean, 1, out[2] * lean]), q = far ? 0 : W * lerp(0.0, 0.14, r());
    const w = far ? W * 1.1 : W * lerp(0.5, 0.74, r()), h = far ? H * 1.04 : H * lerp(0.82, 1.08, r()) * (1 + lean * 0.12);
    C.add([out[0] * q, -0.05, out[2] * q], side, up, w, h, norm([out[0] * (far ? 0.3 : 0.75), 0.8, out[2] * (far ? 0.3 : 0.75)]), cells[k % cells.length], lerp(0.88, 1.08, r()), 0.45, 0.035, r() < 0.5 ? 1 : -1);
  }
  return C;
}
function grassShape(seed) {
  const r = rng(seed * 104729 + 3), C = new Cards();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI + r() * 0.4, side = [Math.cos(a), 0, Math.sin(a)], q = (r() - 0.5) * 0.12;
    C.add([-side[2] * q, -0.03, side[0] * q], side, [0, 1, 0], lerp(0.75, 1.0, r()), lerp(0.5, 0.68, r()), norm([-side[2] * 0.25, 1, side[0] * 0.25]), 'grass', lerp(0.92, 1.08, r()), 0.6, 0.07, r() < 0.5 ? 1 : -1);
  }
  return C;
}

// ---------- 심기 ----------
// 자세한 지형 안: 얼룩(무리) 노이즈로 모여 나게, 가파른 곳·길·강바닥·주유소 터는 빼고
function* plantAt(T, wallHalf, { cell, seed, prob, scale, variants, steep = 0.6 }) {
  const out = { x: [], y: [], z: [], yaw: [], s: [], v: [] };
  const X1 = T.x0 + (T.nx - 1) * T.cell, Y1 = T.y0 + (T.ny - 1) * T.cell;
  for (let gy = Math.ceil((T.y0 + 60) / cell); gy * cell < Y1 - 60; gy++) {
    if (gy % 8 === 0) yield;
    for (let gx = Math.ceil((T.x0 + 60) / cell); gx * cell < X1 - 60; gx++) {
      const a = hash2(gx + seed, gy - seed), p = prob((gx + 0.5) * cell, (gy + 0.5) * cell);
      if (a > p) continue;
      const x = (gx + hash2(gx + seed + 31, gy)) * cell, y = (gy + hash2(gx, gy + seed + 17)) * cell, rd = T.roadDist(x, y);
      if (rd < wallHalf + 2.2 || washDist(x, y) < DESERT.wash.half * 0.8 || Math.hypot(x - GAS.x, y - GAS.y) < GAS.r - 5) continue;
      const e = 1.5, sl = Math.hypot(T.heightAt(x + e, y) - T.heightAt(x - e, y), T.heightAt(x, y + e) - T.heightAt(x, y - e)) / (2 * e);
      if (sl > steep) continue;
      const q = hash2(gx - seed, gy + 5);
      out.x.push(x); out.y.push(y); out.z.push(T.heightAt(x, y) - 0.03 - sl * 0.25); out.yaw.push(hash2(gx + 7, gy + seed) * Math.PI * 2);
      out.s.push(lerp(scale[0], scale[1], q * q)); out.v.push(Math.floor(hash2(gx + 3, gy + 101 + seed) * variants));
    }
  }
  return { n: out.x.length, ...out };
}

// Q.desert: { bush: [가까운 모양 끝, 먼 모양 끝], grass: 끝, max: [가까운 덤불, 먼 덤불, 풀] }
export class DesertPlants {
  // later: 부르는 쪽이 steps를 한 단계씩 돌림 (화면이 안 멈추게)
  constructor(kit, T, wallHalf, o) { this.steps = this._build(kit, T, wallHalf, o); if (!o.later) run(this.steps); }
  *_build(kit, T, wallHalf, { bush = [40, 150], grass = 60, max = [120, 420, 700], tex = 1024, a2c = false, shadows = true }) {
    const base = kit.uniforms, map = plantTexture(tex);
    const uni = (f) => ({ uTime: base.uTime, uWindDir: base.uWindDir, uViewPos: base.uViewPos, uFade: { value: new THREE.Vector4(...f) } });
    this.group = new THREE.Group(); this.materials = []; this.sets = [];
    const mat = (f, key) => {
      const u = uni(f), m = makeLeafMaterial('cards', map, u, { a2c, glow: 'vec3(1.2, 1.0, 0.62)', transl: 0.17 });
      this.materials.push(m);
      return { m, d: shadows ? makeTreeDepth(map, u, `desert-${key}`) : null };
    };
    const tint = (k, warm, g = 1) => (i) => { const t = 0.82 + 0.34 * hash2(i, k), w = hash2(k, i) * warm; return [t * (1 + w), t * g, t * (1 - w)]; };
    const patch = (x, y, L) => vnoise(x / L, y / L);
    const [b0, b1] = bush, band = 8;
    const near = mat([-2, -1, b0 - band, b0], 'near'), far = mat([b0 - band, b0, b1 * 0.72, b1], 'far'), gm = mat([-2, -1, grass * 0.6, grass], 'grass');
    yield; // 덤불: 세이지 셋 + 마른 가지 둘
    const kinds = [
      { cells: ['sage', 'sage2'], W: 1.5, H: 0.95, n: 13 }, { cells: ['sage2', 'sage', 'twig'], W: 1.25, H: 0.8, n: 12 }, { cells: ['sage', 'sage2', 'twig', 'sage2'], W: 1.8, H: 1.1, n: 15 },
      { cells: ['twig'], W: 1.35, H: 0.95, n: 11 }, { cells: ['twig'], W: 1.0, H: 0.7, n: 9 },
    ];
    const dBush = yield* plantAt(T, wallHalf, { cell: 4.2, seed: 3, variants: kinds.length, scale: [0.5, 1.5], prob: (x, y) => { const c = patch(x, y, 46) * 0.65 + patch(x + 90, y, 13) * 0.35; return c > 0.6 ? 0.5 : c > 0.47 ? 0.16 : 0.035; } });
    const shapes = (f) => { const s = kinds.map((k, i) => bushShape(i + 1, k.cells, { ...k, far: f })); return [s.map((c) => [{ geo: c.geometry(), mat: (f ? far : near).m, depth: f ? null : near.d }]), s.map((c) => [c.R, c.H])]; };
    yield; const [np, nb] = shapes(false), [fp, fb] = shapes(true); yield;
    this.sets.push(new NearSet(dBush, np, nb, { near: b0, nearMax: max[0], tint: tint(5, 0.07) })); yield;
    this.sets.push(new NearSet(dBush, fp, fb, { near: b1, nearMax: max[1], tint: tint(5, 0.07), from: b0 - band - 1 }));
    yield; // 마른 풀 포기
    const dGrass = yield* plantAt(T, wallHalf, { cell: 2.1, seed: 9, variants: 3, scale: [0.55, 1.25], prob: (x, y) => { const c = patch(x - 40, y + 20, 27) * 0.6 + patch(x, y + 70, 7) * 0.4; return c > 0.58 ? 0.6 : c > 0.46 ? 0.17 : 0.03; } });
    yield; const gs = [1, 2, 3].map(grassShape); yield;
    this.sets.push(new NearSet(dGrass, gs.map((c) => [{ geo: c.geometry(), mat: gm.m, depth: null }]), gs.map((c) => [c.R, c.H]), { near: grass, nearMax: max[2], tint: tint(8, 0.07, 0.93) }));
    this.counts = [dBush.n, dGrass.n];
    for (const s of this.sets) this.group.add(s.group);
  }

  update(camPos, frustum) { for (const s of this.sets) s.update(camPos, frustum); }
}
