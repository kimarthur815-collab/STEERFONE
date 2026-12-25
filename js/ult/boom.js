// 큰 폭발 그림 (오토바이 필살기): 3D로 계산하고 잔 소용돌이까지 그려 구운 불덩이 → 검은 연기 버섯 (tools/eject/boom3d.c·boomren.c·bake.py → assets/fx/boom.webp 64장, 낮은 화질은 boom-s.webp) + 번쩍임 + 길에 비친 불빛 + 그을음 자국
//   낱장마다 불덩이 크기에 맞춰 잘라 담은 것 (BOOM.sc 배율) → 사이 장도 커지는 만큼 맞춰 섞여서 느린 화면에서도 이어져 보임
//   퍼지는 먼지·불꽃·파편·불붙은 조각은 js/env/wreck.js 입자를 같이 씀
import * as THREE from 'three';
import { asset } from '../assets.js';

const V = THREE.Vector3, rand = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
export const BOOM = {
  tot: 3.4, gam: 1.8, n: 64, slow: 1.3, // 계산한 길이 초 · 낱장 간격 (처음이 촘촘 — boom3d.c와 같게) · 이만큼 천천히 틂
  unit: 16.5, life: 4.8, fade: 1.8, // 계산한 크기 1이 몇 m인가 · 보이는 초 · 이때부터 연기가 옅어짐
  hot: 1.68, // 그림의 밝기 1 = 달궈진 정도 이만큼 (bake.py TMAX)
  sc: [0.28, 0.34, 0.37, 0.42, 0.47, 0.54, 0.61, 0.69, 0.77, 0.86, 0.96, 1.06, 1.16, 1.21, 1.26, 1.3, 1.32, 1.33, 1.34, 1.34, 1.36, 1.36, 1.38, 1.39, 1.4, 1.41, 1.42, 1.44, 1.45, 1.46, 1.46, 1.46, 1.47, 1.48, 1.49, 1.5, 1.52, 1.53, 1.55, 1.58, 1.6, 1.63, 1.66, 1.68, 1.71, 1.73, 1.75, 1.78, 1.8, 1.82, 1.84, 1.86, 1.89, 1.91, 1.92, 1.92, 1.92, 1.92, 1.92, 1.92, 1.92, 1.92, 1.92, 1.92], // 낱장마다 칸 하나의 가로 크기
  size: 17, glow: { r: 24, life: 0.9 }, scorch: { r: 7.5, life: 16 },
};
const MAX = 96, cellAt = (t) => clamp(clamp(t / (BOOM.tot * BOOM.slow), 0, 1) ** (1 / BOOM.gam) * (BOOM.n - 0.4) - 0.6, 0, BOOM.n - 1.001); // 터진 뒤 t초에 보일 낱장
const F1 = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const VS = /* glsl */ `
attribute vec4 iA, iB; attribute vec4 iC; // 자리 xyz·나이(초) · 크기·좌우 뒤집기·기울기·나이 배율 · 진하기·종류(0 불덩이 1 번쩍임 2 먼지)·씨앗·끝나는 나이
uniform vec3 uCamP, uCamU; uniform float uSc[${BOOM.n}]; varying vec2 vQ; varying vec4 vF; varying vec3 vK; varying float vS, vH, vN;
void main() {
  vec3 to = uCamP - iA.xyz; float far = length(to); to.y *= 0.55; to = normalize(to); vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), uCamU, 0.28)), r = normalize(cross(up, to)); up = cross(to, r);
  vec2 q = position.xy; float c = cos(iB.z), s = sin(iB.z); vec3 p; vF = vec4(0.0, 0.0, 0.0, iA.w);
  if (iC.y > 1.5) { vec2 k = q * iB.x * 0.5; p = iA.xyz + r * k.x + up * k.y; }
  else if (iC.y > 0.5) { vec2 k = q * iB.x; p = iA.xyz + vec3(0.0, iB.x * 0.06, 0.0) + r * k.x + up * k.y; }
  else {
    float f = clamp(pow(clamp(iA.w * iB.w / ${F1(BOOM.tot * BOOM.slow)}, 0.0, 1.0), ${(1 / BOOM.gam).toFixed(4)}) * ${(BOOM.n - 0.4).toFixed(1)} - 0.6, 0.0, ${(BOOM.n - 1.001).toFixed(3)}); int i = int(f), j = min(i + 1, ${BOOM.n - 1}); vF.xyz = vec3(float(i), float(j), f - float(i));
    float w = mix(uSc[i], uSc[j], vF.z) * iB.x; vec2 k = vec2(q.x * 0.5, (q.y + 1.0) * ${(0.5 * 244 / 288).toFixed(4)} - 0.012) * w; k = vec2(k.x * c - k.y * s, k.x * s + k.y * c); p = iA.xyz + r * k.x + up * k.y; p.y += max(0.0, iA.w - 1.0) * 0.55; }
  vN = 1.0 - smoothstep(7.0, 30.0, far); vQ = vec2(q.x * iB.y, q.y); vK = iC.xyz; vS = iB.y; vH = p.y - (iC.y > 1.5 ? iB.w : iA.y);
  vec4 mv = viewMatrix * vec4(p, 1.0); vK.x *= smoothstep(0.6, 5.5, -mv.z) * mix(1.0, smoothstep(1.5, 10.0, far), step(iC.y, 0.5)) * (iC.y > 1.5 ? 1.0 : iC.y > 0.5 ? 1.0 - smoothstep(0.6, 1.0, iA.w / iC.w) : 1.0); if (iC.y < 0.5) vF.w = clamp((iA.w - ${F1(BOOM.fade)}) / (iC.w - ${F1(BOOM.fade)}), 0.0, 1.0); gl_Position = projectionMatrix * mv;
}`;
const CELL = /* glsl */ `
vec2 at(float n, vec2 q) { return vec2((mod(n, 12.0) + q.x) / 12.0, 1.0 - (floor(n / 12.0) + 1.0 - q.y) / 16.0); }
vec3 cell(float n, vec2 q) { n = floor(n + 0.5); return vec3(texture2D(tB, at(n, q)).r, texture2D(tB, at(n + 64.0, q)).r, texture2D(tB, at(n + 128.0, q)).r); } // 비친 빛 · 달궈진 정도 · 가림
vec3 fire(float T) { // 달궈진 검댕의 빛: 어두운 빨강 → 주황 → 노랑 → 흰빛
  float E = T * T * T * T; vec3 c = vec3(pow(clamp((T - 0.28) / 0.55, 0.0, 1.0), 1.1), 0.47 * pow(clamp((T - 0.52) / 0.66, 0.0, 1.0), 1.5), 0.22 * pow(clamp((T - 0.92) / 0.50, 0.0, 1.0), 1.7)); return c * (pow(E, 0.8) * 4.4 + 0.03); }
`;
const FS = /* glsl */ `
#define RECIPROCAL_PI 0.3183098861837907
uniform sampler2D tB; uniform vec3 uSun, uAmb, uSunV, uDust; uniform float uGain; varying vec2 vQ; varying vec4 vF; varying vec3 vK; varying float vS, vH, vN;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
${CELL}void main() {
  if (vK.y > 1.5) { // 땅을 훑고 퍼지는 먼지 (길에 닿는 쪽은 부드럽게)
    float r = length(vQ), n = n2(vQ * 1.9 + vK.z * 31.0) * 0.6 + n2(vQ * 4.6 - vK.z * 17.0) * 0.4, a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.7) * smoothstep(0.0, 1.1, vH) * vK.x; if (a < 0.004) discard;
    gl_FragColor = vec4(uDust * (uAmb + uSun * (0.35 + 0.45 * max(0.0, dot(normalize(vec3(vQ, 0.8)), uSunV)))) * RECIPROCAL_PI * a, a); return; }
  if (vK.y > 0.5) { // 번쩍임: 가운데가 하얗고 빛살이 살짝
    float r = length(vQ), an = atan(vQ.y, vQ.x), ray = 0.75 + 0.25 * sin(an * 9.0 + vK.z * 20.0) * sin(an * 5.0 - vK.z * 9.0); float k = (pow(max(0.0, 1.0 - r), 2.6) * ray + 1.6 * exp(-r * r * 55.0)) * smoothstep(0.0, 1.2 + 9.0 * abs(vQ.x), vH); // (땅에 닿는 쪽은 옅어지고 길에 비친 흰빛이 이어받음 — 반듯한 금이 안 보이게)
    gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * k * vK.x * uGain * 15.0, 0.0); return; }
  vec2 q = vQ * 0.5 + 0.5, w = vec2(n2(vQ * 5.3 + vK.z * 19.0), n2(vQ * 5.3 + 40.0 - vK.z * 11.0)) - 0.5; q += w * 0.010 * smoothstep(6.0, 24.0, vF.x); q = clamp(q, 0.008, 0.992); vec3 t = mix(cell(vF.x, q), cell(vF.y, q), vF.z); float foot = smoothstep(-0.02, mix(0.8, 3.4, vN), vH + (w.x + w.y) * 0.9 * vN); t.z *= foot; // (가까이서 내려다볼수록 밑동이 부드럽게 길의 불길로 이어짐)
  if (vF.w > 0.0) { float n = n2(vQ * 2.6 + vK.z * 7.0) * 0.55 + n2(vQ * 6.7 - vK.z * 5.0) * 0.45; t.z *= 1.0 - smoothstep(n * 0.62, n * 0.62 + 0.38, vF.w); } // (연기가 군데군데 찢기며 옅어짐)
  if (t.z < 0.005) discard; float T = t.y * ${F1(BOOM.hot)}, L = t.x, g = textureLod(tB, at(floor(vF.x + 0.5) + 64.0, q), 4.0).r * ${F1(BOOM.hot)};
  vec3 smoke = vec3(0.050, 0.047, 0.045) * (uAmb * (0.30 + 0.90 * L) + uSun * L * clamp(1.0 + 0.45 * vQ.x * uSunV.x * vS, 0.6, 1.4) * (0.80 + 0.45 * max(0.0, -uSunV.z))) * RECIPROCAL_PI + vec3(0.62, 0.14, 0.018) * g * g * g * (0.35 + L) * 0.55 * uGain; // (가까운 불길이 연기를 붉게 비춤)
  float a = t.z * vK.x; gl_FragColor = vec4(smoke * a + fire(T) * uGain * vK.x * foot, a);
}`;
const GV = /* glsl */ `attribute vec2 aP; varying vec2 vP; void main() { vP = aP; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const NOISE = /* glsl */ `float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
const GF = /* glsl */ `
uniform float uK, uR, uSc, uHot, uGain, uSeed, uDay, uFl, uFr; uniform vec4 uCell; uniform sampler2D tB; varying vec2 vP; ${NOISE}
${CELL}
void main() { // 길에 비친 불빛 (더하기) + 그을음 (어둡게)
  float r = length(vP), an = atan(vP.y, vP.x), l = pow(max(0.0, 1.0 - r), 2.2) * uK; vec2 q = vP * uR; float rs = r * uR / uSc, ray = n2(vec2(an * 3.2 + uSeed, 1.5)) * 0.55 + n2(vec2(an * 9.0 - uSeed, 4.0)) * 0.3, nz = n2(q * 1.1 + uSeed) * 0.6 + n2(q * 3.7) * 0.4;
  float s = smoothstep(0.62 + ray * 0.7, 0.10, rs + (nz - 0.5) * 0.35) * uHot; float cr = smoothstep(0.55, 0.9, n2(q * 2.3 + 7.0)) * smoothstep(0.75, 0.2, rs) * max(0.0, uK * 1.4 - 0.1);
  float fr = r * uR / uFr, fk = (pow(max(0.0, 1.0 - fr), 2.6) + 1.6 * exp(-fr * fr * 55.0)) * uFl * (0.06 + 0.6 * uDay);
  gl_FragColor = vec4((vec3(1.0, 0.72, 0.42) * fk * 15.0 + vec3(1.0, 0.34, 0.05) * l * (0.55 + 0.6 * nz) * 2.4 * uDay + vec3(1.0, 0.22, 0.02) * cr * 5.0) * uGain, clamp(s * 0.86, 0.0, 0.9));
  float rr = r * uR / uCell.w * (1.0 + 0.36 * (n2(vec2(an * 2.6 + uSeed, 7.0)) - 0.5) + 0.24 * (n2(vec2(an * 7.0 - uSeed, 2.0)) - 0.5)); // 불덩이 밑동이 길에 닿아 번진 불길: 그림 한가운데의 불을 위에서 본 것처럼 폄
  if (rr < 1.0 && uCell.x < 40.0) { float c = cos(uSeed), sn = sin(uSeed); vec2 e = vec2(0.5, 0.40) + vec2(q.x * c - q.y * sn, q.x * sn + q.y * c) / uCell.w * vec2(0.36, 0.34); vec3 t = mix(cell(uCell.x, e), cell(uCell.y, e), uCell.z); float k = smoothstep(1.0, 0.45, rr); gl_FragColor.rgb += fire(t.y * ${F1(BOOM.hot)} * mix(0.86, 1.0, k)) * uGain * k; gl_FragColor.a = max(gl_FragColor.a, t.z * k * 0.8); } }`;

