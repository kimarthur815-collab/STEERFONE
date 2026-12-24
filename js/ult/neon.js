// 마라토너 필살기 '잔상' 그림 (규칙은 js/ult/runner.js):
//   지난 0.6초의 뼈 자세와 자리를 기억해 두고, 몸 뒤로 정해진 거리마다 그때 모습 그대로의 잔상을 세움 (그래픽 카드가 자세 그림 한 장을 읽어 한 번에 그림)
//   잔상은 색이 갈라지듯 왼쪽은 청록, 오른쪽은 분홍으로 벌어지며 둘 다 보라로 사라짐 → 뒤에서 봐도 달리는 사람을 안 가림
//   + 손·발에서 흘러나오는 빛줄기 + 길에 번지는 빛 + 딛는 자리의 빛 고리 + 등뼈와 팔다리에 켜지는 선 (js/horse/rider.js) + 화면 색 (js/env/post.js uNeo). 앞차를 넘을 때 뜬 높이도 여기서 정함 (보이는 자리만으로 셈)
import * as THREE from 'three';
import { RUSH, rushIn, rushHop, rushTreads } from './runner.js';

const V = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); }, rand = (a, b) => a + Math.random() * (b - a);
export const NEON = {
  n: { low: 4, mid: 6, high: 8 }, first: 1.05, gap: 0.95, more: 0.05, // 잔상 쌍의 수 · 첫 잔상까지 m · 사이 m · 뒤로 갈수록 더 벌어지는 m
  wide: [0.24, 0.14, 1.5], // 옆으로 벌어지는 만큼: 처음 · 1m 뒤마다 · 많아야 m
  line: { len: 26, w: [0.030, 0.030, 0.036, 0.036], wide: [0.0, 0.135, 1.7] }, // 빛줄기 길이 m · 반 두께 (왼손·오른손·왼발·오른발) · 옆으로 벌어지는 만큼
  road: { len: 20, w: 1.7 }, // 길에 번지는 빛
  burst: 0.055, end: 0.5, // 터져 나가는 때 (켠 뒤 초, 게임 시간) · 끝날 때 잔상이 몸으로 모이는 초
};
const HIST = 110, NB = 17, ROW = NB * 3, F = NB * 12, PTS = 4, MAXG = 34, LK = 34, RK = 22, RINGS = 14;
const NEON_GLSL = /* glsl */ `
vec3 neon(float sd, float a) { a = clamp(a, 0.0, 1.0); // sd −1 청록 쪽 · 1 분홍 쪽, a 나이 (둘 다 보라로)
  vec3 l = mix(vec3(0.00, 0.82, 1.00), vec3(0.01, 0.30, 1.25), smoothstep(0.05, 0.55, a)), r = mix(vec3(1.20, 0.03, 0.46), vec3(0.95, 0.04, 1.00), smoothstep(0.05, 0.55, a)); return mix(mix(l, r, smoothstep(-0.75, 0.75, sd)), vec3(0.36, 0.08, 1.25), smoothstep(0.55, 1.0, a)); }
float h1(float x) { return fract(sin(x * 127.1 + 3.7) * 43758.5453); }`;
// ---------- 잔상 ----------
const GV = /* glsl */ `
attribute vec4 skinIndex, skinWeight, iG; // 자세 줄 · 나이 0~1 · 진하기 · 씨앗 (음수면 왼쪽)
uniform highp sampler2D tB; uniform mat4 uBP; uniform float uT; uniform vec3 uCamR; varying vec3 vN, vP; varying vec4 vG; varying float vY;
${NEON_GLSL}
void main() {
  vec4 p = vec4(position, 1.0), a = vec4(0.0), b = vec4(0.0), c = vec4(0.0); int r = int(iG.x + 0.5);
  for (int k = 0; k < 4; k++) { float w = skinWeight[k]; if (w > 0.001) { int x = int(skinIndex[k] + 0.5) * 3; a += w * texelFetch(tB, ivec2(x, r), 0); b += w * texelFetch(tB, ivec2(x + 1, r), 0); c += w * texelFetch(tB, ivec2(x + 2, r), 0); } }
  vec3 q = vec3(dot(a, p), dot(b, p), dot(c, p)); vN = normalize(vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal))); vY = (uBP * p).y; vG = iG;
  float bd = floor(vY * 15.0), tk = floor(uT * 13.0), g = smoothstep(0.25, 1.0, iG.y); q += uCamR * (h1(bd * 1.7 + tk * 0.37 + iG.w) - 0.5) * step(0.62, h1(bd * 0.9 + iG.w * 3.1 + tk * 0.11)) * g * 0.7; // 오래된 잔상은 가로로 어긋남
  q += vN * (0.006 + 0.02 * iG.y); vP = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}`;
