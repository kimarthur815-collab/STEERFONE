// 모래 튐 (v0.118 사용자 요청 "모래 달리면 타이어 뒤쪽에 모래 튀게 좀 현실적으로 최대한"): 모래 위를 구르는 바퀴마다
//   모래 줄기(바퀴가 퍼 올려 뒤로 흩뿌림) · 굵은 알갱이 · 바퀴 바로 뒤 짙은 먼지 · 오래 남아 바람에 흘러가는 흙먼지
// 튀는 방향은 진짜 바퀴처럼: 바퀴 겉면이 땅에서 들리는 쪽(뒤 위)으로 겉면 빠르기만큼 —
//   그냥 구르면 거의 제자리에서 위로 솟아 뒤에 남고, 헛돌면 뒤로 뿜고, 옆으로 미끄러지면 그쪽으로 밀어 올리고, 잠기면 앞으로 밂
// 공기에 잡히는 정도도 알갱이 크기대로 (굵은 건 멀리 포물선, 고운 건 금방 멈춰 바람을 탐)
// 움직임은 셰이더가 "나온 때 + 처음 속도"로 바로 셈함 → 프레임마다 알갱이를 하나하나 안 옮기고, 새로 나온 것만 그래픽 카드로 보냄
import * as THREE from 'three';
import { asset } from '../assets.js';

export const SAND = {
  rate: { sheet: 110, grain: 40, puff: 42, plume: 8 }, // 바퀴 하나가 1초에 내는 수 ('높음', 모래밭을 빨리 달릴 때): 줄기 · 굵은 알갱이 · 짙은 먼지 · 오래 남는 먼지
  cap: { plume: 640, puff: 1000, sheet: 2600 }, // 한꺼번에 있을 수 있는 수 ('높음') — 넘치면 오래된 것부터 바뀜
  wind: 2.2, // 먼지가 흘러가는 바람 (m/s)
  shut: 0.009, // 움직이는 만큼 늘어져 보이는 시간 (초 — 사진기 셔터처럼)
  far: [55, 140], // 이보다 멀면 알갱이 없이 먼지만 · 아무것도 안 냄 (m)
  front: 0.45, // 앞바퀴는 이만큼 (차 밑·옆에 가림)
  shed: [0.35, 0.9, 0.32], // 바퀴에 묻은 모래: 다 묻는 시간, 길에서 떨어지는 빠르기(1/초), 그때 튀는 양
};
// 모래 색 (선형 반사율 — 땅 그림과 같은 색): g 알갱이, d 먼지(고운 가루라 더 밝고 옅음), k 먼지가 이는 정도
export const PAL = {
  snow: { g: [0.8, 0.86, 0.95], d: [0.86, 0.91, 0.98], k: 1 }, // 겨울 산장 눈 (v0.143)
  ice: { g: [0.7, 0.8, 0.9], d: [0.85, 0.92, 1], k: 0.5 }, // 얼음 부스러기
  side: { g: [0.42, 0.23, 0.12], d: [0.6, 0.395, 0.245], k: 1 }, // 사막 길 옆
  floor: { g: [0.4, 0.18, 0.08], d: [0.61, 0.38, 0.225], k: 1 }, // 협곡 바닥 붉은 모래
  top: { g: [0.34, 0.135, 0.062], d: [0.56, 0.325, 0.19], k: 0.95 }, // 절벽 위 붉은 흙
  wash: { g: [0.48, 0.37, 0.27], d: [0.68, 0.55, 0.42], k: 1 }, // 마른 강바닥
  beach: { g: [0.56, 0.46, 0.34], d: [0.65, 0.55, 0.41], k: 0.7 }, // 해변
  wet: { g: [0.25, 0.195, 0.135], d: [0.3, 0.25, 0.18], k: 0 }, // 젖은 모래 (먼지 없음)
};
const rand = (a, b) => a + (b - a) * Math.random();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mixC = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const STRIDE = 20, PLUME = 0, PUFF = 1, SHEET = 2;