export class Boom {
  constructor(scene, tier = 'high') {
    this.scene = scene; this.q = tier === 'min' || tier === 'low' ? 0.5 : tier === 'mid' ? 0.75 : 1; this.L = []; this.G = []; this.C = []; this.warm = 0; this.t = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = ['iA', 'iB', 'iC'].map((n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; }); g.instanceCount = 0;
    this.U = { tB: { value: null }, uSun: { value: new V() }, uAmb: { value: new V() }, uSunV: { value: new V(0, 1, 0) }, uGain: { value: 1 }, uCamP: { value: new V() }, uCamU: { value: new V(0, 1, 0) }, uSc: { value: BOOM.sc }, uDust: { value: new V(0.6, 0.58, 0.55) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.mesh.name = 'boom'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; scene.add(this.mesh);
    this.mesh.onBeforeRender = (r, s, cam) => { this.U.uCamP.value.setFromMatrixPosition(cam.matrixWorld); this.U.uCamU.value.set(0, 1, 0).transformDirection(cam.matrixWorld); };
    this.ready = new Promise((ok) => new THREE.TextureLoader().load(this.q < 1 ? asset('assets/fx/boom-s.webp') : asset('assets/fx/boom.webp'), (t) => { t.format = THREE.RedFormat; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; this.U.tB.value = t; ok(1); }, undefined, () => ok(0)));
  }
  get meshes() { return [this.mesh, ...this.G.map((e) => e.m)]; }
  clear() { this.L.length = 0; this.C.length = 0; for (const e of this.G) this.scene.remove(e.m); this.G.length = 0; this.mesh.visible = false; this.mesh.geometry.instanceCount = 0; }

  // 터짐: p 화면 좌표 (땅), vel 같이 흘러가는 빠르기 (화면 좌표), W js/env/wreck.js, k 크기, fl 번쩍임 세기 (바로 앞에서 볼 때는 약하게)
  fire(p, vel, W, k = 1, fl = 1) {
    const S = BOOM.size * k, L = this.L, add = (x, z, size, rate, a = 1, flash = 0, tilt = 0) => L.length < MAX && L.push({ x: p.x + x, y: p.y, z: p.z + z, gy: 0, vx: vel.x, vz: vel.z, t: 0, size, m: Math.random() < 0.5 ? -1 : 1, tilt, rate, a, flash, seed: Math.random(), life: flash ? 0.3 : BOOM.life / rate });
    add(0, 0, S * 1.55, 1, fl, 1); add(0, 0, BOOM.unit * k, 1, 1, 0, rand(-0.04, 0.04));
    this._ground(p, W, fl, k); this._bits(p, vel, W, k);
  }
  _ground(p, W, fl = 1, k = 1) {
    const R = BOOM.glow.r * k, nr = 9, na = 40, P = [], A = [], I = []; for (let i = 0; i <= nr; i++) { const r = (i / nr) ** 1.4; for (let j = 0; j <= na; j++) { const a = (j / na) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, wx = p.x + x * R, wz = p.z + z * R; let y = W.ground(wx, wz, p.y); if (!(Math.abs(y - p.y) < 6)) y = p.y - 6; P.push(wx - p.x, y - p.y + 0.035, wz - p.z); A.push(x, z); if (i < nr && j < na) { const q = i * (na + 1) + j; I.push(q, q + 1, q + na + 1, q + 1, q + na + 2, q + na + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
    const U = { uK: { value: 1 }, uR: { value: R }, uSc: { value: BOOM.scorch.r * k }, uHot: { value: 0 }, uGain: this.U.uGain, uDay: this.day || (this.day = { value: 1 }), uSeed: { value: Math.random() * 20 }, uFl: { value: 0 }, uFr: { value: 18 * k }, tB: this.U.tB, uCell: { value: new THREE.Vector4(63, 63, 0, 1) } }; if (!this.gm) this.gm = new THREE.ShaderMaterial({ vertexShader: GV, fragmentShader: GF, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const mt = this.gm.clone(); mt.uniforms = U; const m = new THREE.Mesh(g, mt); m.name = 'boom-ground'; m.position.copy(p); m.renderOrder = 1; m.frustumCulled = false; this.scene.add(m); this.G.push({ m, t: 0, U, fl, k }); while (this.G.length > 4) { const e = this.G.shift(); this.scene.remove(e.m); e.m.geometry.dispose(); }
  }
  // 둥글게 퍼지는 먼지 · 불꽃 · 돌조각 · 연기 꼬리를 끄는 불붙은 조각
  _bits(p, vel, W, k) {
    const fx = W.fx.main, T = W.track, D = T.dust ? T.dust(p.x, -p.z).map((c) => c * 0.75) : T.winter ? [0.72, 0.76, 0.84] : T.desert ? [0.52, 0.37, 0.25] : [0.36, 0.34, 0.32], n = (x) => Math.round(x * this.q * k), far = W._far && W._far(p, 240); if (far) return;
    this.U.uDust.value.fromArray(D); for (let i = 0, N = n(66); i < N && this.L.length < MAX; i++) { const a = (i / N) * TAU + rand(-0.06, 0.06), kr = Math.sqrt(k), s = rand(15, 31) * kr, sz = rand(3.2, 6.4) * kr, x = p.x + Math.cos(a) * 1.6, z = p.z + Math.sin(a) * 1.6; this.L.push({ x, y: p.y + 0.5, z, vx: vel.x + Math.cos(a) * s, vz: vel.z + Math.sin(a) * s, t: -rand(0, 0.05), size: 1.6, s1: sz, m: 1, tilt: 0, rate: 1, a: rand(0.16, 0.34), flash: 2, seed: Math.random(), life: rand(0.9, 1.9), g: p.y }); }
    for (let i = 0; i < n(120); i++) { const a = Math.random() * TAU, u = Math.random(), s = rand(8, 34) * Math.sqrt(k), h = Math.random(); fx.spark.emit(p.x, p.y + 0.6, p.z, vel.x * 0.7 + Math.cos(a) * s * (1 - u * 0.6), rand(3, 22) * (0.4 + u), vel.z * 0.7 + Math.sin(a) * s * (1 - u * 0.6), rand(0.5, 1.5), rand(0.03, 0.07), 0.01, 18 + 10 * h, 6 + 6 * h, 1.2 + 2 * h, 1, 1, p.y); }
    for (let i = 0; i < n(46); i++) { const a = Math.random() * TAU, s = rand(4, 20), z = rand(0.03, 0.12), c = rand(0.03, 0.12); fx.chip.emit(p.x + Math.cos(a), p.y + 0.3, p.z + Math.sin(a), vel.x * 0.7 + Math.cos(a) * s, rand(5, 17), vel.z * 0.7 + Math.sin(a) * s, rand(1.4, 2.8), z, z, c, c, c, 1, 1, p.y + 0.02); }
    for (let i = 0, N = n(11); i < N; i++) { const a = (i / N) * TAU + rand(-0.3, 0.3), s = rand(7, 21); this.C.push({ x: p.x, y: p.y + 1, z: p.z, vx: vel.x * 0.8 + Math.cos(a) * s, vy: rand(9, 19), vz: vel.z * 0.8 + Math.sin(a) * s, t: 0, life: rand(1, 1.9), e: 0, k: rand(0.6, 1.2) }); }
  }
  update(dt, W, expo = 0.387) {
    this.t += dt; const L = W.uni.uSun.value, A = W.uni.uAmb.value; this.U.uSun.value.copy(L); this.U.uAmb.value.copy(A); if (this.U.uSunV !== W.uni.uSunV) { this.U.uSunV = W.uni.uSunV; this.mesh.material.uniforms.uSunV = W.uni.uSunV; } this.U.uGain.value = clamp((0.387 / Math.max(0.05, expo)) ** 0.9, 0.12, 1.25); (this.day || (this.day = { value: 1 })).value = Math.min(0.55, 1.15 / (1 + 0.42 * Math.max(0, L.y * 0.8 + A.y))); // (밝은 낮엔 길에 비친 불빛이 옅음)
    // 불덩이 (먼 것부터 — 겹칠 때 자연스럽게)
    if (dt > 0) for (const e of this.L) { e.t += dt; if (e.flash > 1) { if (e.t > 0) { const q = Math.min(1, e.t / e.life), d = Math.exp(-dt * 2.0); e.x += e.vx * dt; e.z += e.vz * dt; e.vx *= d; e.vz *= d; e.size = 1.6 + (e.s1 - 1.6) * Math.sqrt(q); const g = W.ground(e.x, e.z, e.g); if (Math.abs(g - e.g) < 4) e.g = g; e.y = e.g + e.size * 0.42; } continue; } const d = Math.exp(-dt * 1.7); if (e.t > 0) { e.x += e.vx * dt; e.z += e.vz * dt; } e.vx *= d; e.vz *= d; } this.L = this.L.filter((e) => e.t < e.life);
    const V0 = this.L.filter((e) => e.t >= 0).sort((a, b) => ((a.flash === 1) - (b.flash === 1)) || ((b.x - W.eye.x) ** 2 + (b.z - W.eye.z) ** 2) - ((a.x - W.eye.x) ** 2 + (a.z - W.eye.z) ** 2)); let n = 0;
    for (const e of V0) { const du = e.flash > 1, fl = du ? Math.min(1, e.t / 0.06) * (1 - e.t / e.life) ** 1.3 : e.flash ? Math.exp(-e.t * 17) : 1; this.a[0].array.set([e.x, e.y, e.z, Math.max(0.001, e.t)], n * 4); this.a[1].array.set([e.size * (e.flash === 1 ? 0.7 + e.t * 3 : 1), e.m, e.tilt, du ? e.g : e.rate], n * 4); this.a[2].array.set([e.a * fl, e.flash, e.seed, e.life], n * 4); n++; }
    if (this.warm > 0 && !n) { this.warm--; n = 1; this.a[0].array.set([0, -500, 0, 0.1]); this.a[1].array.set([0.01, 1, 0, 1]); this.a[2].array.set([0, 0, 0, 1]); if (!this.G.length) { this._ground(new V(0, -500, 0), { ground: () => -500 }); this.G[0].t = BOOM.scorch.life - 0.1; } } // (몇 장은 살아 있어야 셰이더가 준비됨)
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0 && !!this.U.tB.value; if (n) for (const b of this.a) b.needsUpdate = true;
    // 길 위
    for (const e of this.G) { e.t += dt; e.U.uK.value = e.t < 0.05 ? 1 : Math.exp(-(e.t - 0.05) / (BOOM.glow.life * 0.42)) + 0.10 * Math.max(0, 1 - e.t / 3); e.U.uHot.value = clamp(e.t / 0.15, 0, 1) * clamp((BOOM.scorch.life - e.t) / 4, 0, 1); e.U.uFl.value = e.t < 0.4 ? Math.exp(-e.t * 17) * e.fl : 0; e.U.uFr.value = BOOM.size * 1.55 * (0.7 + e.t * 3); const f = cellAt(e.t), i = Math.floor(f), j = Math.min(i + 1, BOOM.n - 1); e.U.uCell.value.set(i, j, f - i, Math.max(0.5, (BOOM.sc[i] + (BOOM.sc[j] - BOOM.sc[i]) * (f - i)) * BOOM.unit * 0.5 * e.k)); } // (uFl·uFr 번쩍임과 같은 셈)
    if (this.G.length && this.G[0].t > BOOM.scorch.life) { const e = this.G.shift(); this.scene.remove(e.m); e.m.geometry.dispose(); }
    // 불붙은 조각: 날아가며 불과 연기 꼬리를 남김
    const fx = W.fx.main; for (const c of this.C) { c.t += dt; c.vy -= 13 * dt; const d = Math.exp(-dt * 0.5); c.vx *= d; c.vz *= d; const ox = c.x, oy = c.y, oz = c.z; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const g = W.ground(c.x, c.z, c.y); if (c.y < g + 0.1) { c.y = g + 0.1; if (c.vy < 0) c.vy *= -0.3; c.vx *= 0.7; c.vz *= 0.7; }
      const f = 1 - c.t / c.life; c.e += dt * 62 * this.q; while (c.e >= 1) { c.e -= 1; const j = Math.random(), x = ox + (c.x - ox) * j, y = oy + (c.y - oy) * j, z = oz + (c.z - oz) * j; if (f > 0.25) fx.flame.emit(x, y, z, c.vx * 0.12, 0.6, c.vz * 0.12, rand(0.16, 0.34), 0.5 * c.k * f, 0.15, 3.2, 3.0, 2.8, 0.75, 0); fx.smoke.emit(x, y, z, c.vx * 0.08 + rand(-0.4, 0.4), rand(0.2, 0.9), c.vz * 0.08 + rand(-0.4, 0.4), rand(0.9, 1.9), 0.5 * c.k, rand(1.7, 2.9) * c.k, 0.13, 0.125, 0.12, 0.16 * f + 0.015, -0.02); } }
    if (this.C.length) this.C = this.C.filter((c) => c.t < c.life);
  }
}
