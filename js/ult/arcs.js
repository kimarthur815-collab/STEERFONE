// 전기 그림 (RC카 필살기 '배터리 과충전' — js/ult/surge.js가 씀)
//   Arcs  번개 줄기: 가운데를 거듭 꺾어 만든 비뚤어진 줄 + 가지 셋까지. 가운데는 하얗고 둘레는 푸른빛. 잠깐(0.05~0.3초) 살면서 몇 번 다시 튀어 모양이 조금씩 바뀜
//         끝은 고정된 자리이거나 따라갈 함수 (달리는 차·맞은 차). 멀어도 한 픽셀보다 가늘어지지 않고 대신 옅어짐
//   Pool  번개가 길을 비추는 빛: 길의 결·차선이 그대로 밝아지게 바닥 색에 곱해서 더함
//   Burns 번개가 지진 자국 (나뭇가지처럼 퍼진 그을음 — 실제로 센 전기가 지나간 자리에 남는 무늬): 하얗게 달았다가 붉게 식고 검게 남음
import * as THREE from 'three';
import { along } from './classic.js';

const V = THREE.Vector3, R = Math.random, rnd = (a, b) => a + R() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const KEEP = { blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }; // (화면의 알파는 안 건드림)
const NM = 33, NB = 17, BR = 3, NP = NM + NB * BR; // 줄기 하나의 점: 몸통 + 가지 셋

// n = 2^m + 1개 점의 비뚤어진 만큼 (양 끝 0, 길이 1일 때). mix: 지금 모양을 이만큼 남김
function jag(a, o, n, mix = 0) {
  for (let c = 0; c < 3; c++) { const T = jag.t; T[0] = T[n - 1] = 0; let s = n - 1, k = 1; while (s > 1) { const h = s >> 1; for (let i = h; i < n - 1; i += s) T[i] = (T[i - h] + T[i + h]) * 0.5 + (R() - 0.5) * k; s = h; k *= 0.60; } for (let i = 0; i < n; i++) a[(o + i) * 3 + c] = a[(o + i) * 3 + c] * mix + T[i] * (1 - mix * 0.6); }
}
jag.t = new Float32Array(NM);

const AV = /* glsl */ `
attribute vec3 aT; attribute vec4 aW; uniform vec2 uPx; varying vec4 vS; // aW: 옆 ±1 · 굵기 m · 세기 · 푸른 정도
void main() {
  vec3 to = cameraPosition - position; float D = length(to); vec3 n = cross(aT, to / D); float l = length(n); n = l > 1e-4 ? n / l : vec3(0.0, 1.0, 0.0);
  float w = max(min(aW.y, uPx.y * D * 1.5), uPx.x * D * 0.60), h = w * 2.2 + min(min(0.26, aW.y * 10.0), uPx.y * D * 15.0); // (가까워도 화면에서 굵은 띠가 되지 않게)
  vS = vec4(aW.x * h, w, h, aW.z * min(1.0, pow(max(aW.y, 1e-5) / w, 0.8)) * smoothstep(0.35, 1.6, D)); gl_Position = projectionMatrix * viewMatrix * vec4(position + n * aW.x * h, 1.0);
}`;
const AF = /* glsl */ `
uniform float uGain; varying vec4 vS;
void main() {
  float d = abs(vS.x), c = d / vS.y, core = exp(-c * c * 1.1), g = max(0.0, 1.0 - d / vS.z), k = vS.w * uGain;
  gl_FragColor = vec4((vec3(1.0, 0.96, 1.0) * core * 8.5 + vec3(0.36, 0.48, 1.0) * (g * g * g * 1.15 + g * g * 0.16)) * k, 0.0);
}`;