const VERT = /* glsl */ `
attribute vec4 iP; // 나온 자리, 나온 때
attribute vec4 iV; // 처음 속도, 바닥 높이
attribute vec4 iK; // 사는 시간, 크기 처음·끝, 그림 칸 + 씨앗
attribute vec4 iC; // 색, 짙기
attribute vec4 iD; // 공기에 잡히는 빠르기(1/초), 가라앉는 빠르기(m/s), 알갱이면 1 + 차 그늘에 있는 시간(초), 먼지가 달려온 길 쪽으로 늘어진 길이(m)
uniform float uT, uShut;
uniform vec3 uWind, uCamV, uSunV;
varying vec2 vUv;
varying vec4 vC;
varying vec3 vL; // 그림 기준 해 방향
varying vec4 vS; // 바닥에서 높이(부드럽게 닿게), 흩어진 정도, 알갱이, 햇빛(차 그늘을 벗어났나)
void main() {
  float t = uT - iP.w, q = t / iK.x;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (t < 0.0 || q >= 1.0) return;
  float cell = floor(iK.w), sd = fract(iK.w), grain = step(1.0, iD.z), sh = iD.z - grain;
  // 공기 저항이 있는 포물선: 바람 + 가라앉는 빠르기로 차츰 바뀜
  vec3 vInf = uWind * mix(0.55 + 0.45 * smoothstep(0.0, 1.5, t), 0.5, grain) - vec3(0.0, iD.y, 0.0), dv = iV.xyz - vInf;
  float e = exp(-iD.x * t);
  vec3 p = iP.xyz + vInf * t + dv * ((1.0 - e) / iD.x), v = vInf + dv * e;
  float size = mix(iK.y, iK.z, mix(1.04 * (1.0 - exp(-3.3 * q)), q, grain)), a = iC.a;
  vec4 mv;
  vec2 o, ax;
  if (grain > 0.5) {
    a *= smoothstep(iV.w - 0.3 * size, iV.w + 0.05, p.y) * (1.0 - q * q); // 땅에 떨어지면 모래에 묻힘
    mv = viewMatrix * vec4(p, 1.0);
    a *= smoothstep(0.35, 1.1, -mv.z);
    // 카메라에서 본 움직임만큼 늘어짐
    vec3 rv = (viewMatrix * vec4(v - uCamV, 0.0)).xyz * uShut;
    vec2 d = rv.xy - mv.xy * (rv.z / mv.z);
    float L = length(d), len = size + min(L, 1.5);
    ax = L > 1e-4 ? d / L : vec2(1.0, 0.0);
    a *= pow(size / len, 0.4);
    o = ax * (position.x * len) + vec2(-ax.y, ax.x) * (position.y * size);
    vL = uSunV;
  } else {
    float w = min(t, 1.2) * size * 0.16; // 소용돌이치며 일그러짐
    p += vec3(sin(sd * 43.0 + t * 1.9), 0.6 * sin(sd * 71.0 + t * 1.4), cos(sd * 97.0 + t * 1.6)) * w;
    p.y = max(p.y, iV.w + size * 0.27);
    a *= smoothstep(0.0, 0.07, q) * (1.0 - q) * (1.0 - 0.35 * q);
    mv = viewMatrix * vec4(p, 1.0);
    a *= smoothstep(0.9, 3.0, -mv.z); // 카메라 앞을 가리지 않게
    // 달려온 길을 따라 길쭉하게 (몇 개만으로 끊기지 않는 줄기가 되게). 길을 따라 뒤에서 보면 짧아 보이니 아무 쪽으로나 돌려 놓음
    float r = sd * 6.2832 + (fract(sd * 7.3) - 0.5) * 1.3 * (1.0 - exp(-t * 1.5));
    vec3 tv = (viewMatrix * vec4(normalize(vec3(iV.x, 1e-4, iV.z)) * iD.w, 0.0)).xyz;
    vec2 pd = tv.xy - mv.xy * (tv.z / mv.z), rn = vec2(cos(r), sin(r));
    float pl = length(pd);
    pd *= (dot(pd, rn) < 0.0 ? -1.0 : 1.0) * min(1.0, 1.6 * size / max(pl, 1e-4)); // (가늘고 긴 빛줄기처럼 보이지 않게)
    ax = normalize(pd + rn * size * 0.45);
    vec2 ay = vec2(-ax.y, ax.x) * (fract(sd * 13.7) < 0.5 ? -1.0 : 1.0);
    o = ax * (position.x * (size + length(pd))) + ay * (position.y * size);
    vL = vec3(dot(uSunV.xy, ax), dot(uSunV.xy, ay), uSunV.z);
  }
  if (a < 0.004) return;
  vS = vec4((p.y + dot(viewMatrix[1].xyz, vec3(o, 0.0)) - iV.w) / (grain > 0.5 ? 0.05 : 0.05 + 0.16 * size), q, grain, smoothstep(sh * 0.45, sh + 0.02, t));
  mv.xy += o;
  gl_Position = projectionMatrix * mv;
  vUv = vec2((mod(cell, 4.0) + 0.5 + position.x) * 0.25, (cell < 4.0 ? 0.75 : 0.25) + position.y * 0.5);
  vC = vec4(iC.rgb, a);
}`;
const FRAG = /* glsl */ `
uniform sampler2D tS; // tools/sand-tex.py
uniform vec3 uSun, uAmb;
varying vec2 vUv;
varying vec4 vC;
varying vec3 vL;
varying vec4 vS;
void main() {
  vec4 s = texture2D(tS, vUv, vS.z > 0.5 ? -0.7 : 0.0);
  float a = s.a, m = s.b;
  vec3 E;
  if (vS.z > 0.5) {
    a = min(1.0, a * 1.8) * vC.a * clamp(vS.x, 0.0, 1.0);
    E = (uAmb + uSun * mix(0.3, 1.0, vS.w)) * (0.35 + 0.85 * m);
  } else {
    // 부피 있는 먼지: 해가 어느 쪽에 있든 그쪽이 밝고 반대쪽은 그늘, 해를 마주 보면 얇은 가장자리가 환하게 비침
    float xy = length(vL.xy), k = a, fr = 1.03 - 0.33 * a, bk = max(0.1, 1.66 - 0.84 * m - 1.67 * a + 1.59 * m * a);
    float lit = m * xy * xy + dot(s.rg - 0.5, vL.xy) * xy * 1.25 + fr * max(vL.z, 0.0) * vL.z + bk * 1.5 * min(vL.z, 0.0) * vL.z;
    float er = vS.y * 0.42; // 나이 들수록 얇은 데부터 흩어짐
    a = smoothstep(er, er + 0.8, a) * vC.a * smoothstep(0.0, 1.0, vS.x);
    E = uAmb * (0.5 + 0.6 * m) + uSun * ((max(lit, 0.04) + 0.12 * vC.rgb) * mix(0.4, 1.0, vS.w)) * 1.42;
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC.rgb * E * 0.3183099, a);
}`;

