// 네모 세상 땅: 네모 기둥을 쌓은 땅 (길 가까이는 1m 네모, 멀수록 2·4·8·16m) + 점 그림 같은 땅 색 + 네모난 그림자 지도 + 바다
import * as THREE from 'three';
import { BLOCK, GRID, M, blockBase, hash2, mixAt, spread, stageAt, vnoise } from '../block.js';
import { AIRS } from '../block/air.js';
import { AIR, AIR_GLSL, CARS, CELL_GLSL, LAMPS, SHADE_GLSL } from './blockmat.js';

const CELL = [1, 2, 4, 8, 16], STEP = [0.5, 1, 2, 4, 8], CH = 32; // 네모 한 변 · 높이 한 칸 · 덩어리 크기 (m)
const REACH = [24, 66, 150, 330]; // 길에서 이만큼 안쪽이면 그 크기 네모
export const LAND = { x0: -800, y0: -544, x1: 1088, y1: 1024 }; // 자세한 땅의 넓이
export const LIT = { x0: -416, y0: -176, w: 1216, h: 832 }; // 그림자 지도가 있는 데 (m)
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
// 땅 색 (화면에 보이는 색): [줄무늬 밝은 칸, 어두운 칸, 먼 데 얼룩 셋] · 옆면(흙·돌) 두 색
const TOP = { grass: [0x86dc56, 0x6cc845, 0x7ad24d, 0x62bd40, 0x92e062], desert: [0xf6d189, 0xeabd6e, 0xf1c87c, 0xe3b162, 0xf8da9a], beach: [0xffe6b0, 0xf6d598, 0xfbdfa6, 0xefcb8a, 0xffedc2], palm: [0x9ed85e, 0x82c74e, 0x90d056, 0x76bb48, 0xaade6a], snow: [0xf8fbff, 0xdfe9fb, 0xecf3ff, 0xd4e0f6, 0xffffff], city: [0x3a3560, 0x322d55, 0x37325c, 0x2c284c, 0x403a6a] };
const SIDE = { grass: [0xa8703e, 0x935f33], desert: [0xd8894a, 0xc4703a], beach: [0xe0b878, 0xcfa364], palm: [0xb8834a, 0xa3703c], snow: [0x7c88ac, 0x6a769c], city: [0x2a2648, 0x221e3c] };
const MESA = [0xf0a860, 0xd97b42, 0xc4602f, 0xe2935a, 0xb8552a, 0xeeb478]; // 사막 바위산 옆면: 높이마다 다른 띠
for (const o of [TOP, SIDE]) for (const k in o) o[k] = o[k].map(rgb); const MES = MESA.map(rgb);

