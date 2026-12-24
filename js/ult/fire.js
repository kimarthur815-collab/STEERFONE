// 불길 그림 (스포츠카 필살기 '불길' · 불이 옮겨 붙은 차)
//   불꽃: 3D 불 시뮬레이션으로 구운 낱장 64장(assets/fx/fire.webp — tools/fire)을 카메라를 보는 카드에 입힘. 카드는 바퀴 자국을 따라 촘촘히 세워서
//     뒤에서 보면 두 줄, 옆에서 보면 이어진 불의 벽. 움직임·꺼짐은 셰이더가 "붙은 때"로 셈 → 새로 생긴 것만 그래픽 카드로 보냄
//   바닥: 불빛이 비친 길 + 달궈진 타이어 자국 → 식으면 검게 그을림 · 뒷바퀴: 타이어를 감고 도는 불 고리 + 핥고 올라가는 불꽃
import * as THREE from 'three';
import { asset } from '../assets.js';
import { FIRE } from './sport.js';

// 값은 임시값. gap 불꽃 사이 m · tall 불꽃 키 m · grow 다 커지는 초 · fps 낱장 넘기는 빠르기 · cap 한꺼번에 있을 수 있는 수
const LOOK = { gap: { low: 0.8, mid: 0.6, high: 0.45 }, tall: [0.62, 1.1], grow: 0.1, fps: 38, cap: { low: 1100, mid: 1900, high: 2800 }, seg: 0.8, strip: 2600, half: 1.25, cool: 3 };
const WHEEL = { back: 1.4, side: 0.8, r: 0.33, w: 0.32 }; // 뒷바퀴 (js/carmodel/layout.js)
const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const RAMP = /* glsl */ `
vec3 ramp(float h) { // 불의 세기 0~1 → 색 (밝은 데는 화면 번짐이 받아서 빛남)
  vec3 c = mix(vec3(0.75, 0.045, 0.004), vec3(4.6, 0.86, 0.045), smoothstep(0.03, 0.36, h));
  c = mix(c, vec3(8.6, 3.3, 0.36), smoothstep(0.3, 0.7, h));
  return mix(c, vec3(11.5, 7.4, 2.6), smoothstep(0.68, 1.0, h));
}`;
const FV = /* glsl */ `
attribute vec4 iP; // 자리, 붙은 때
attribute vec4 iV; // 기우는 쪽 (화면 좌표 x, z), 키 m, 사는 초 (0이면 늘 그대로 — 차에 붙은 불)
attribute vec4 iK; // 씨앗, 폭 배율, 커지는 초, 세기 (0이면 안 그림)
uniform float uT; uniform float uFps;
varying vec2 vA; varying vec2 vB; varying vec4 vC;
vec2 cell(float f, vec2 q) { f = mod(f, 64.0); return vec2((mod(f, 8.0) + q.x) * 0.125, 1.0 - (floor(f * 0.125) + 1.0 - q.y) * 0.125); }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = vB = vec2(0.0); vC = vec4(0.0);
  float life = iV.w, age = uT - iP.w, on = step(1e-4, life), q = on * age / max(life, 1e-3);
  if (iK.w <= 0.0 || age < 0.0 || q >= 1.0) return;
  float sd = iK.x, grow = mix(1.0, smoothstep(-0.9, 1.0, age / max(iK.z, 1e-3)), on), die = on * smoothstep(0.45, 1.0, q);
  float H = iV.z * grow * (1.0 - 0.5 * die) * (0.93 + 0.07 * sin(uT * (5.0 + 4.0 * sd) + sd * 40.0)), W = iV.z * 0.66 * iK.y * (0.55 + 0.45 * grow) * (1.0 - 0.25 * die);
  vec2 lean = iV.xy * mix(1.0, exp(-age * 3.2), on);
  vec3 cam = cameraPosition - iP.xyz, up = vec3(lean.x, 1.0, lean.y);
  vec3 cu = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y); up = normalize(up / length(up) + cu * 0.22); // (위에서 내려다봐도 납작해지지 않게 카메라 위쪽으로 조금)
  vec3 side = cross(up, cam); float L = length(side); side = L > 1e-4 ? side / L : vec3(1.0, 0.0, 0.0);
  float d = length(cam - up * H * 0.35), near = smoothstep(0.8, 2.7, d);
  if (near <= 0.0) return;
  vec3 p = iP.xyz + side * position.x * W + up * (position.y - 0.02) * H;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  float f = uT * uFps * (0.85 + 0.35 * fract(sd * 7.0)) + sd * 64.0; vec2 uv = vec2(position.x + 0.5, position.y); if (fract(sd * 13.0) > 0.5) uv.x = 1.0 - uv.x; uv = mix(vec2(0.02), vec2(0.98), uv);
  vA = cell(floor(f), uv); vB = cell(floor(f) + 1.0, uv);
  vC = vec4(fract(f), clamp(die * 0.72 + (1.0 - grow) * 0.12, 0.0, 0.95), iK.w * near, 0.0);
}`;
const FF = /* glsl */ `
uniform sampler2D tF; uniform float uGain;
varying vec2 vA; varying vec2 vB; varying vec4 vC;
${RAMP}
void main() {
  float s = mix(texture2D(tF, vA).r, texture2D(tF, vB).r, clamp(vC.x, 0.0, 1.0)), h = clamp((s * s - vC.y * 0.6) / (1.0 - vC.y * 0.6), 0.0, 1.0); // (꺼질 땐 옅은 데부터)
  float a = smoothstep(0.0, 0.3, h) * vC.z; if (a < 0.004) discard;
  gl_FragColor = vec4(ramp(h) * (a * uGain), a * 0.62);
}`;
const GV = /* glsl */ `
attribute vec4 aG; // 가로 −1~1, 달려온 거리 m, 붙은 때, 세기
varying vec4 vG;
void main() { vG = aG; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const GF = /* glsl */ `
uniform float uT, uLife, uCool, uW, uGlow, uGain; uniform sampler2D tN;
varying vec4 vG;
${RAMP}
void main() {
  float x = clamp(vG.x, -1.0, 1.0), age = uT - vG.z; if (age < 0.0 || age > uLife + uCool || vG.w <= 0.0) discard;
  float m = x * uW, n = texture2D(tN, vec2(m * 0.31, vG.y * 0.17)).r, n2 = texture2D(tN, vec2(m * 1.9 + 0.3, vG.y * 0.83)).g; // m: 자국 가운데에서 옆으로 m
  float on = 1.0 - smoothstep(uLife * 0.5, uLife, age), born = smoothstep(0.0, 0.1, age), flick = 0.82 + 0.18 * sin(uT * 21.0 + vG.y * 1.9) * sin(uT * 12.7 + vG.y * 0.7);
  float edge = 1.0 - x * x, light = exp(-m * m * 3.1) * edge * edge * flick * (0.75 + 0.5 * n) * on; // 길에 비친 불빛
  float core = 1.0 - smoothstep(0.09, 0.2, abs(m) + (n2 - 0.5) * 0.12); // 타이어 폭만큼 달궈진 자국
  float hot = clamp(1.0 - age / (uLife * 1.15), 0.0, 1.0), heat = core * hot * hot * (0.35 + 0.9 * n2), burnt = core * smoothstep(0.0, 0.5, age) * (1.0 - smoothstep(uLife + uCool * 0.3, uLife + uCool, age));
  light *= uGlow;
  gl_FragColor = vec4((vec3(1.45, 0.42, 0.03) * light + ramp(clamp(heat, 0.0, 1.0)) * smoothstep(0.02, 0.3, heat) * 0.55 * uGain) * vG.w * born, clamp(burnt * 0.72 + light * 0.45 * born, 0.0, 1.0) * vG.w);
}`;
// 바퀴를 감고 도는 불 고리 (접지면 + 바깥 옆면) · 차 둘레 바닥에 비친 불빛
const WV = /* glsl */ `
attribute float iA;
varying vec3 vU;
void main() { vU = vec3(uv, iA); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const WF = /* glsl */ `
uniform float uT, uGain; uniform sampler2D tN;
varying vec3 vU;
${RAMP}
void main() {
  float a = texture2D(tN, vec2(vU.x * 2.0 + uT * 1.7, vU.y * 0.22 + uT * 0.31)).r, b = texture2D(tN, vec2(vU.x * 5.0 + uT * 3.1, vU.y * 0.5 - uT * 0.5)).g;
  float y = vU.y, e = y < 1.0 ? smoothstep(0.0, 0.2, y) : 1.0 - smoothstep(1.35, 2.0, y), h = clamp((a * 0.7 + b * 0.5 - 0.3) * 1.7, 0.0, 1.0) * e * vU.z;
  gl_FragColor = vec4(ramp(h) * (h * uGain), h * 0.5);
}`;
const PV = /* glsl */ `
attribute vec4 iQ; attribute vec4 iR; // 자리, 세기 · 보는 쪽 (cos, sin), 앞뒤·옆 반 길이 m
varying vec3 vP;
void main() { vP = vec3(position.xy, iQ.w); vec2 q = position.xy * iR.zw; gl_Position = projectionMatrix * viewMatrix * vec4(iQ.x + q.x * iR.x - q.y * iR.y, iQ.y, iQ.z + q.x * iR.y + q.y * iR.x, 1.0); }`;
const PF = /* glsl */ `
uniform float uGlow;
varying vec3 vP;
void main() { float r = clamp(1.0 - dot(vP.xy, vP.xy), 0.0, 1.0), l = r * r * vP.z * uGlow; gl_FragColor = vec4(vec3(1.2, 0.34, 0.025) * l, l * 0.4); }`;

const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const none = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
// 이어 붙는 잔무늬 (r 굵게, g 잘게)
function noiseTex(n = 128) {
  const d = new Uint8Array(n * n * 4), oct = (f, s) => { const g = new Float32Array(f * f).map((_, i) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }); return (x, y) => { const a = (x / n) * f, b = (y / n) * f, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = u * u * (3 - 2 * u), m = v * v * (3 - 2 * v), G = (p, q) => g[((q + f) % f) * f + ((p + f) % f)]; return (G(i, j) * (1 - k) + G(i + 1, j) * k) * (1 - m) + (G(i, j + 1) * (1 - k) + G(i + 1, j + 1) * k) * m; }; };
  const A = [oct(8, 1), oct(16, 2), oct(32, 3), oct(16, 4), oct(32, 5), oct(64, 6)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = 255 * (A[0](x, y) * 0.55 + A[1](x, y) * 0.3 + A[2](x, y) * 0.15); d[i + 1] = 255 * (A[3](x, y) * 0.45 + A[4](x, y) * 0.33 + A[5](x, y) * 0.22); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const S = 12; // 불꽃 하나의 숫자 수
class Cards { // 불꽃 카드 묶음
  constructor(scene, cap, mat, name) {
    this.cap = cap; this.A = new Float32Array(cap * S); this.buf = new THREE.InstancedInterleavedBuffer(this.A, S, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    [['iP', 0], ['iV', 4], ['iK', 8]].forEach(([n, o]) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, o))); g.instanceCount = cap;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; scene.add(this.mesh); this.at = 0; this.lo = cap; this.hi = 0; this.end = -1;
  }
  put(x, y, z, t, lx, lz, H, life, sd, w, grow, k) {
    const i = this.at, a = i * S, A = this.A; this.at = (i + 1) % this.cap; A[a] = x; A[a + 1] = y; A[a + 2] = z; A[a + 3] = t; A[a + 4] = lx; A[a + 5] = lz; A[a + 6] = H; A[a + 7] = life; A[a + 8] = sd; A[a + 9] = w; A[a + 10] = grow; A[a + 11] = k;
    if (i < this.lo) this.lo = i; if (i + 1 > this.hi) this.hi = i + 1; if (t + life > this.end) this.end = t + life;
  }
  send() { if (this.hi > this.lo) { this.buf.addUpdateRange(this.lo * S, (this.hi - this.lo) * S); this.buf.needsUpdate = true; this.lo = this.cap; this.hi = 0; } }
}

export class FireView {
  // tier: 그래픽 등급 ('min' 'low' 'mid' 'high' 'ultra')
  constructor(scene, tier = 'high') {
    const q = (this.q = tier === 'min' || tier === 'low' ? 'low' : tier === 'mid' ? 'mid' : 'high'); this.gap = LOOK.gap[q]; this.t = 0; this.cars = new Map(); this.warm = 0;
    const U = (this.U = { uT: { value: 0 }, uFps: { value: LOOK.fps }, tF: { value: none() }, tN: { value: noiseTex() }, uLife: { value: FIRE.life }, uCool: { value: LOOK.cool }, uW: { value: LOOK.half }, uGlow: { value: 1 }, uGain: { value: 1 } });
    const mat = (vs, fs, more = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: U, ...BLEND, ...more });
    const fm = mat(FV, FF, { side: THREE.DoubleSide }); this.trail = new Cards(scene, LOOK.cap[q], fm, 'fire'); this.body = new Cards(scene, 120, fm, 'fire-body');
    this.ready = new Promise((ok) => new THREE.TextureLoader().load(asset('assets/fx/fire.webp'), (t) => { t.format = THREE.RedFormat; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 1; U.tF.value = t; ok(); }, undefined, () => { console.warn('fire texture'); ok(); }));
    // 바닥 띠
    const n = LOOK.strip, g = (this.sg = new THREE.BufferGeometry()), idx = new Uint32Array(n * 6); this.sp = new Float32Array(n * 12); this.sa = new Float32Array(n * 16);
    for (let i = 0; i < n; i++) idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aG', new THREE.BufferAttribute(this.sa, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.strip = new THREE.Mesh(g, mat(GV, GF, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.strip.name = 'fire-ground'; this.strip.frustumCulled = false; this.strip.renderOrder = 1; this.strip.visible = false; scene.add(this.strip); this.si = 0; this.sn = 0; this.sr = []; this.stripEnd = -1;
    // 바퀴 불 고리: 접지면(uv.y 0~1) → 바깥 옆면(1~2)
    { const N = 28, P = [], T = [], I = [], R = WHEEL.r + 0.012, w = WHEEL.w / 2; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(-w, c * R, s * R, w + 0.012, c * R, s * R, w + 0.012, c * R * 0.66, s * R * 0.66); T.push(i / N, 0, i / N, 1, i / N, 2); if (i < N) { const k = i * 3; I.push(k, k + 1, k + 4, k, k + 4, k + 3, k + 1, k + 2, k + 5, k + 1, k + 5, k + 4); } }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); wg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); wg.setIndex(I); this.wa = new THREE.InstancedBufferAttribute(new Float32Array(8), 1).setUsage(THREE.DynamicDrawUsage); wg.setAttribute('iA', this.wa);
      this.ring = new THREE.InstancedMesh(wg, mat(WV, WF, { side: THREE.DoubleSide }), 8); this.ring.name = 'fire-wheel'; this.ring.frustumCulled = false; this.ring.renderOrder = 3; this.ring.visible = false; this.ring.count = 0; scene.add(this.ring); }
    // 차 둘레 바닥 불빛
    { const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); pg.setIndex([0, 2, 1, 0, 3, 2]); this.pq = new THREE.InstancedBufferAttribute(new Float32Array(32), 4).setUsage(THREE.DynamicDrawUsage); this.pr = new THREE.InstancedBufferAttribute(new Float32Array(32), 4).setUsage(THREE.DynamicDrawUsage); pg.setAttribute('iQ', this.pq); pg.setAttribute('iR', this.pr); pg.instanceCount = 0;
      this.pool = new THREE.Mesh(pg, mat(PV, PF, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.pool.name = 'fire-pool'; this.pool.frustumCulled = false; this.pool.renderOrder = 1; this.pool.visible = false; scene.add(this.pool); }
    this.pn = this.rn = 0; this.gain = 1;
  }
  get meshes() { return [this.trail.mesh, this.body.mesh, this.strip, this.ring, this.pool]; }
  clear() { for (const c of [this.trail, this.body]) { c.A.fill(0); c.lo = 0; c.hi = c.cap; c.send(); c.end = -1; c.mesh.visible = false; } this.sn = this.si = 0; this.sr.length = 0; this.stripEnd = -1; this.sg.setDrawRange(0, 0); this.strip.visible = this.ring.visible = this.pool.visible = false; this.cars.clear(); }

  // 바닥 띠 한 칸: 앞 점 → 이 점 (E: 그 바퀴의 줄)
  _seg(E, x, y, z, k) {
    const L = E.s; if (!L || Math.hypot(x - L.x, z - L.z) > 9 || Math.abs(y - L.y) > 1.2) { E.s = { x, y, z, l: null, t: this.t, k: 0 }; return; }
    const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz); if (d < LOOK.seg) return;
    const nx = (-dz / d) * LOOK.half, nz = (dx / d) * LOOK.half, l0 = L.l || [L.x + nx, L.z + nz, L.x - nx, L.z - nz], l1 = [x + nx, z + nz, x - nx, z - nz], i = this.si, y0 = L.y + 0.055, y1 = y + 0.055, d1 = (E.d = (E.d || 0) + d) , d0 = d1 - d;
    this.sp.set([l0[0], y0, l0[1], l0[2], y0, l0[3], l1[0], y1, l1[1], l1[2], y1, l1[3]], i * 12); this.sa.set([-1, d0, L.t, L.k, 1, d0, L.t, L.k, -1, d1, this.t, k, 1, d1, this.t, k], i * 16);
    const r = this.sr[this.sr.length - 1]; if (r && r[0] + r[1] === i) r[1]++; else this.sr.push([i, 1]);
    this.si = (i + 1) % LOOK.strip; this.sn = Math.min(LOOK.strip, this.sn + 1); this.stripEnd = this.t + FIRE.life + LOOK.cool; E.s = { x, y, z, l: l1, t: this.t, k };
  }

  // 한 프레임: list = [[그림, 보기]] (js/scene.js), W = js/env/wreck.js (불티·연기·소리), expo = 지금 화면 노출 (js/env/post.js)
  update(list, dt, W, expo = 0.387) {
    this.t += dt; const t = (this.U.uT.value = this.t); this.pn = this.rn = 0; this.body.at = 0; let any = false;
    { const L = W.uni.uSun.value, A = W.uni.uAmb.value, e = 0.387 / Math.max(0.05, expo); this.gain = this.U.uGain.value = Math.min(1.1, e ** 0.9); this.U.uGlow.value = (1.15 / (1 + 0.32 * Math.max(0, L.y * 0.8 + A.y))) * Math.min(1.1, e ** 1.1); } // 화면 노출(밤일수록 밝게 봄)에 맞춰 불이 하얗게 뭉개지지 않게 · 길에 비친 불빛은 밝은 낮엔 옅게
    list.forEach(([g, v], k) => {
      let E = this.cars.get(k); const live = !!g && !!v && !v.gone, on = live && !!v.ult && car(g), hot = live && !!v.burn;
      if (!E) { if (!on && !hot) return; this.cars.set(k, (E = { k: 0, b: 0, w: [{ d: 0 }, { d: 0 }], x: v.x, y: v.y, sm: 0, em: 0 })); }
      E.k = clamp(E.k + (on ? dt / 0.12 : -dt / 0.35), 0, 1); E.b = clamp(E.b + (hot ? dt / 0.15 : -dt / 0.5), 0, 1);
      if (!live) { E.w[0].s = E.w[1].s = null; E.w[0].p = E.w[1].p = null; return; }
      const far = Math.hypot(v.x - W.view.x, v.y + W.view.z) > 320; if (far) return;
      if (E.k > 0 || on) this._car(E, g, v, dt, W, on); else { E.w[0].s = E.w[1].s = null; E.w[0].p = E.w[1].p = null; }
      if (E.b > 0) this._burning(E, g, v, dt, W);
      if (on && !E.on) this._ignite(E, v, W); E.on = on; any = true;
    });
    if (this.warm > 0 && --this.warm >= 0) { for (const m of this.meshes) m.visible = true; this.ring.count = 1; this.pool.geometry.instanceCount = 1; this.sg.setDrawRange(0, 6); if (this.warm > 0) return; }
    // 보내기
    const b = this.body; for (let i = b.at; i < (b.was || 0); i++) b.A[i * S + 11] = 0; if (b.at || b.was) { b.buf.clearUpdateRanges(); b.lo = 0; b.hi = Math.max(b.at, b.was || 0); b.send(); } b.was = b.at; b.mesh.visible = b.at > 0; b.mesh.geometry.instanceCount = Math.max(1, b.at);
    this.trail.send(); this.trail.mesh.visible = this.trail.end > t; this.strip.visible = this.stripEnd > t;
    if (this.sr.length) { const P = this.sg.attributes.position, A = this.sg.attributes.aG; for (const [a, n] of this.sr) { P.addUpdateRange(a * 12, n * 12); A.addUpdateRange(a * 16, n * 16); } this.sr.length = 0; P.needsUpdate = A.needsUpdate = true; this.sg.setDrawRange(0, this.sn * 6); }
    this.ring.count = this.rn; this.ring.visible = this.rn > 0; if (this.rn) { this.ring.instanceMatrix.needsUpdate = true; this.wa.needsUpdate = true; }
    this.pool.geometry.instanceCount = this.pn; this.pool.visible = this.pn > 0; if (this.pn) this.pq.needsUpdate = this.pr.needsUpdate = true;
    return any;
  }
  _glow(v, x, y, z, k, a, b) { if (this.pn >= 8) return; const i = this.pn++, c = Math.cos(v.heading), s = Math.sin(v.heading); this.pq.array.set([x, y + 0.05, z, k * (0.85 + 0.15 * Math.sin(this.t * 19 + i) * Math.sin(this.t * 31))], i * 4); this.pr.array.set([c, -s, a, b], i * 4); }

  // 필살기를 쓰는 스포츠카: 뒷바퀴 불 + 지나간 자리 불길
  _car(E, g, v, dt, W, on) {
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading), sp = Math.hypot(v.u || 0, v.v || 0), vx = (v.u || 0) * ch - (v.v || 0) * sh, vy = (v.u || 0) * sh + (v.v || 0) * ch, k = E.k * E.k * (3 - 2 * E.k), air = !!v.air, sp1 = Math.sin(v.pitch || 0), t = this.t;
    const back = Math.min(1.5, sp * 0.026), lx = -(vx / (sp || 1)) * back, lz = (vy / (sp || 1)) * back, M = _m, fx = W.fx.main, sg = Math.sqrt(this.gain);
    g.updateWorldMatrix(true, false);
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, w = E.w[i], ox = -WHEEL.back * ch - sd * WHEEL.side * -sh, oy = -WHEEL.back * sh + sd * -WHEEL.side * ch; // sd +1 오른쪽
      const x = v.x + ox, y = v.y + oy, z = v.z - WHEEL.back * sp1; // 바퀴가 땅에 닿은 자리 (게임 좌표)
      // 1) 지나간 자리에 불꽃을 세움
      if (on && !air) {
        this._seg(w, x, z, -y, 1); if (W.skids) W.skids.add(`ult${E.id ?? (E.id = ++ID)}${i}`, x, z, -y, 1, sp * dt * 2 + 0.5);
        const p = w.p; if (p && Math.hypot(x - p.x, y - p.y) < 9) { const L = Math.hypot(x - p.x, y - p.y); let d = w.left ?? 0; for (; d <= L; d += this.gap) { const f = L > 1e-4 ? d / L : 1, big = Math.random(), H = LOOK.tall[0] + (LOOK.tall[1] - LOOK.tall[0]) * big * big; this.trail.put(p.x + (x - p.x) * f + rand(-0.09, 0.09), p.z + (z - p.z) * f + 0.01, -(p.y + (y - p.y) * f) + rand(-0.09, 0.09), t - dt * (1 - f), (vx / (sp || 1)) * 0.5, (-vy / (sp || 1)) * 0.5, H, FIRE.life * rand(0.72, 1), Math.random(), rand(0.85, 1.25), LOOK.grow, 1); } w.left = d - L; } else w.left = 0;
        w.p = { x, y, z };
      } else { w.p = null; w.s = null; }
      // 2) 바퀴를 감은 불 고리
      if (this.rn < 8) { const r = this.rn++; M.copy(g.matrixWorld).multiply(_a.makeTranslation(sd * WHEEL.side, WHEEL.r, WHEEL.back)); if (sd < 0) M.multiply(_b.makeRotationY(Math.PI)); this.ring.setMatrixAt(r, M); this.wa.array[r] = k; }
      // 3) 바퀴에서 핥고 올라가는 불꽃 (차와 같이 움직임 — 빠를수록 뒤로 눕음)
      const put = (dx, dy, dz, H, wd, s, kk = 1) => { _v.set(sd * (WHEEL.side + dx), dy, WHEEL.back + dz).applyMatrix4(g.matrixWorld); this.body.put(_v.x, _v.y, _v.z, 0, lx, lz, H * (0.35 + 0.65 * k), 0, (s + i * 0.37) % 1, wd, 0, k * kk); };
      put(0.2, 0.0, 0.02, 1.05, 0.85, 0.13); put(0.2, 0.1, 0.3, 1.2, 0.9, 0.41); put(0.04, 0.0, 0.46, 1.1, 1.05, 0.67); put(-0.14, 0.0, 0.4, 0.85, 0.95, 0.29); if (this.q !== 'low') { put(0.24, 0.32, 0.16, 0.8, 0.75, 0.83); put(0.12, 0.0, 0.7, 0.95, 1.0, 0.05); }
      // 4) 불티: 바퀴에서 뒤로 튀어 오름
      w.em = (w.em || 0) + dt * k * (this.q === 'low' ? 22 : 44) * (0.4 + Math.min(1, sp / 25));
      while (w.em >= 1) { w.em -= 1; const h = Math.random(), h1 = rand(0.6, 0.97), j = Math.random() * dt; // (차를 거의 따라오며 떠오름)
        fx.spark.emit(x - vx * j + rand(-0.15, 0.15), z + rand(0.05, 0.45), -(y - vy * j) + rand(-0.15, 0.15), vx * h1 + rand(-1.4, 1.4), rand(0.8, 3.8), -vy * h1 + rand(-1.4, 1.4), rand(0.3, 0.8), rand(0.014, 0.028), 0.006, (6 + 3 * h) * sg, (1.7 + 1.6 * h) * sg, (0.2 + 0.3 * h) * sg, 1, 0.12, z + 0.02); }
    }
    this._glow(v, v.x - 1.5 * ch, v.z - 1.5 * sp1, -(v.y - 1.5 * sh), k * (air ? 0.3 : 1), 2.6, 2.3);
    // 5) 옅은 검은 연기 (불길 위로)
    if (this.q !== 'low' && on && !air) { E.sm += dt * 16; while (E.sm >= 1) { E.sm -= 1; const s = Math.random() < 0.5 ? -1 : 1, j = Math.random() * dt; fx.smoke.emit(v.x - WHEEL.back * ch + s * WHEEL.side * sh - vx * j, v.z + rand(0.5, 0.9), -(v.y - WHEEL.back * sh - s * WHEEL.side * ch - vy * j), vx * 0.08 + rand(-0.4, 0.4), rand(1.0, 1.9), -vy * 0.08 + rand(-0.4, 0.4), rand(1.3, 2.4), 0.35, rand(1.5, 2.4), 0.045, 0.04, 0.038, 0.2, -0.03); } }
  }
  // 불이 옮겨 붙은 차: 몸 아래 둘레에서 불꽃 + 검은 연기
  _burning(E, g, v, dt, W) {
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading), sp = Math.hypot(v.u || 0, v.v || 0), vx = (v.u || 0) * ch - (v.v || 0) * sh, vy = (v.u || 0) * sh + (v.v || 0) * ch, k = E.b, fx = W.fx.main, sg = Math.sqrt(this.gain), small = g.rc || g.runner || g.bike;
    const back = Math.min(1.3, sp * 0.03), lx = -(vx / (sp || 1)) * back, lz = (vy / (sp || 1)) * back, L = g.horse || g.sled ? 0.9 : small ? 0.45 : 1.75, D = g.horse || g.sled || small ? 0.28 : 0.86, H = small ? 0.75 : 1; g.updateWorldMatrix(true, false);
    const car = L > 1, at = car ? HOT_CAR : HOT_BODY, n = this.q === 'low' ? 6 : at.length;
    for (let i = 0; i < n; i++) { const [a, y, b, h, s] = at[i]; _v.set(a * D, y, b * L).applyMatrix4(g.matrixWorld); this.body.put(_v.x, _v.y, _v.z, 0, lx, lz, H * h * (0.3 + 0.7 * k), 0, s, 1.05, 0, k); }
    this._glow(v, v.x, v.z, -v.y, k * 0.85, small ? 1.6 : 3, small ? 1.4 : 2);
    E.sm2 = (E.sm2 || 0) + dt * 20 * k; while (E.sm2 >= 1) { E.sm2 -= 1; const j = Math.random() * dt; fx.smoke.emit(v.x - vx * j + rand(-0.5, 0.5), v.z + rand(0.4, 1), -(v.y - vy * j) + rand(-0.5, 0.5), vx * 0.15 + rand(-0.4, 0.4), rand(0.9, 1.8), -vy * 0.15 + rand(-0.4, 0.4), rand(1, 1.9), 0.35, rand(1.3, 2.1), 0.05, 0.045, 0.042, 0.3, -0.03); }
    E.em = (E.em || 0) + dt * 26 * k; while (E.em >= 1) { E.em -= 1; const h = Math.random(); fx.spark.emit(v.x + rand(-0.8, 0.8), v.z + rand(0.1, 0.6), -v.y + rand(-0.8, 0.8), vx * rand(0.3, 0.7) + rand(-1, 1), rand(0.8, 3), -vy * rand(0.3, 0.7) + rand(-1, 1), rand(0.3, 0.8), rand(0.016, 0.03), 0.006, (6 + 3 * h) * sg, (1.7 + 1.6 * h) * sg, (0.2 + 0.3 * h) * sg, 1, 0.12, v.z + 0.02); }
  }
  // 켜는 순간: 두 뒷바퀴에서 불이 확 퍼짐
  _ignite(E, v, W) {
    const ch = Math.cos(v.heading), sh = Math.sin(v.heading), vx = (v.u || 0) * ch - (v.v || 0) * sh, vy = (v.u || 0) * sh + (v.v || 0) * ch, t = this.t, fx = W.fx.main, sg = Math.sqrt(this.gain);
    for (const sd of [-1, 1]) {
      const x = v.x - WHEEL.back * ch + sd * WHEEL.side * sh, y = v.y - WHEEL.back * sh - sd * WHEEL.side * ch;
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + rand(-0.3, 0.3), r = rand(0.25, 0.8); this.trail.put(x + Math.cos(a) * r, v.z + 0.01, -(y + Math.sin(a) * r), t, Math.cos(a) * 0.9, -Math.sin(a) * 0.9, rand(0.9, 1.5), rand(0.5, 0.95), Math.random(), rand(1, 1.4), 0.09, 1); }
      for (let i = 0; i < 34; i++) { const a = Math.random() * 6.283, o = rand(1.5, 7), h = Math.random(); fx.spark.emit(x, v.z + 0.15, -y, vx * 0.7 + Math.cos(a) * o, rand(1.5, 6), -vy * 0.7 + Math.sin(a) * o, rand(0.35, 0.9), rand(0.022, 0.045), 0.008, (7 + 3 * h) * sg, (2 + 2 * h) * sg, (0.3 + 0.4 * h) * sg, 1, 0.7, v.z + 0.02); }
    }
    W.sounds.push({ k: 'fire-on', x: v.x, y: v.y, gain: 1, rate: 1 });
  }
}
const car = (g) => !(g.classic || g.horse || g.rc || g.runner || g.sled || g.bike || g.bit); // 스포츠카 모습인가
let ID = 0;
// 불이 옮겨 붙은 자리 [옆, 높이, 뒤, 키, 씨앗] (옆·뒤는 몸 크기의 배): 차 = 뒤 범퍼와 바퀴 둘레, 그 밖 = 발밑 둘레
const HOT_CAR = [[-0.72, 0.12, 1.2, 1.25, 0.31], [0.66, 0.1, 1.22, 1.35, 0.77], [-0.08, 0.05, 1.24, 1.1, 0.52], [1.14, 0.05, 0.78, 1.15, 0.08], [-1.14, 0.05, 0.8, 1.05, 0.9], [1.13, 0.05, -0.66, 0.85, 0.45], [-1.13, 0.05, -0.7, 0.9, 0.2], [0.3, 0.3, 1.22, 0.9, 0.63]];
const HOT_BODY = [[-1, 0.02, -0.5, 0.95, 0.31], [1, 0.02, -0.4, 1.05, 0.77], [-0.9, 0.02, 0.5, 1.1, 0.52], [0.9, 0.02, 0.6, 1.0, 0.08], [0, 0.02, 0.95, 1.2, 0.9], [0.1, 0.05, 0.1, 0.9, 0.45]];
const _v = new V(), _m = new THREE.Matrix4(), _a = new THREE.Matrix4(), _b = new THREE.Matrix4();