export class Arcs {
  constructor(scene, max = 96) {
    this.max = max; this.L = []; this.free = []; this.warm = 0; const n = max * NP * 2, g = (this.geo = new THREE.BufferGeometry()), at = (k) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage), I = new (n > 65535 ? Uint32Array : Uint16Array)(max * (NM - 1 + (NB - 1) * BR) * 6); let q = 0;
    for (let b = 0; b < max; b++) { const strip = (o, m) => { for (let i = 0; i < m - 1; i++) { const a = (b * NP + o + i) * 2; I[q++] = a; I[q++] = a + 1; I[q++] = a + 2; I[q++] = a + 2; I[q++] = a + 1; I[q++] = a + 3; } }; strip(0, NM); for (let j = 0; j < BR; j++) strip(NM + j * NB, NB); }
    this.ni = q / max; this.P = at(3); this.T = at(3); this.W = at(4); g.setAttribute('position', this.P); g.setAttribute('aT', this.T); g.setAttribute('aW', this.W); g.setIndex(new THREE.BufferAttribute(I, 1)); g.setDrawRange(0, 0);
    this.U = { uPx: { value: new THREE.Vector2(0.002, 0.002) }, uGain: { value: 1 } }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: AV, fragmentShader: AF, uniforms: this.U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, ...KEEP }));
    this.mesh.name = 'arcs'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh); const v2 = new THREE.Vector2(); this.mesh.onBeforeRender = (r, s, cam) => { r.getDrawingBufferSize(v2); const t = r.getRenderTarget(), h = 2 / cam.projectionMatrix.elements[5]; this.U.uPx.value.set(h / (t ? t.height : v2.y), h / 720); };
  }
  clear() { this.free.push(...this.L); this.L.length = 0; this.mesh.visible = false; this.geo.setDrawRange(0, 0); }
  // a·b: 자리(V) 또는 (out) => out에 자리를 넣는 함수 · w 굵기 m · k 세기 · j 비뚤어짐 · br 가지 수 · life 초 · re 다시 튀는 사이 초 · y: [a쪽, b쪽] 바닥 높이 (그 밑으로 안 내려감)
  add({ a, b, w = 0.012, k = 1, j = 0.24, br = 2, len = 0.42, life = 0.09, re = 0.04, y = null }) {
    if (this.L.length >= this.max) return null; const e = this.free.pop() || { o: new Float32Array(NP * 3), A: new V(), B: new V(), at: new Int32Array(BR), dir: Array.from({ length: BR }, () => new V()), bl: new Float32Array(BR) };
    e.fa = typeof a === 'function' ? a : null; e.fb = typeof b === 'function' ? b : null; if (!e.fa) e.A.copy(a); if (!e.fb) e.B.copy(b); Object.assign(e, { w, k, j, br: Math.min(BR, br), len, life, re, y, t: 0, tr: 0, f: 1 }); this._shape(e, 0); this.L.push(e); return e;
  }
  _shape(e, keep) {
    jag(e.o, 0, NM, keep); for (let i = 0; i < e.br; i++) { jag(e.o, NM + i * NB, NB, keep); if (!keep) { e.at[i] = 2 + Math.floor(R() * (NM - 6)); e.dir[i].set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); e.bl[i] = e.len * rnd(0.5, 1.2); } }
    e.f = rnd(0.55, 1.1);
  }
  update(dt, gain = 1) {
    this.U.uGain.value = gain; const L = this.L; for (let i = L.length - 1; i >= 0; i--) { const e = L[i]; e.t += dt; e.tr += dt; if (e.t >= e.life) { this.free.push(e); L[i] = L[L.length - 1]; L.pop(); } else if (e.tr >= e.re) { e.tr = 0; this._shape(e, R() < 0.45 ? 0 : 0.55); } }
    const n = L.length; if (!n) { if (this.warm > 0) { this.warm--; this.W.array.fill(0, 0, NP * 8); this.P.array.fill(-500, 0, NP * 6); this.geo.setDrawRange(0, this.ni); this.mesh.visible = true; } else this.mesh.visible = false; return; }
    for (let i = 0; i < n; i++) this._write(L[i], i * NP);
    this.mesh.visible = true; this.geo.setDrawRange(0, n * this.ni); for (const [b, k] of [[this.P, 3], [this.T, 3], [this.W, 4]]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * NP * 2 * k); b.needsUpdate = true; }
  }
  _write(e, o) {
    if (e.fa) e.fa(e.A); if (e.fb) e.fb(e.B); const A = e.A, dx = e.B.x - A.x, dy = e.B.y - A.y, dz = e.B.z - A.z, len = Math.hypot(dx, dy, dz) || 1e-3, J = e.j * len, q = e.t / e.life, K = e.k * e.f * (q < 0.7 ? 1 : (1 - q) / 0.3), P = this.P.array, off = e.o, y = e.y;
    for (let i = 0; i < NM; i++) { const t = i / (NM - 1), p = (o + i) * 6; let py = A.y + dy * t + off[i * 3 + 1] * J; if (y) { const f = y[0] + (y[1] - y[0]) * t + 0.03; if (py < f) py = f; } P[p] = P[p + 3] = A.x + dx * t + off[i * 3] * J; P[p + 1] = P[p + 4] = py; P[p + 2] = P[p + 5] = A.z + dz * t + off[i * 3 + 2] * J; }
    this._strip(o, NM, e.w, K, 1);
    for (let b = 0; b < BR; b++) {
      const s = o + NM + b * NB, on = b < e.br, r = (o + e.at[b]) * 6, bl = e.bl[b] * len, D = e.dir[b], gx = dx / len * 0.75 + D.x, gy = dy / len * 0.75 + D.y, gz = dz / len * 0.75 + D.z, t0 = e.at[b] / (NM - 1);
      for (let i = 0; i < NB; i++) { const t = on ? i / (NB - 1) : 0, p = (s + i) * 6, m = (NM + b * NB + i) * 3; let py = P[r + 1] + gy * bl * t + off[m + 1] * e.j * 1.3 * bl; if (y) { const f = y[0] + (y[1] - y[0]) * t0 + 0.03; if (py < f) py = f; } P[p] = P[p + 3] = P[r] + (on ? gx * bl * t + off[m] * e.j * 1.3 * bl : 0); P[p + 1] = P[p + 4] = on ? py : P[r + 1]; P[p + 2] = P[p + 5] = P[r + 2] + (on ? gz * bl * t + off[m + 2] * e.j * 1.3 * bl : 0); }
      this._strip(s, NB, e.w * 0.6, on ? K * 0.6 : 0, 0.05);
    }
  }
  // 줄 하나의 방향·굵기·세기 (tip: 끝에서 남는 세기)
  _strip(o, n, w, k, tip) {
    const P = this.P.array, T = this.T.array, W = this.W.array; for (let i = 0; i < n; i++) { const a = (o + Math.max(0, i - 1)) * 6, b = (o + Math.min(n - 1, i + 1)) * 6, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.hypot(x, y, z) || 1, p = (o + i) * 6, q = (o + i) * 8, t = i / (n - 1), f = 1 + (tip - 1) * t; T[p] = T[p + 3] = x / l; T[p + 1] = T[p + 4] = y / l; T[p + 2] = T[p + 5] = z / l; W[q] = -1; W[q + 4] = 1; W[q + 1] = W[q + 5] = w * (0.45 + 0.55 * f); W[q + 2] = W[q + 6] = k * f; W[q + 3] = W[q + 7] = 0; }
  }
}