export function* landSteps(track, T, { fine = true } = {}) {
  const N = track.count, L = track.length;
  // 가장 가까운 길 표본 (4m 칸)
  const NG = { x0: LAND.x0, y0: LAND.y0, c: 4, nx: (LAND.x1 - LAND.x0) / 4 + 1, ny: (LAND.y1 - LAND.y0) / 4 + 1 }, all = Array.from({ length: N }, (_, i) => i), nr = spread(track.x, track.y, all, NG.x0, NG.y0, NG.c, NG.nx, NG.ny).B; yield;
  const Q = { i: 0, d: 0 }, near = (x, y) => { const a = Math.round((x - NG.x0) / 4), b = Math.round((y - NG.y0) / 4), i = nr[Math.min(NG.ny - 1, Math.max(0, b)) * NG.nx + Math.min(NG.nx - 1, Math.max(0, a))]; Q.i = i; Q.d = Math.hypot(x - track.x[i], y - track.y[i]); return Q; };
  // 그 자리 기둥의 높이 (자세함 lod)
  const top = (x, y, lod) => { const c = CELL[lod], st = STEP[lod], X = (Math.floor(x / c) + 0.5) * c, Y = (Math.floor(y / c) + 0.5) * c, q = near(X, Y), d = q.d, br = track.bridge[q.i]; if (!br && d < 12) return Math.floor((T.heightAt(X, Y) + 0.02) / st) * st; const h = d < 27 ? T.heightAt(X, Y) : blockBase(X, Y); if (h < 0) return -0.5; const r = Math.round(h / st) * st; return r > 0 ? r : st; };
  // 땅 갈래: 스테이지 + 바닷가 (경계는 점이 섞이게)
  const kind = (x, y, dith) => { mixAt(x, y); let b = 0, m = -1; const j = (vnoise(x / 11 + 5, y / 11) - 0.5) * 1.5 + (dith - 0.5) * 0.3 /* 덩어리로 섞임 */; for (let k = 0; k < 5; k++) { const v = M.w[k] * (1 + (k & 1 ? j : -j)); if (v > m) { m = v; b = k; } } return b === 0 ? 'grass' : b === 1 ? 'desert' : b === 2 ? (M.sea < 34 + dith * 14 ? 'beach' : 'palm') : b === 3 ? (M.sea < 6 + dith * 8 ? 'beach' : 'snow') : 'city'; };

  // ---------- 땅 색 그림: 한 점 2m ----------
  const G = { c: 2, w: (LAND.x1 - LAND.x0) / 2, h: (LAND.y1 - LAND.y0) / 2 }, gd = new Uint8Array(G.w * G.h * 4);
  for (let j = 0; j < G.h; j++) { if (j % 40 === 0) yield; for (let i = 0; i < G.w; i++) {
    const x = LAND.x0 + i * 2 + 1, y = LAND.y0 + j * 2 + 1, q = near(x, y), r = hash2(i + 77, j + 13), o = (j * G.w + i) * 4; let K = kind(x, y, r); const sea = M.sea; let c, a = 255;
    if (sea < 9 && blockBase(x, y) < 0) { c = sea > -5 ? [0x8f, 0xe4, 0xe8] : sea > -16 ? [0x4f, 0xc0, 0xe4] : [0x2b, 0x86, 0xd0]; a = Math.max(0, Math.min(120, Math.round(-sea * 2.4))); } // 바다: 알파 = 물가에서 거리
    else { const C = TOP[K], b = Math.floor(track.s[q.i] / BLOCK.band) & 1, d = q.d;
      if (d < 44 + r * 8) c = C[b]; else { const n = vnoise(x / 21 + 3, y / 21) + (r - 0.5) * 0.22; c = n < 0.3 ? C[3] : n < 0.48 ? C[1] : n < 0.66 ? C[2] : n < 0.82 ? C[0] : C[4]; }
      if (K === 'city') { const gx = ((x / 2) | 0) & 7, gy = ((y / 2) | 0) & 7; if (d > 9.5 && (gx === 0 || gy === 0)) { c = (gx === 0 && gy === 0) ? [0x8a, 0xf0, 0xff] : [0x7a, 0x4c, 0xe0]; a = 246; } } }
    gd[o] = c[0]; gd[o + 1] = c[1]; gd[o + 2] = c[2]; gd[o + 3] = a; } }
  yield;

  // ---------- 그물 ----------
  const nx = (LAND.x1 - LAND.x0) / CH, ny = (LAND.y1 - LAND.y0) / CH, lodOf = new Int8Array(nx * ny);
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { mixAt(LAND.x0 + (a + 0.5) * CH, LAND.y0 + (b + 0.5) * CH); const d = M.d - CH * 0.7; let l = 0; while (l < 4 && d > REACH[l]) l++; if (!fine && l === 0) l = 1; lodOf[b * nx + a] = l; }
  const sunSide = (k, n) => Math.max(0, AIRS[k].dir[0] * n[0] + AIRS[k].dir[2] * n[1]); // 옆면이 받는 해
  const group = new THREE.Group(), tiles = new Map(); group.name = 'block-land'; let tri = 0; // tiles: 그릴 판 (가까운 것은 96m, 먼 것은 192·384m씩 묶음)
  for (let b = 0; b < ny; b++) { yield; for (let a = 0; a < nx; a++) {
    const lod = lodOf[b * nx + a], c = CELL[lod], n = CH / c, X0 = LAND.x0 + a * CH, Y0 = LAND.y0 + b * CH, H = new Float32Array((n + 2) * (n + 2)), S = n + 2; let any = false;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = top(X0 + (i + 0.5) * c, Y0 + (j + 0.5) * c, lod); H[(j + 1) * S + i + 1] = h; if (h > 0) any = true; }
    const side = (da, db, e) => { // 이웃 덩어리의 맞닿은 높이 (이웃이 잘면 그 가운데 가장 낮은 것)
      const A = a + da, B = b + db; if (A < 0 || B < 0 || A >= nx || B >= ny) return null; const l2 = lodOf[B * nx + A], c2 = CELL[l2], m = Math.max(1, c / c2); let lo = 1e9; for (let q = 0; q < m; q++) { const t = e * c + (q + 0.5) * (c / m), x = da ? (da > 0 ? X0 + CH + 0.1 : X0 - 0.1) : X0 + t, y = db ? (db > 0 ? Y0 + CH + 0.1 : Y0 - 0.1) : Y0 + t; lo = Math.min(lo, top(x, y, l2)); } return lo; };
    if (!any) continue;
    for (let e = 0; e < n; e++) { H[(e + 1) * S] = side(-1, 0, e) ?? H[(e + 1) * S + 1]; H[(e + 1) * S + n + 1] = side(1, 0, e) ?? H[(e + 1) * S + n]; H[e + 1] = side(0, -1, e) ?? H[S + e + 1]; H[(n + 1) * S + e + 1] = side(0, 1, e) ?? H[n * S + e + 1]; }
    const ts = lod < 2 ? 3 : lod < 3 ? 6 : 12, tk = `${lod < 2 ? 0 : lod < 3 ? 1 : 2}:${Math.floor(a / ts)}:${Math.floor(b / ts)}`; if (!tiles.has(tk)) tiles.set(tk, { P: [], C: [], K: [], I: [], lod: lod < 2 ? 0 : lod < 3 ? 1 : 2 }); const { P, C, K, I } = tiles.get(tk);
    const quad = (v, col, t) => { const o = P.length / 3; for (let q = 0; q < 4; q++) { P.push(v[q][0], v[q][1], v[q][2]); C.push(col[0], col[1], col[2], col[3]); K.push(t, v[q][3] || 0, v[q][4] || 0); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    // 윗면: 같은 높이를 네모로 묶음 (길 밑에 완전히 가린 칸은 뺌)
    const used = new Uint8Array(n * n), hid = (i, j) => { const h = H[(j + 1) * S + i + 1]; if (h <= 0) return true; if (lod) return false; const q = near(X0 + (i + 0.5) * c, Y0 + (j + 0.5) * c); return q.d < 7 && !track.bridge[q.i]; };
    if (!lod || lod === 1) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (hid(i, j)) used[j * n + i] = 1; if (lod > 1) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (H[(j + 1) * S + i + 1] <= 0) used[j * n + i] = 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (used[j * n + i]) continue; const h = H[(j + 1) * S + i + 1]; let w = 1, d = 1; while (i + w < n && !used[j * n + i + w] && H[(j + 1) * S + i + w + 1] === h) w++; grow: while (j + d < n) { for (let q = 0; q < w; q++) if (used[(j + d) * n + i + q] || H[(j + d + 1) * S + i + q + 1] !== h) break grow; d++; } for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) used[(j + y) * n + i + x] = 1;
      const x0 = X0 + i * c, x1 = x0 + w * c, y0 = Y0 + j * c, y1 = y0 + d * c; quad([[x0, h, -y0], [x1, h, -y0], [x1, h, -y1], [x0, h, -y1]], [0, 0, 0, 255], 0); }
    // 옆면: 이웃보다 높은 만큼
    for (const [di, dj, nn, id] of [[1, 0, [1, 0], 1], [-1, 0, [-1, 0], 2], [0, 1, [0, -1], 3], [0, -1, [0, 1], 4]]) for (let e = 0; e < n; e++) for (let f = 0; f < n;) {
      const i = di ? e : f, j = di ? f : e, h = H[(j + 1) * S + i + 1], g = H[(j + 1 + dj) * S + i + 1 + di]; if (h <= g || h <= 0) { f++; continue; }
      let w = 1; const same = (q) => { const i2 = di ? e : q, j2 = di ? q : e; return H[(j2 + 1) * S + i2 + 1] === h && H[(j2 + 1 + dj) * S + i2 + 1 + di] === g; }; while (f + w < n && w * c < 16 && same(f + w)) w++;
      const cx = X0 + (di ? e + (di > 0 ? 1 : 0) : f + w / 2) * c, cy = Y0 + (di ? f + w / 2 : e + (dj > 0 ? 1 : 0)) * c, kd = kind(cx - di * 0.6, cy - dj * 0.6, hash2(i + a * 32, j + b * 32)), st = M.k, R = hash2(i + a * 97, j + b * 57 + id), base = SIDE[kd][R < 0.5 ? 0 : 1], sn = Math.round(255 * sunSide(st, nn)), k0 = f * c, k1 = (f + w) * c;
      const lay = kd === 'desert' && h - g > 3 ? 3 : 0, lo = Math.max(g, -0.5); // 바위산은 높이 3m마다 띠
      for (let t = h; t > lo + 0.01;) { const u = lay ? Math.max(lo, (Math.ceil(t / lay) - 1) * lay) : lo, cc = lay ? MES[((Math.round(u / lay) % 6) + 6) % 6] : base, a0 = h - t, a1 = h - u, foot = u <= lo + 0.01 ? 1 : 0;
        const A = di ? [cx, -(Y0 + k0)] : [X0 + k0, -cy], B = di ? [cx, -(Y0 + k1)] : [X0 + k1, -cy], cw = [...cc, sn], V = [[A[0], u, A[1], a1, foot], [B[0], u, B[1], a1, foot], [B[0], t, B[1], a0, 0], [A[0], t, A[1], a0, 0]]; quad(id === 1 || id === 4 ? V : [V[1], V[0], V[3], V[2]], cw, id); t = u; }
      f += w; }
  } }
  const chunks = []; for (const { P, C, K, I, lod } of tiles.values()) { if (!I.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeBoundingSphere(); tri += I.length / 3; chunks.push({ g, lod }); if (chunks.length % 24 === 0) yield; }

  // ---------- 그림자 지도: 한 점 k m. 0.4 밑은 그늘(구석일수록 어두움), 위는 햇빛 ----------
  const k = fine ? 0.5 : 1, lw = LIT.w / k, lh = LIT.h / k, li = new Uint8Array(lw * lh).fill(255); yield;
  { // 땅 높이로 지는 그림자 (2m 칸)
    const w2 = LIT.w / 2, h2 = LIT.h / 2, Z = new Float32Array(w2 * h2); for (let j = 0; j < h2; j++) { if (j % 24 === 0) yield; for (let i = 0; i < w2; i++) Z[j * w2 + i] = top(LIT.x0 + i * 2 + 1, LIT.y0 + j * 2 + 1, 1); }
    const n = 2 / k; for (let j = 0; j < h2; j++) { if (j % 24 === 0) yield; for (let i = 0; i < w2; i++) {
      const x = LIT.x0 + i * 2 + 1, y = LIT.y0 + j * 2 + 1, q = near(x, y), A = AIRS[stageAt(track.s[q.i], L)], hl = Math.hypot(A.dir[0], A.dir[2]), dx = A.dir[0] / hl, dy = -A.dir[2] / hl, tan = A.dir[1] / hl, z = q.d < 9 ? track.z[q.i] : Z[j * w2 + i]; let sh = 0;
      for (let t = 1; t < 46; t++) { const a = Math.floor(i + 0.5 + dx * t), b = Math.floor(j + 0.5 + dy * t); if (a < 0 || b < 0 || a >= w2 || b >= h2) break; if (Z[b * w2 + a] > z + 0.6 + t * 2 * tan) { sh = 1; break; } }
      if (sh) for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) li[(j * n + v) * lw + i * n + u] = 102; } }
    // 구석 어둡게: 옆 기둥이 더 높은 쪽 1m
    const z1 = (x, y) => top(x, y, fine ? 0 : 1); if (fine) for (let i = 0; i < N; i++) { if (i % 200 === 0) yield; } void z1; }
  yield;
  const light = { k, w: lw, h: lh, a: li, stamp(S, x, y) { // 물건 그림자 찍기 (js/block/vox.js shadowOf)
    const X = Math.round((x - LIT.x0) / k), Y = Math.round((y - LIT.y0) / k), m = Math.round(k / 0.5); for (let j = 0; j < S.h; j++) for (let i = 0; i < S.w; i++) if (S.a[j * S.w + i]) { const a = X + Math.floor((S.x0 + i) / m), b = Y + Math.floor((S.y0 + j) / m); if (a >= 0 && b >= 0 && a < lw && b < lh) li[b * lw + a] = Math.min(li[b * lw + a], 102); } } };
  return { chunks, group, gd, G, light, near, top, tri, kind };
}