const GF = /* glsl */ `
uniform float uT, uGain, uSolid; varying vec3 vN, vP; varying vec4 vG; varying float vY;
${NEON_GLSL}
void main() {
  vec3 d = cameraPosition - vP; float D = length(d), nv = abs(dot(normalize(vN), d / D)), rim = pow(1.0 - nv, 1.9), ag = vG.y;
  float cut = h1(floor(vY * 24.0) + floor(abs(vG.w) * 97.0)), a = smoothstep(ag * 1.3 - 0.45, ag * 1.3 - 0.25, cut); if (a < 0.02) discard; // 낡으면 가로로 잘려 나감
  float scan = 0.5 + 0.5 * sin(vY * 210.0 - uT * 26.0), body = 0.15 + 0.11 * scan;
  a *= (body + 1.05 * rim) * vG.z * smoothstep(1.0, 2.9, D); vec3 c = neon(sign(vG.w), ag + 0.10 * (0.95 - vY)); c = mix(c, vec3(1.0), 0.18 * rim * rim * (1.0 - ag));
  gl_FragColor = vec4(c * a * uGain, clamp(a * uSolid, 0.0, 0.85));
}`;
// ---------- 빛줄기 (손·발·머리·등) ----------
const LV = /* glsl */ `
attribute vec3 aT; attribute vec4 aS; // 가는 쪽 · 옆(±1), 나이 0~1, 반 두께, 왼쪽 −1 오른쪽 1
varying vec4 vS; varying float vD;
void main() { vec3 v = cameraPosition - position; vD = length(v); vec3 s = cross(aT, v); float l = length(s); s = l > 1e-5 ? s / l : vec3(0.0); float w = aS.z * (0.55 + 0.9 * smoothstep(0.0, 0.25, aS.y)) * (1.0 - 0.55 * aS.y) * 2.6; vS = aS; gl_Position = projectionMatrix * viewMatrix * vec4(position + s * aS.x * w, 1.0); }`;
const LF = /* glsl */ `
uniform float uGain, uOn; varying vec4 vS; varying float vD;
${NEON_GLSL}
void main() { float x = abs(vS.x), core = exp(-x * x * 26.0), halo = pow(max(0.0, 1.0 - x), 2.4) * 0.30, f = pow(1.0 - vS.y, 1.35) * smoothstep(0.0, 0.03, vS.y) * uOn * smoothstep(0.7, 2.6, vD);
  vec3 c = neon(vS.w, vS.y); gl_FragColor = vec4((c * (core + halo) + vec3(0.30) * core * core * core * (1.0 - vS.y)) * f * uGain, (core + halo) * f); }`;