// ---------- 길을 비추는 빛 ----------
const PV = /* glsl */ `attribute vec2 aP; varying vec2 vP; void main() { vP = aP; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const PF = /* glsl */ `
uniform vec4 uL[3]; uniform vec2 uK; varying vec2 vP; // 빛 셋: 자리 xy m · 높이 m · 세기, uK: 곱하는 몫 · 더하는 몫
void main() { float k = 0.0; for (int i = 0; i < 3; i++) { vec2 d = vP - uL[i].xy; float h = uL[i].z, q = 1.0 + dot(d, d) / (h * h); k += uL[i].w / (q * sqrt(q)); } k *= 1.0 - smoothstep(0.55, 1.0, max(abs(vP.x) / ${'8.0'}, abs(vP.y) / ${'11.0'}));
  gl_FragColor = vec4(vec3(0.70, 0.80, 1.0) * k * uK.x, 0.0); }`;
const NX = 4, NY = 11;
export class Pool {
  constructor(scene) {
    const n = (NX + 1) * (NY + 1), P = new Float32Array(n * 3), A = new Float32Array(n * 2), I = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const k = j * (NX + 1) + i; A[k * 2] = (i / NX - 0.5) * 16; A[k * 2 + 1] = (j / NY - 0.5) * 22; if (i < NX && j < NY) I.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1); }
    this.geo = new THREE.BufferGeometry(); this.P = new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('position', this.P); this.geo.setAttribute('aP', new THREE.BufferAttribute(A, 2)); this.geo.setIndex(I); this.A = A;
    this.L = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0)); this.K = new THREE.Vector2(1, 0); this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: PV, fragmentShader: PF, uniforms: { uL: { value: this.L }, uK: { value: this.K } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, ...KEEP }));
    this.mesh.name = 'arc-pool'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false; scene.add(this.mesh);
  }
  // 코스 s·옆 d를 가운데로 길 위에 깔기
  put(T, s, d, Q) { const P = this.P.array, A = this.A; for (let j = 0; j <= NY; j++) { const k0 = j * (NX + 1), q = along(T, s + A[k0 * 2 + 1], Q); for (let i = 0; i <= NX; i++) { const k = k0 + i, e = d - A[k * 2]; P[k * 3] = q.x - q.ty * e; P[k * 3 + 1] = q.z + 0.04; P[k * 3 + 2] = -(q.y + q.tx * e); } } this.P.needsUpdate = true; this.mesh.visible = true; }
}

// ---------- 지진 자국 ----------
// 나뭇가지처럼 퍼지는 무늬 넷 (그림 파일 없이 그려 둠)
let burnT = null;
function burnTex(size) {
  if (burnT) return burnT; const c = document.createElement('canvas'), N = size / 2; c.width = c.height = size; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, size, size); x.lineCap = 'round'; let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const twig = (px, py, a, len, w, dep) => { const n = Math.max(3, Math.round(len / (N * 0.02))); let X = px, Y = py, A = a; for (let i = 0; i < n; i++) { const st = len / n, k = 1 - i / n; A += (r() - 0.5) * 0.95; A += Math.sin(a - A) * 0.35; const X1 = X + Math.cos(A) * st, Y1 = Y + Math.sin(A) * st; x.strokeStyle = `rgba(255,255,255,${(0.35 + 0.65 * k) * (dep ? 0.75 : 1)})`; x.lineWidth = Math.max(0.6, w * (0.35 + 0.65 * k)); x.beginPath(); x.moveTo(X, Y); x.lineTo(X1, Y1); x.stroke(); X = X1; Y = Y1; if (dep < 3 && r() < 0.42) twig(X, Y, A + (r() < 0.5 ? -1 : 1) * (0.45 + 0.6 * r()), len * k * (0.3 + 0.35 * r()), w * 0.55 * (0.4 + 0.6 * k), dep + 1); } };
  for (let v = 0; v < 4; v++) { const cx = ((v % 2) + 0.5) * N, cy = (Math.floor(v / 2) + 0.5) * N; x.save(); x.beginPath(); x.rect((v % 2) * N, Math.floor(v / 2) * N, N, N); x.clip(); const m = 7 + v; for (let i = 0; i < m; i++) twig(cx, cy, ((i + r() * 0.7) / m) * TAU, N * (0.26 + 0.2 * r()), N * 0.011, 0); const g = x.createRadialGradient(cx, cy, 0, cx, cy, N * 0.2); g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.35, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - N / 2, cy - N / 2, N, N); x.restore(); }
  burnT = new THREE.CanvasTexture(c); burnT.colorSpace = THREE.NoColorSpace; burnT.anisotropy = 4; return burnT;
}
const BV = /* glsl */ `attribute vec4 iA; attribute vec3 iF, iR; attribute vec2 iB; varying vec2 vU; varying vec2 vT; void main() { float c = mod(iB.y, 2.0), r = floor(iB.y / 2.0); vU = (position.xy * 0.485 + 0.5 + vec2(c, r)) * 0.5; vT = vec2(iA.w, iB.x); gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + iR * position.x + iF * position.y, 1.0); }`; // iA 자리·나이 · iF·iR 앞·옆 반쪽 · iB 진하기·무늬
const BF = /* glsl */ `uniform sampler2D tB; uniform float uGain; varying vec2 vU, vT; void main() { float a = texture2D(tB, vU).r * vT.y, t = vT.x; float hot = exp(-t * 26.0), em = exp(-t * 3.4) * smoothstep(0.35, 0.95, a); if (a * (1.0 + hot) < 0.01) discard;
  gl_FragColor = vec4((vec3(0.72, 0.84, 1.0) * hot * 5.0 * a + vec3(1.0, 0.27, 0.05) * em * 1.5) * uGain, clamp(a * 0.92, 0.0, 0.9) * (1.0 - smoothstep(4.0, 6.0, t))); }`;
export class Burns {
  constructor(scene, low, max = 110) {
    this.max = low ? 64 : max; this.n = 0; this.i = 0; this.warm = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = (k) => new THREE.InstancedBufferAttribute(new Float32Array(this.max * k), k).setUsage(THREE.DynamicDrawUsage);
    this.A = at(4); this.F = at(3); this.R = at(3); this.B = at(2); g.setAttribute('iA', this.A); g.setAttribute('iF', this.F); g.setAttribute('iR', this.R); g.setAttribute('iB', this.B); g.instanceCount = 0; this.geo = g; this.U = { tB: { value: null }, uGain: { value: 1 } }; this.size = low ? 512 : 1024;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: BV, fragmentShader: BF, uniforms: this.U, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...KEEP })); this.mesh.name = 'burns'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false; scene.add(this.mesh);
  }
  clear() { this.n = this.i = 0; this.B.array.fill(0); this.geo.instanceCount = 0; this.mesh.visible = false; }
  // 코스 s·옆 d에 반지름 r m짜리 자국
  add(T, s, d, r, k, Q) {
    if (!this.U.tB.value) this.U.tB.value = burnTex(this.size); if (T.gap && T.inGap(s)) return; const a = R() * TAU, q0 = along(T, s - r, Q), z0 = q0.z, z1 = along(T, s + r, Q).z, q = along(T, s, Q), sl = (z1 - z0) / (2 * r), c = Math.cos(a) * r, n = Math.sin(a) * r, i = this.i; this.i = (i + 1) % this.max; this.n = Math.min(this.max, this.n + 1);
    const X = q.x - q.ty * d, Y = q.y + q.tx * d; this.A.array.set([X, q.z + 0.03, -Y, 0], i * 4); const ax = (f, l, o, arr) => arr.set([q.tx * f - q.ty * l, sl * f, -(q.ty * f + q.tx * l)], o); ax(c, n, i * 3, this.F.array); ax(-n, c, i * 3, this.R.array); this.B.array.set([k, Math.floor(R() * 4)], i * 2); for (const b of [this.F, this.R, this.B]) b.needsUpdate = true;
  }
  update(dt, gain) {
    if (!this.n) { if (this.warm > 0) { this.warm--; if (!this.U.tB.value) this.U.tB.value = burnTex(this.size); this.A.array.set([0, -500, 0, 9]); this.A.needsUpdate = true; this.geo.instanceCount = 1; this.mesh.visible = true; } else this.mesh.visible = false; return; }
    this.U.uGain.value = gain; let on = false; const A = this.A.array; for (let i = 0; i < this.n; i++) { A[i * 4 + 3] += dt; if (A[i * 4 + 3] < 6) on = true; } this.A.needsUpdate = true; this.geo.instanceCount = this.n; this.mesh.visible = on; if (!on) this.n = this.i = 0;
  }
}