export const LIT_GLSL = /* glsl */ `
uniform sampler2D tL; uniform vec4 uL;
// 그 자리 바닥의 [햇빛, 둘레 빛] 몫
vec2 litAt(vec2 p) { vec2 u = (vec2(p.x, -p.y) - uL.xy) * uL.zw; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return vec2(1.); float v = texture2D(tL, u).r; return vec2(clamp((v - .42) * 1.85, 0., 1.), min(1., v * 2.4)); }`;
const VERT = `${AIR_GLSL} attribute vec4 aC; attribute vec3 aK; varying vec3 vW; varying vec4 vC; varying vec2 vH; flat varying float vN;
void main() { vW = position; vC = vec4(lin(aC.rgb), aC.a); vN = aK.x; vH = aK.yz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const FRAG = `${AIR_GLSL} ${CELL_GLSL} ${LAMPS} ${SHADE_GLSL} ${LIT_GLSL}
uniform sampler2D tG; uniform vec4 uG; varying vec3 vW; varying vec4 vC; varying vec2 vH; flat varying float vN;
void main() {
  vec3 v = vW - cameraPosition, col; float dist = length(v); vec2 p = vW.xz;
  if (vN < .5) { vec4 t = texture2D(tG, (vec2(p.x, -p.y) - uG.xy) * uG.zw); vec3 a = t.rgb; vec2 l = litAt(p); if (dist < 90.) l *= carShadow(vW); col = a * (uSky * l.y + uSun * uSunD.y * l.x) * cell(p, 0.); if (dist < 90.) col += a * lampPools(vW) * 1.4 * l.y; col = mix(col, a * .82, smoothstep(.995, .968, t.a) * min(1., uEm * .7)); } // (밤 도시 바닥의 네온 격자)
  else { vec2 n = vN < 1.5 ? vec2(1., 0.) : vN < 2.5 ? vec2(-1., 0.) : vN < 3.5 ? vec2(0., -1.) : vec2(0., 1.), q = vec2(abs(n.x) > .5 ? p.y : p.x, vW.y); float lip = step(vH.x, .26 + .24 * step(.5, h11(floor(q.x) + 3.)));
    vec3 a = vC.rgb; if (lip > .5) a = texture2D(tG, (vec2(p.x - n.x * .7, -p.y + n.y * .7) - uG.xy) * uG.zw).rgb * .94; col = a * (mix(uGnd, uSky, .5) * (1. - .35 * vH.y) + uSun * vC.a) * cell(q, vN); if (dist < 60.) col += a * lampPools(vW); }
  gl_FragColor = vec4(mix(col, fogCol(v), fogK(dist)), 1.); }`;

const tex = (d, w, h, f, near) => { const t = new THREE.DataTexture(d, w, h, f); t.magFilter = near ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; if (f === THREE.RedFormat) t.unpackAlignment = 1; return t; };
export function landTextures(D) { const g = tex(D.gd, D.G.w, D.G.h, THREE.RGBAFormat, true); g.colorSpace = THREE.SRGBColorSpace; const l = tex(D.light.a, D.light.w, D.light.h, THREE.RedFormat, true); return { tG: { value: g }, uG: { value: new THREE.Vector4(LAND.x0, LAND.y0, 1 / (LAND.x1 - LAND.x0), 1 / (LAND.y1 - LAND.y0)) }, tL: { value: l }, uL: { value: new THREE.Vector4(LIT.x0, LIT.y0, 1 / LIT.w, 1 / LIT.h) } }; }
export function landMesh(D, U, lampU) { const m = new THREE.ShaderMaterial({ uniforms: { ...AIR, ...CARS, ...U, ...lampU }, vertexShader: VERT, fragmentShader: FRAG }); for (const { g, lod } of D.chunks) { const o = new THREE.Mesh(g, m); o.renderOrder = 5 + lod; o.matrixAutoUpdate = false; D.group.add(o); } return D.group; }
export const REGION = GRID;

// ---------- 바다: 점으로 찍은 물결이 몇 장씩 끊겨 바뀜 (옛날 게임처럼), 해 쪽으로 빛 길 ----------
const SEA_FRAG = `${AIR_GLSL} ${CELL_GLSL}
uniform sampler2D tG; uniform vec4 uG; varying vec3 vW;
void main() {
  vec3 v = vW - cameraPosition; float dist = length(v); vec2 p = vW.xz, u = (vec2(p.x, -p.y) - uG.xy) * uG.zw; float inn = step(0., u.x) * step(0., u.y) * step(u.x, 1.) * step(u.y, 1.); vec4 g = inn > .5 ? texture2D(tG, u) : vec4(.024, .24, .63, .47); if (g.a > .9 && dist < 700.) discard;
  // 물결: 넓적한 네모(3×1.5m)를 1초에 여섯 장
  float T = floor(uTime * 6.) / 6., far = smoothstep(120., 620., dist); vec2 q = p / vec2(3., 1.5); q.x += .5 * mod(floor(q.y), 2.); vec2 c = floor(q); float w = sin(c.x * .55 + T * 1.3 + sin(c.y * .31 + T * .7) * 2.) + sin(c.y * .83 - T * 1.7 + c.x * .17) + (h12(c + floor(T * 2.) * 3.) - .5) * 1.1;
  vec3 a = g.rgb; a *= .93 + .07 * step(.4, w) + .10 * step(1.35, w) - .06 * step(w, -1.2); a = mix(a, vec3(.62, .90, .98), step(2.02, w) * .55 * (1. - far));
  // 물가 거품: 해안을 따라 밀려왔다 물러나는 띠
  float sh = g.a * 106.; if (inn > .5 && g.a < .9) { float f = 1.6 + 1.4 * sin(T * 1.1 + h12(floor(p / 9.)) * 6.); a = mix(a, vec3(.93, .98, 1.), step(abs(sh - f), .9) * .85 + step(abs(sh - f - 5.), .6) * .35); }
  vec3 col = a * (uSky * 1.05 + uSun * max(uSunD.y, .35) * .9);
  // 하늘이 비침 + 해가 비친 길
  vec3 V = v / dist; float F = pow(1. - max(-V.y, 0.), 4.); col = mix(col, fogCol(v) * 1.02, F * .62); float al = dot(normalize(V.xz), normalize(uSunD.xz)), sp = step(1. - .55 * smoothstep(.93, 1., al) * (1. - uSunD.y), h12(c + floor(T * 5.) * 7.)); col += uSun * sp * smoothstep(.90, .995, al) * (1. - uSunD.y * .9) * 1.5;
  gl_FragColor = vec4(mix(col, fogCol(v), fogK(dist) * .92), 1.); }`;
export function seaMesh(U) { const g = new THREE.PlaneGeometry(16000, 9000).rotateX(-Math.PI / 2).translate(150, 0, -4800), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...AIR, tG: U.tG, uG: U.uG }, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: SEA_FRAG })); m.frustumCulled = false; m.renderOrder = 8; m.name = 'block-sea'; return m; }