// ---------- 길에 번지는 빛 ----------
const RV = /* glsl */ `attribute vec3 aS; varying vec3 vS; void main() { vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RF = /* glsl */ `
uniform float uGain, uOn; varying vec3 vS;
${NEON_GLSL}
void main() { float x = vS.x, k = exp(-x * x * 4.2) * (1.0 - smoothstep(0.75, 1.0, abs(x))) * pow(max(0.0, 1.0 - vS.y), 1.7) * vS.z * uOn; gl_FragColor = vec4(neon(x * 1.3, vS.y) * k * uGain, k * 0.5); }`;
// ---------- 빛 고리 (딛는 자리 · 켜는 순간) ----------
const OV = /* glsl */ `attribute float iC; attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vB; void main() { vQ = position.xy; vB = iB; vec2 q = position.xy * iB.x; float c = cos(iA.w), s = sin(iA.w); gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(q.x, (q.x * c - q.y * s) * iC, q.y), 1.0); }`; // iA 자리 · 길이 뻗은 쪽, iB 반지름 · 진하기 · 색 · 얇기, iC 그쪽 기울기
const OF = /* glsl */ `
uniform float uGain; varying vec2 vQ; varying vec4 vB;
${NEON_GLSL}
void main() { float r = length(vQ), w = vB.w, k = exp(-pow((r - 0.86) / w, 2.0)) + 0.05 * step(r, 0.86) * r; if (r > 1.0) discard; gl_FragColor = vec4(neon(vB.z, 0.0) * k * vB.y * uGain, k * vB.y); }`;
const ADD = { blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }, BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...ADD }, LIGHT = { ...BLEND, blendDst: THREE.OneFactor }; // (알파는 더하기만 함: 1을 넘는 만큼 '색을 지킬 곳'이라는 표시 — js/env/post.js uNeo)
const _m = new THREE.Matrix4(), _a = new V(), _b = new V(), _c = new V(), _box = {};

export class NeonView {
  constructor(scene, tier = 'high') {
    this.scene = scene; this.q = tier === 'min' || tier === 'low' ? 'low' : tier === 'mid' ? 'mid' : 'high'; this.n = NEON.n[this.q]; this.cars = new Map(); this.t = 0; this.warm = 0; this.near = 0; this.kick = 0; this.dc = 0;
    this.uT = { value: 0 }; this.uG = { value: 1 }; this.uCamR = { value: new V(1, 0, 0) }; this.rings = [];
    const og = new THREE.InstancedBufferGeometry(); og.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); og.setIndex([0, 1, 2, 0, 2, 3]); this.oA = ['iA', 'iB'].map((k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 4), 4).setUsage(THREE.DynamicDrawUsage); og.setAttribute(k, b); return b; }); { const b = new THREE.InstancedBufferAttribute(new Float32Array(RINGS), 1).setUsage(THREE.DynamicDrawUsage); og.setAttribute('iC', b); this.oA.push(b); }
    this.oUG = { value: 1 }; this.ring = new THREE.Mesh(og, new THREE.ShaderMaterial({ vertexShader: OV, fragmentShader: OF, uniforms: { uGain: this.oUG }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...LIGHT })); this.ring.frustumCulled = false; this.ring.visible = false; this.ring.renderOrder = 3; this.ring.name = 'neon-ring'; scene.add(this.ring);
  }
  get meshes() { const L = [this.ring]; if (this.mesh) L.push(this.mesh); for (const E of this.pool || []) L.push(E.line, E.road); return L; }
  clear() { for (const E of this.cars.values()) this._drop(E); this.cars.clear(); this.rings.length = 0; this.near = this.kick = 0; this.ring.visible = false; if (this.mesh) this.mesh.visible = false; }
  _drop(E) { E.use = false; E.line.visible = E.road.visible = false; if (E.g) { E.g.rush = E.g.vault = E.g.userData.th = 0; const n = E.g.man && E.g.man.mat.userData.neon; if (n) n.value.x = 0; } E.g = null; }
  // 잔상 그물 (마라토너 모델이 오면 한 번만): 먼 모양 + 자세 그림
  _build(kit) {
    const src = kit.geo[1], g = new THREE.InstancedBufferGeometry(); g.setIndex(src.index); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, src.attributes[k]);
    this.iG = new THREE.InstancedBufferAttribute(new Float32Array(MAXG * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iG', this.iG); g.instanceCount = 0;
    this.data = new Float32Array(ROW * MAXG * 4); this.tex = new THREE.DataTexture(this.data, ROW, MAXG, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    const bp = new THREE.Matrix4().makeTranslation(...kit.rest[kit.names[0]].toArray()).multiply(kit.inv[1][0]).multiply(kit.bind[1]); this.uSolid = { value: 0.5 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: GV, fragmentShader: GF, uniforms: { tB: { value: this.tex }, uBP: { value: bp }, uT: this.uT, uGain: this.uG, uSolid: this.uSolid, uCamR: this.uCamR }, ...BLEND })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; this.mesh.name = 'neon-ghosts'; this.scene.add(this.mesh); this.kit = kit;
  }
  _slot() {
    if (!this.pool) this.pool = []; let E = this.pool.find((e) => !e.use); if (E) { E.use = true; return E; }
    const strip = (n, m, size) => { const g = new THREE.BufferGeometry(), I = []; for (let e = 0; e < m; e++) for (let i = 0; i < n - 1; i++) { const q = (e * n + i) * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } g.setIndex(I); const at = (k, s) => { const b = new THREE.BufferAttribute(new Float32Array(n * m * 2 * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }; return [g, at('position', 3), ...size.map(([k, s]) => at(k, s))]; };
    const [lg, lp, lt, ls] = strip(LK, PTS, [['aT', 3], ['aS', 4]]), [rg, rp, rs] = strip(RK, 1, [['aS', 3]]), on = { value: 0 }, rG = { value: 1 }, lG = { value: 1 };
    const line = new THREE.Mesh(lg, new THREE.ShaderMaterial({ vertexShader: LV, fragmentShader: LF, uniforms: { uGain: lG, uOn: on }, side: THREE.DoubleSide, ...LIGHT })), road = new THREE.Mesh(rg, new THREE.ShaderMaterial({ vertexShader: RV, fragmentShader: RF, uniforms: { uGain: rG, uOn: on }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...LIGHT }));
    for (const m of [line, road]) { m.frustumCulled = false; m.visible = false; this.scene.add(m); } line.renderOrder = 6; road.renderOrder = 2; line.name = 'neon-line'; road.name = 'neon-road';
    E = { use: true, line, road, lp, lt, ls, rp, rs, on, rG, lG, T: new Float64Array(HIST), L: new Float64Array(HIST), M: new Float32Array(HIST * F), P: new Float32Array(HIST * PTS * 3), R: new Float32Array(HIST * 3), n: 0, i: -1, out: new Float32Array(PTS * 3), g: null }; this.pool.push(E); return E;
  }
  // 지금 자세와 자리를 기억
  _push(E, g, v, dc) {
    const i = (E.i + 1) % HIST, was = E.i, kit = this.kit, B = g.man.bones, I = kit.inv[1]; let len = was >= 0 ? E.L[was] : 0; if (was >= 0) { const o = was * 3, dx = g.position.x - E.R[o], dz = g.position.z - E.R[o + 2], d = Math.hypot(dx, dz); if (d > 9) { E.n = 0; } len += d; }
    E.i = i; E.n = Math.min(HIST, E.n + 1); E.T[i] = this.t; E.L[i] = len; E.R[i * 3] = g.position.x; E.R[i * 3 + 1] = v.z + 0.03; E.R[i * 3 + 2] = g.position.z;
    for (let b = 0, o = i * F; b < NB; b++) { const e = _m.multiplyMatrices(B[b].matrixWorld, I[b]).elements; for (let r = 0; r < 3; r++) { E.M[o++] = e[r]; E.M[o++] = e[4 + r]; E.M[o++] = e[8 + r]; E.M[o++] = e[12 + r]; } }
    const b = g.man.b; let o = i * PTS * 3; for (const [k, x, y, z] of [['handl', 0, -0.05, 0], ['handr', 0, -0.05, 0], ['footl', 0, -0.03, 0.05], ['footr', 0, -0.03, 0.05]]) { _a.set(x, y, z).applyMatrix4(b[k].matrixWorld); E.P[o++] = _a.x; E.P[o++] = _a.y; E.P[o++] = _a.z; }
  }
  // 지금부터 s m 뒤: 기억 두 장 사이 [앞 칸, 뒤 칸, 섞는 몫]. 없으면 null
  _at(E, s, from) { let k = from; const L0 = E.L[E.i]; while (k < E.n - 1 && L0 - E.L[(E.i - k - 1 + HIST) % HIST] < s) k++; if (k >= E.n - 1) return null; const a = (E.i - k + HIST) % HIST, b = (a - 1 + HIST) % HIST, la = L0 - E.L[a], lb = L0 - E.L[b]; _box.k = k; _box.a = a; _box.b = b; _box.f = lb > la + 1e-6 ? clamp((s - la) / (lb - la), 0, 1) : 0; return _box; }
  _ring(x, y, z, r0, r1, life, a, hue, w = 0.10, v = null) { if (this.rings.length >= RINGS) this.rings.shift(); this.rings.push({ x, y, z, r0, r1, life, a, hue, w, t: 0, h: v ? v.heading || 0 : 0, g: v ? Math.tan(clamp(v.pitch || 0, -0.5, 0.5)) : 0 }); }

  // list: [[그림, 보기]] · dt 느려진 세상의 시간 · W: js/env/wreck.js
  update(list, dt, W, expo = 0.387) {
    const dc = this.dc || 0; this.t += dc; this.uT.value = this.t % 100; const G = clamp((0.387 / Math.max(0.05, expo)) ** 0.9, 0.2, 1.3); this.uG.value = 3.0 * G; this.oUG.value = 2.6 * G; const day = clamp((G - 0.35) / 0.6, 0, 1); if (this.uSolid) this.uSolid.value = 0.45 + 0.75 * day;
    if (!this.mesh) { const r = list.find(([g]) => g && g.runner && g.kit); if (r) this._build(r[0].kit); } let near = 0, kick = 0, ng = 0;
    for (let k = 0; k < list.length; k++) {
      const [g, v] = list[k]; let E = this.cars.get(k); const th = g && g.runner && v && v.th > 0 ? v.th : 0;
      if (!th || !this.mesh) { if (E) { this._drop(E); this.cars.delete(k); } if (g && g.runner && g.vault) g.vault = 0; continue; }
      if (!E || E.g !== g || th < E.th - 0.5) { if (E) this._drop(E); E = this._slot(); E.g = g; E.n = 0; E.i = -1; E.go = 0; E.step = [false, false]; E.tr = new Set(); this.cars.set(k, E); if (th < 0.4) W.sounds.push({ k: 'rush-on', x: v.x, y: v.y, gain: 1, rate: 1, hear: 40, far: 220 }); }
      E.th = th; const on = rushIn(th), end = sm((th - (RUSH.dur - NEON.end)) / NEON.end), out = th > NEON.burst; if (!E.off && end > 0) { E.off = true; W.sounds.push({ k: 'rush-off', x: v.x, y: v.y, gain: 1, rate: 1, hear: 40, far: 220 }); } if (th < 1) E.off = false;
      this._vault(E, g, v, list, k, W); g.rush = on; g.userData.th = th; g.updateMatrixWorld(true);
      if (dc > 0 || !E.n) this._push(E, g, v, dc); if (out && !E.go) { E.go = 1; E.g0 = E.L[E.i]; W.sounds.push({ k: 'rush-go', x: v.x, y: v.y, gain: 1, rate: 1, hear: 40, far: 220 }); this._burst(E, g, v, W, G); }
      const path = E.go ? E.L[E.i] - E.g0 : 0, shut = 1 - end;
      ng = this._ghosts(E, ng, path, shut, on); this._lines(E, g, v, path, shut, on, G); this._feet(E, g, v, on);
      { const N = g.man.mat.userData.neon; if (N) { N.value.set(Math.min(1, th / 0.02) * (1 - sm((th - RUSH.dur + 0.25) / 0.25)), this.t % 100, 3.6 * G, sm(th / 0.05)); } }
      const d = Math.hypot(g.position.x - W.eye.x, g.position.z - W.eye.z); near = Math.max(near, on / (1 + (d / 14) ** 2)); kick = Math.max(kick, (E.jolt || 0) / (1 + (d / 12) ** 2)); E.jolt = (E.jolt || 0) * Math.exp(-dc * 9);
    }
    this.near += (near - this.near) * (1 - Math.exp(-Math.max(dc, 0.001) * 14)); this.kick = kick;
    if (this.mesh) {
      if (this.warm > 0) { this.warm--; if (!ng) { this.iG.array.set([0, 1, 0, 0]); ng = 1; } if (!this.pool) { this._slot().use = false; } const E = this.pool[0]; if (!E.use) { E.line.visible = E.road.visible = this.warm > 0; E.on.value = 0; } if (!this.rings.length) this._ring(0, -500, 0, 0.1, 0.1, 0.05, 0, 0); }
      this.mesh.geometry.instanceCount = ng; this.mesh.visible = ng > 0; if (ng) { this.iG.needsUpdate = true; this.tex.needsUpdate = true; }
    }
    this._rings(dc);
  }
  // 앞차를 넘음: 가까운 탈것마다 넘는 높이를 셈하고, 지붕을 딛는 순간 빛 고리와 불꽃
  _vault(E, g, v, list, me, W) {
    let h = 0; for (let i = 0; i < list.length; i++) {
      const [o, q] = list[i]; if (i === me || !o || !q || !o.visible || q.out || q.down || q.gone) continue; const kd = o.classic ? 'classic' : o.horse && !o.runner && !o.sled ? 'horse' : o.runner ? 'runner' : o.sled ? 'sled' : o.rc ? 'rc' : o.bike ? 'bike' : o.bit ? 'bit' : 'sport', S = SIZE[kd];
      const z = rushHop(v, q, kd, S[0], S[1]); if (z > h) h = z; const at = z > (RUSH.hop.over[kd] || 1.3) * 0.96 && rushTreads(kd);
      if (at && !E.tr.has(i)) { E.tr.add(i); const y = v.z + (RUSH.hop.roof[kd] || 1.2) + 0.04; this._ring(v.x, y, -v.y, 0.25, 1.7, 0.32, 0.9, -1, 0.05); this._ring(v.x, y, -v.y, 0.15, 1.15, 0.26, 0.8, 1, 0.07); E.jolt = 0.5; this._sparks(W, v.x, y, -v.y, v, 14, 0.3); W.sounds.push({ k: 'rush-step', x: v.x, y: v.y, gain: 1, rate: rand(0.94, 1.08) }); } else if (!at && z < 0.2) E.tr.delete(i);
    }
    g.vault = h; g.position.y += h;
  }
  _sparks(W, x, y, z, v, n, k) { const fx = W.fx.main, c = Math.cos(v.heading), s = Math.sin(v.heading), u = v.u || 0; for (let i = 0; i < n * (this.q === 'low' ? 0.5 : 1); i++) { const p = Math.random(), a = Math.random() * 6.283, r = rand(1, 6), C = p < 0.45 ? [0.1, 5, 4.2] : p < 0.65 ? [1.4, 0.5, 6] : [6, 0.2, 2.6]; fx.spark.emit(x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2), u * c * k + Math.cos(a) * r, rand(0.5, 5), -u * s * k + Math.sin(a) * r, rand(0.25, 0.6), rand(0.006, 0.013), 0.003, C[0] * this.uG.value * 0.3, C[1] * this.uG.value * 0.3, C[2] * this.uG.value * 0.3, 1, 1, v.z); } }
  // 터져 나가는 순간: 길에 번지는 고리 둘 + 불티
  _burst(E, g, v, W, G) { const y = v.z + 0.06; this._ring(g.position.x, y, g.position.z, 0.5, 7.5, 0.5, 1.1, -1, 0.04, v); this._ring(g.position.x, y, g.position.z, 0.3, 6.4, 0.46, 1.0, 1, 0.045, v); E.jolt = 0.7; this._sparks(W, g.position.x, y + 0.6, g.position.z, v, 34, 0.35); void G; }
  // 몸 뒤로 거리마다 그때 자세의 잔상: 왼쪽·오른쪽 한 쌍씩, 뒤로 갈수록 옆으로 벌어짐
  _ghosts(E, ng, path, shut, on) {
    const N = NEON, n = this.n, D = this.data, at = (j) => N.first + N.gap * j + N.more * j * j, top = at(N.n.high) + 0.4; let from = 0; // (나이는 어느 화질에서나 거리로)
    for (let i = 0; i < n * 2 && ng < MAXG; i++) {
      const j = i >> 1, sd = i % 2 ? 1 : -1, s0 = at(j) + (i % 2 ? N.gap * 0.42 : 0), s = s0 * shut; if (s > path) break; const q = this._at(E, s, from); if (!q) break; from = q.k; const a = q.a * F, b = q.b * F, f = q.f, o = ng * ROW * 4; for (let k = 0; k < F; k++) D[o + k] = E.M[a + k] + (E.M[b + k] - E.M[a + k]) * f;
      const w = sd * Math.min(N.wide[2], N.wide[0] + N.wide[1] * s0) * shut, ra = q.a * 3, rb = q.b * 3, dx = E.R[ra] - E.R[rb], dz = E.R[ra + 2] - E.R[rb + 2], l = Math.hypot(dx, dz) || 1, ox = (-dz / l) * w, oz = (dx / l) * w; for (let k = 0; k < NB; k++) { D[o + k * 12 + 3] += ox; D[o + k * 12 + 11] += oz; }
      const ag = s0 / top; this.iG.array.set([ng, ag, on * (1 - ag) ** 0.6 * (1 - (j / n) ** 3) ** 0.5 * Math.min(1, (path - s) / 1.5) * (0.3 + 0.7 * shut), sd * (0.05 + ((i * 0.618) % 0.94))], ng * 4); ng++;
    }
    return ng;
  }
  // 손발에서 흐르는 빛줄기 + 길에 번지는 빛
  _lines(E, g, v, path, shut, on, G) {
    const N = NEON.line, len = Math.min(path, N.len) * shut, vis = len > 0.3; E.line.visible = vis; E.road.visible = true; E.on.value = on; E.lG.value = 3.6 * G; E.rG.value = 0.62 * G * (1 - 0.45 * clamp((G - 0.35) / 0.6, 0, 1)); const P = E.lp.array, T = E.lt.array, S = E.ls.array;
    if (vis) {
      for (let e = 0; e < PTS; e++) { let from = 0; for (let i = 0; i < LK; i++) {
        const u = i / (LK - 1), q = this._at(E, u * u * 0.35 * len + u * 0.65 * len, from), w = (e * LK + i) * 2; let x, y, z; if (q) { from = q.k; const a = (q.a * PTS + e) * 3, b = (q.b * PTS + e) * 3; x = E.P[a] + (E.P[b] - E.P[a]) * q.f; y = E.P[a + 1] + (E.P[b + 1] - E.P[a + 1]) * q.f; z = E.P[a + 2] + (E.P[b + 2] - E.P[a + 2]) * q.f; { const sd = e % 2 ? 1 : -1, sp = u * u * 0.35 * len + u * 0.65 * len, W = N.wide, w2 = sd * Math.min(W[2], W[0] + W[1] * sp) * shut, ra = q.a * 3, rb = q.b * 3, dx = E.R[ra] - E.R[rb], dz = E.R[ra + 2] - E.R[rb + 2], l = Math.hypot(dx, dz) || 1; x += (-dz / l) * w2; z += (dx / l) * w2; } E.out[e * 3] = x; E.out[e * 3 + 1] = y; E.out[e * 3 + 2] = z; } else { x = E.out[e * 3]; y = E.out[e * 3 + 1]; z = E.out[e * 3 + 2]; }
        for (let k = 0; k < 2; k++) { const p = (w + k) * 3; P[p] = x; P[p + 1] = y; P[p + 2] = z; const c = (w + k) * 4; S[c] = k ? 1 : -1; S[c + 1] = (u * len) / N.len + (1 - len / N.len) * u; S[c + 2] = N.w[e]; S[c + 3] = e % 2 ? 1 : -1; }
      } for (let i = 0; i < LK; i++) { const a = (e * LK + Math.max(0, i - 1)) * 6, b = (e * LK + Math.min(LK - 1, i + 1)) * 6, w = (e * LK + i) * 6; _b.set(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); if (_b.lengthSq() > 1e-9) _b.normalize(); for (let k = 0; k < 2; k++) { T[w + k * 3] = _b.x; T[w + k * 3 + 1] = _b.y; T[w + k * 3 + 2] = _b.z; } } }
      E.lp.needsUpdate = E.lt.needsUpdate = E.ls.needsUpdate = true;
    }
    // 길: 발 앞 2m부터 지나온 길을 따라
    const R = NEON.road, rl = 1.5 + Math.min(path, R.len) * shut, c = Math.cos(v.heading), s = -Math.sin(v.heading), X = E.rp.array, Y = E.rs.array; let from = 0, px = g.position.x, py = v.z + 0.03, pz = g.position.z, dx = c, dz = s;
    for (let i = 0; i < RK; i++) {
      const u = i / (RK - 1), d = -2.2 + (rl + 2.2) * u; let x, y, z; if (d <= 0) { x = g.position.x - c * d; z = g.position.z - s * d; y = v.z + 0.03; } else { const q = this._at(E, d, from); if (q) { from = q.k; const a = q.a * 3, b = q.b * 3; x = E.R[a] + (E.R[b] - E.R[a]) * q.f; y = E.R[a + 1] + (E.R[b + 1] - E.R[a + 1]) * q.f; z = E.R[a + 2] + (E.R[b + 2] - E.R[a + 2]) * q.f; } else { x = px - dx * 0.3; y = py; z = pz - dz * 0.3; } }
      if (i) { const l = Math.hypot(px - x, pz - z); if (l > 1e-4) { dx = (px - x) / l; dz = (pz - z) / l; } } px = x; py = y; pz = z;
      for (let k = 0; k < 2; k++) { const sd = k ? 1 : -1, p = (i * 2 + k) * 3; X[p] = x - dz * sd * R.w; X[p + 1] = y + 0.02; X[p + 2] = z + dx * sd * R.w; Y[p] = sd; Y[p + 1] = Math.max(0, d) / (R.len + 1.5); Y[p + 2] = d < 0 ? sm(1 + d / 2.2) : 1; }
    }
    E.rp.needsUpdate = E.rs.needsUpdate = true;
  }
  // 발이 닿을 때마다 길에 작은 고리
  _feet(E, g, v, on) { for (let i = 0; i < 2; i++) { const d = !!(g.on && g.on[i]); if (d && !E.step[i] && !(g.vault > 0.2) && E.go) { _c.setFromMatrixPosition(g.man.b[i ? 'footr' : 'footl'].matrixWorld); this._ring(_c.x, v.z + 0.05, _c.z, 0.1, 1.2, 0.32, 0.8 * on, i ? 1 : -1, 0.08, v); } E.step[i] = d; } }
  _rings(dc) {
    let n = 0; const A = this.oA[0].array, B = this.oA[1].array; for (const r of this.rings) { r.t += dc; const u = r.t / r.life; if (u >= 1) continue; const e = 1 - (1 - u) ** 3; A.set([r.x, r.y, r.z, r.h], n * 4); this.oA[2].array[n] = r.g; B.set([r.r0 + (r.r1 - r.r0) * e, r.a * (1 - u) ** 1.4, r.hue, r.w * (1 - 0.5 * u)], n * 4); n++; }
    this.rings = this.rings.filter((r) => r.t < r.life); this.ring.geometry.instanceCount = n; this.ring.visible = n > 0; if (n) for (const b of this.oA) b.needsUpdate = true;
  }
  // 한 화면의 색 (js/scene.js — 화면마다). g·v 따라가는 탈것. 돌려줌: { k 세기, r 번진 반지름, x·y 가운데 (0~1) }
  look(world, g, v) {
    const O = this._o || (this._o = { k: 0, r: 9, x: 0.5, y: 0.5 }); O.k = 0; if (!v) return O; const cam = world.camera; this.uCamR.value.setFromMatrixColumn(cam.matrixWorld, 0);
    if (g && g.runner && v.th > 0) { const th = v.th; O.k = 1; O.r = 2.1 * Math.min(sm(th / 0.06), sm((RUSH.dur - th) / 0.5)); _a.set(g.position.x, v.z + 1.0, g.position.z).project(cam); O.x = _a.x * 0.5 + 0.5; O.y = _a.y * 0.5 + 0.5; return O; }
    const sl = v.slow ?? 1; if (sl < 0.999) { O.k = (0.62 * (1 - sl)) / (1 - RUSH.k); O.r = 9; } return O; // (느려진 쪽: 옅게)
  }
}
const SIZE = { sport: [2.25, 0.97], classic: [2.15, 0.88], horse: [1.3, 0.45], runner: [0.4, 0.35], rc: [0.5, 0.3], sled: [1.3, 0.6], bike: [1.05, 0.4], bit: [2.1, 0.9] }; // 반 길이 · 반 너비 m