export class SandSpray {
  // uni: uSunV (카메라 기준 해 방향 — Wreck과 같이 씀), k: 등급별 양 (1 높음 ~ 0.4 아주 낮음), wind: 바람 부는 쪽 (화면 좌표 x, z)
  constructor({ scene, uni, k = 1, wind = null }) {
    this.k = k; this.t = 0; this.end = -1; this.warm = false; this.shade = 0;
    const n = [SAND.cap.plume, SAND.cap.puff, SAND.cap.sheet].map((c) => Math.round(c * (0.3 + 0.7 * k)));
    this.sun = [0, 1, 0]; // 해 방향 (화면 좌표 — Wreck.setLight)
    this.reg = []; // 오래 남는 먼지 · 짙은 먼지 · 모래 (따로 돌려 써야 금방 사라지는 것이 오래 남는 것을 밀어내지 않음). 이 차례로 그려짐
    let at = 0;
    for (const c of n) { this.reg.push({ a: at, n: c, p: 0, d: 0 }); at += c; }
    this.n = at;
    const A = (this.A = new Float32Array(at * STRIDE)).fill(0);
    for (let i = 0; i < at; i++) { A[i * STRIDE + 3] = -1e6; A[i * STRIDE + 8] = 1; A[i * STRIDE + 16] = 1; }
    const buf = (this.buf = new THREE.InstancedInterleavedBuffer(A, STRIDE, 1)); buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    [['iP', 4, 0], ['iV', 4, 4], ['iK', 4, 8], ['iC', 4, 12], ['iD', 4, 16]].forEach(([name, size, off]) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, size, off)));
    g.instanceCount = at;
    const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true; // (그림이 오기 전엔 안 보임)
    const w = wind ? Math.hypot(wind.x, wind.y) || 1 : 1;
    this.uni = { uSun: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uSunV: uni.uSunV, tS: { value: none }, uT: { value: 0 }, uShut: { value: SAND.shut }, uCamV: { value: new THREE.Vector3() },
      uWind: { value: wind ? new THREE.Vector3((wind.x / w) * SAND.wind, 0, (wind.y / w) * SAND.wind) : new THREE.Vector3() } };
    this.ready = new Promise((ok) => new THREE.TextureLoader().load(asset('assets/fx/sand.webp'), (t) => { t.anisotropy = 1; this.uni.tS.value = t; ok(); }, undefined, () => { console.warn('sand texture'); ok(); }));
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uni, transparent: true, depthWrite: false });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'sand'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
    // 카메라 빠르기 (알갱이가 늘어져 보이는 쪽 — 2인용은 화면마다 다른 카메라)
    this.cams = new Map();
    const at0 = new THREE.Vector3();
    this.mesh.onBeforeRender = (r, sc, cam) => {
      const p = at0.setFromMatrixPosition(cam.matrixWorld), c = this.cams.get(cam);
      if (!c) this.cams.set(cam, { p: p.clone(), t: this.t, v: new THREE.Vector3() });
      else if (this.t > c.t) {
        const dt = this.t - c.t;
        if (dt < 0.2 && p.distanceToSquared(c.p) < 100) c.v.subVectors(p, c.p).divideScalar(dt); else c.v.set(0, 0, 0);
        c.p.copy(p); c.t = this.t;
      }
      this.uni.uCamV.value.copy(c ? c.v : at0.set(0, 0, 0));
      m.uniformsNeedUpdate = true;
    };
    scene.add(this.mesh);
  }

  // 빛 (매 프레임): sun 햇빛(해를 마주 본 면의 조도), dir 해 방향(화면 좌표), E 땅이 받는 조도(하늘빛 + 햇빛 — sky.illuminance)
  //   먼지 덩이는 낮은 해도 옆에서 다 받으므로, 해가 지평선에 가까우면 언덕·절벽에 가리는 만큼 줄임. 그늘은 하늘빛 + 모래에 되비친 빛
  light(sun, dir, E) {
    const u = this.uni, up = Math.max(0, dir.y), lum = 0.2126 * sun.x + 0.7152 * sun.y + 0.0722 * sun.z, sky = Math.max(E - lum * up, E * 0.12);
    dir.toArray(this.sun);
    const w = clamp(up / 0.2, 0, 1), b = clamp(-dir.y / 0.04, 0, 1), tint = (dusk, day, night) => (dusk + (day - dusk) * w) * (1 - b) + night * b; // 하늘빛: 노을 때 붉고, 해가 지면 푸름
    u.uSun.value.copy(sun).multiplyScalar(clamp(up / 0.16, 0, 1) ** 0.6);
    u.uAmb.value.set((sun.x * up + sky) * 0.19 + sky * tint(2.1, 0.85, 0.75), (sun.y * up + sky) * 0.1 + sky * tint(0.8, 0.88, 0.95), (sun.z * up + sky) * 0.055 + sky * tint(0.6, 1.1, 1.5));
  }

  _emit(reg, t0, x, y, z, vx, vy, vz, floor, life, s0, s1, cell, c, b, a, k, vt, grain, len = 0) {
    const R = this.reg[reg], A = this.A;
    R.p = (R.p + R.n - 1) % R.n; R.d++; // 거꾸로 채움: 새것이 먼저 그려짐 (차 뒤에서 보면 먼 것 → 가까운 것 차례)
    const i = (R.a + R.p) * STRIDE;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = t0;
    A[i + 4] = vx; A[i + 5] = vy; A[i + 6] = vz; A[i + 7] = floor;
    A[i + 8] = life; A[i + 9] = s0; A[i + 10] = s1; A[i + 11] = cell + Math.random() * 0.996 + 0.002;
    A[i + 12] = c[0] * b; A[i + 13] = c[1] * b; A[i + 14] = c[2] * b; A[i + 15] = a;
    A[i + 16] = k; A[i + 17] = vt; A[i + 18] = grain + this.shade; A[i + 19] = len;
    if (t0 + life > this.end) this.end = t0 + life;
  }

  // 바퀴 하나, 한 프레임. st: 그 차의 모음 { acc: Float32Array(16) }, i: 바퀴 번호
  // W: x, y, h 땅에 닿은 자리 (게임 좌표) · ch, sh 차 방향 · u 앞으로, v 왼쪽으로 가는 빠르기(그 바퀴 m/s) · vx, vy 차 속도 (게임 좌표)
  //    spin 헛돌아 겉면이 더 빠른 만큼(m/s) · back 후진 · lock 잠긴 정도 · rear 뒷바퀴 · amt 모래 양(1 모래밭) · pal 색 · d 보는 자리에서 거리
  wheel(st, i, W, dt) {
    const K = this.k, R = SAND.rate, P = W.pal, acc = st.acc, o = i * 4, roll = W.u, ar = Math.abs(roll), lat = Math.abs(W.v), sv = Math.sign(W.v);
    const tread = roll * (1 - W.lock) + W.spin * (W.back ? -1 : 1), at = Math.abs(tread); // 바퀴 겉면 빠르기 (뒤쪽으로)
    const thrown = clamp((at - 2.5) / 13, 0, 1.15) * (W.rear ? 1 : SAND.front), dig = clamp(W.spin / 7, 0, 1) * 1.1;
    const plough = clamp((lat - 1.2) / 6.5, 0, 1) + W.lock * clamp(ar / 12, 0, 1) * 0.7;
    const A = Math.min(1.9, thrown + dig + plough) * W.amt, A1 = Math.min(1, A), side = plough / (thrown + dig + plough + 1e-6);
    if (A < 0.02) return;
    const fast = 1 + clamp((Math.max(at, lat) - 14) / 22, 0, 1) * 0.9; // 빠를수록 더 (지나간 길 1m에 남는 양이 줄지 않게)
    const near = W.d < SAND.far[0] ? 1 : 0, T1 = this.t + dt, { ch, sh } = W, kd = P.k * (W.dust ?? 1);
    acc[o] += R.sheet * A * (0.3 + 0.7 * K) * fast * dt * (near ? 1 : 0.35);
    acc[o + 1] += near && W.amt > 0.4 ? R.grain * A * K * fast * dt : 0;
    const nPuff = R.puff * (0.5 + 0.5 * A1) * Math.min(1, A * 7) * kd * (0.45 + 0.55 * K) * fast, nPlume = R.plume * A1 * clamp((Math.hypot(ar, lat) - 3) / 12, 0, 1) * kd * (0.5 + 0.5 * K) * fast;
    acc[o + 2] += nPuff * dt; acc[o + 3] += nPlume * dt;
    // 차 그늘: 해 반대쪽으로 길게 늘어진 그림자(높이 1m)와 차 뒤 1m를 지나 햇빛으로 나올 때까지
    const S = this.sun, el = Math.max(0.08, S[1]), back = Math.max(0, (S[0] * ch + -S[2] * sh) / el) * (Math.sign(roll) || 1);
    this.shade = Math.min(0.5, (0.4 + 0.8 * Math.min(6, back)) / Math.max(4, ar + W.spin * 0.6));
    // (f 앞으로, l 왼쪽으로) m·m/s → 화면 좌표. 프레임 사이를 달려온 길에 고루: j = 이번 프레임의 끝에서 얼마나 전에 나왔나
    const put = (reg, f, l, up, vf, vl, vu, life, s0, s1, cell, c, b, a, k, vt, grain, len) => {
      const j = Math.random() * dt;
      this._emit(reg, T1 - j, W.x + f * ch - l * sh - W.vx * j, W.h + up, -(W.y + f * sh + l * ch - W.vy * j), vf * ch - vl * sh, vu, -(vf * sh + vl * ch), W.h, life, s0, s1, cell, c, b, a, k, vt, grain, len);
    };
    for (let kind = 0; kind < 2; kind++) while (acc[o + kind] >= 1) { // 0 모래 줄기 · 1 굵은 알갱이
      acc[o + kind] -= 1;
      const big = kind === 1, c = big ? rand(0.5, 0.95) : rand(0.32, 0.7); // 바퀴 겉면 빠르기를 얼마나 따라가나
      let f, l, up, vf, vl, vu;
      if (Math.random() < side) { // 옆으로 미끄러지거나 잠겨서 밀어 올림
        const push = Math.max(lat, ar * W.lock * 0.5);
        f = rand(-0.2, 0.25); l = sv * 0.17 + rand(-0.06, 0.06); up = rand(0.02, 0.12);
        vl = sv * (lat * rand(0.55, 1.3) + rand(0.2, 1.1)) + rand(-0.5, 0.5); vf = roll * rand(0.1, 0.65); vu = Math.min(7, push * rand(0.15, big ? 0.65 : 0.5) + rand(0.3, 1.1));
      } else { // 겉면에 실려 뒤 위로
        const r = Math.random(), th = 0.1 + (big ? 0.72 : 0.62) * r * Math.sqrt(r) + 0.2 * dig * Math.random();
        f = -(0.06 + 0.33 * Math.sin(th)) * (tread < 0 ? -1 : 1); l = rand(-0.14, 0.14); up = 0.03 + 0.33 * (1 - Math.cos(th));
        vf = c * (roll - tread * Math.cos(th)); vu = c * at * Math.sin(th); vu = (big ? 6 : 4.4) * (1 - Math.exp(-vu / (big ? 5 : 3.8))) + rand(0, 0.4); vl = rand(-0.5, 0.5) * (1 + at * 0.03) + W.v * rand(0.2, 0.6);
      }
      const vt = big ? rand(4.5, 9) : rand(1.6, 4.2);
      if (big) put(SHEET, f, l, up, vf, vl, vu, 0.35 + vu * 0.21, rand(0.12, 0.2), rand(0.3, 0.62), Math.random() < 0.7 ? 7 : 6, P.g, rand(0.7, 1.05), rand(0.7, 1), 9.81 / vt, vt, 1);
      else if (W.amt < 0.4) put(SHEET, f, l, up, vf, vl, vu, 0.3 + vu * 0.2, rand(0.14, 0.24), rand(0.4, 0.8), Math.random() < 0.6 ? 7 : 6, P.g, rand(0.85, 1.12), rand(0.3, 0.6), 9.81 / vt, vt, 1); // 길 위에 조금 깔렸거나 바퀴에 묻은 모래: 성긴 알갱이만
      else { const q = Math.random(); put(SHEET, f, l, up, vf, vl, vu, 0.34 + vu * 0.22, rand(0.24, 0.44), rand(0.9, 1.8) * (0.6 + 0.4 * A1), q < 0.4 ? 4 : q < 0.75 ? 5 : 6, mixC(P.g, P.d, rand(0, 0.45)), rand(0.85, 1.12), rand(0.4, 0.8) * (0.45 + 0.55 * A1), 9.81 / vt, vt, 1); }
    }
    const thin = 1 - clamp(A1 / 0.6, 0, 1); // 모래가 조금뿐이면 덩이 대신 넓고 옅은 먼지
    const go = Math.hypot(roll, W.v), gap = (n) => Math.min(2.6, go / Math.max(1, n)); // 하나가 맡는 길이 (m)
    while (acc[o + 2] >= 1) { // 바퀴 바로 뒤에서 피어오르는 짙은 먼지
      acc[o + 2] -= 1;
      put(PUFF, rand(-0.62, -0.26) * (W.back ? -1 : 1), rand(-0.16, 0.16) + sv * side * 0.2, rand(0.06, 0.16), roll * rand(0.1, 0.34) - (W.back ? -1 : 1) * W.spin * rand(0.1, 0.4), rand(-0.8, 0.8) + W.v * rand(0.3, 0.8), rand(0.3, 1.4) * (0.5 + 0.6 * A1),
        rand(0.8, 1.6), rand(0.34, 0.55) * (1 + 1.3 * thin), rand(1.6, 2.7) * (0.6 + 0.4 * A1 + 0.5 * thin), Math.min(3, Math.floor(Math.random() * 3 + thin * 2)), mixC(P.g, P.d, rand(0.35, 0.9)), rand(0.94, 1.06), (0.06 + 0.6 * A1 ** 1.25) * Math.min(1, kd + 0.2), rand(1.7, 2.9), -0.05, 0, gap(nPuff) * 0.9);
    }
    while (acc[o + 3] >= 1) { // 뒤에 오래 남아 바람에 흘러가는 먼지
      acc[o + 3] -= 1;
      put(PLUME, rand(-1.5, -0.5), rand(-0.4, 0.4), rand(0.25, 0.5), roll * rand(0.12, 0.3), rand(-0.6, 0.6) + W.v * rand(0.2, 0.6), rand(0.15, 0.75),
        rand(2.4, 4.8), rand(0.8, 1.3), rand(2.6, 4.4) * (0.6 + 0.4 * A1), 1 + Math.floor(Math.random() * 3), P.d, rand(0.95, 1.05), (0.03 + 0.17 * A1) * Math.min(1, kd + 0.2), rand(0.8, 1.4), rand(-0.08, 0.04), 0, gap(nPlume) * 0.8);
    }
  }

  update(dt) {
    this.t += dt;
    let dirty = false;
    for (const R of this.reg) {
      if (!R.d) continue;
      const d = Math.min(R.d, R.n), a = R.a + R.p, tail = Math.min(d, R.n - R.p); // 새로 쓴 칸 (끝을 넘으면 앞쪽까지 두 조각)
      this.buf.addUpdateRange(a * STRIDE, tail * STRIDE);
      if (d > tail) this.buf.addUpdateRange(R.a * STRIDE, (d - tail) * STRIDE);
      R.d = 0; dirty = true;
    }
    if (dirty) this.buf.needsUpdate = true;
    this.uni.uT.value = this.t;
    const on = this.t < this.end;
    if (!on && this.t > 900) { this.t = 0; this.end = -1; this.cams.clear(); } // (오래 켜 두어도 시간이 거칠어지지 않게)
    this.mesh.visible = on || this.warm;
  }

  clear() { this.end = -1; for (let i = 0; i < this.n; i++) this.A[i * STRIDE + 3] = -1e6; this.buf.clearUpdateRanges(); this.buf.needsUpdate = true; for (const R of this.reg) R.d = 0; this.mesh.visible = this.warm; }
  // 지금 떠 있는 수 (시험용)
  alive() { const A = this.A; return this.reg.map((R) => { let c = 0; for (let i = R.a; i < R.a + R.n; i++) { const q = this.t - A[i * STRIDE + 3]; if (q >= 0 && q < A[i * STRIDE + 8]) c++; } return c; }).join('/'); }
}
