// 시한폭탄 (오토바이 필살기 — 사용자 "오토바이 약간 C4? 시한폭탄 같은 거 오토바이에다 붙히는 컨셉으로"): 테이프로 묶은 덩이 셋 + 붉은 숫자가 줄어드는 상자 + 깜빡이는 불
//   모양은 tools/eject/bomb.h로 만들어 assets/fp/fp.glb에 같이 넣은 것. 왼손이 옆에서 꺼내 연료통에 탁 붙이는 움직임(1인칭 손·폭탄)도 여기서. 때는 js/ult/bike.js EJECT.stick · 남은 초 fuseLeft
import * as THREE from 'three';
import { EJECT } from './bike.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, D2R = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
// 폭탄이 붙는 자리 (오토바이 좌표 m: 앞 −z · 오른쪽 +x · 위 +y) · 상자 가운데와 화면이 보는 쪽 (bomb.h와 같게)
const ON = { p: [0, 1.043, -0.078], rx: 0.10 }, BOX = { c: [0.029, 0.060, 0.003], z: [0, 0.8988, 0.4384], y: [0, 0.4384, -0.8988] };
// 왼손 (1인칭): [켠 뒤 초, 붙은 폭탄에서 본 손목 자리, 돌림 y·x·z °, 쥔 몫]. 왼팔은 거울이라 왼쪽이 +x
const T = EJECT.stick;
export const HAND = [
  [0.20, [0.30, -0.30, 0.40], [22, 0, -30], 1], [T - 0.21, [0.135, 0.285, 0.115], [36, -20, -14], 1], [T, [0.092, 0.126, 0.066], [40, -33, -5], 1], [T + 0.09, [0.092, 0.122, 0.066], [40, -34, -5], 1], [T + 0.22, [0.165, 0.200, 0.055], [30, -14, 0], 0],
];
const BACK = T + 0.44; // 핸들을 다시 잡는 때
const E1 = new THREE.Euler(0, 0, 0, 'YXZ'), MIR = new M4().makeScale(-1, 1, 1), ONE = new V(1, 1, 1), _q = new Q(), _q2 = new Q(), _p = new V(), _p2 = new V(), _m = new M4(), _m2 = new M4();
const B1 = new M4().compose(new V(...ON.p), new Q().setFromAxisAngle(new V(1, 0, 0), ON.rx), ONE), KEY = HAND.map(([t, p, r, h]) => ({ t, h, p: new V(...p), q: new Q().setFromEuler(E1.set(r[1] * D2R, r[0] * D2R, r[2] * D2R)) }));
const inB = (p, q, out) => out.multiplyMatrices(B1, _m2.compose(p, q, ONE)); // (붙은 자리 기준 → 오토바이 좌표, 거울)
const GRAB = inB(KEY[2].p, KEY[2].q, new M4()).invert().multiply(B1); // 손에서 본 폭탄
// 켠 뒤 th초의 왼손 (오토바이 좌표, 거울): m 손목 자리·돌림, 돌려줌 { k 핸들에서 떠난 몫, h 쥔 몫 }
const O = { k: 0, h: 0 };
export function handAt(th, m) {
  O.k = O.h = 0; if (!(th > 0) || th >= BACK) return O; const n = KEY.length - 1; O.k = sm(th / KEY[0].t) * (1 - sm((th - KEY[n].t) / (BACK - KEY[n].t)));
  if (th <= KEY[0].t) { O.h = 1; inB(KEY[0].p, KEY[0].q, m); return O; } if (th >= KEY[n].t) { inB(KEY[n].p, KEY[n].q, m); return O; }
  let i = 0; while (th > KEY[i + 1].t) i++; const a = KEY[i], b = KEY[i + 1], u = (th - a.t) / (b.t - a.t), e = i === 1 ? u * u * (1.6 - 0.6 * u) : sm(u); O.h = a.h + (b.h - a.h) * sm(u * 1.6);
  _p.copy(a.p).lerp(b.p, e); if (!i) _p.x += 0.05 * Math.sin(Math.PI * u); _q.copy(a.q).slerp(b.q, e); inB(_p, _q, m); return O;
}
// 폭탄의 자리 (오토바이 tilt 기준)
export function bombAt(th, m) { if (th >= T) return m.copy(B1); handAt(Math.max(th, KEY[0].t), _m).k; return m.copy(MIR).multiply(_m).multiply(GRAB).multiply(MIR); }

// ---------- 그림 ----------
const DV = /* glsl */ `varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const DF = /* glsl */ `
uniform float uS, uGain; varying vec2 vQ;
float bar(vec2 p) { p = abs(p); return max(p.y - 0.085, p.x + p.y - 0.42); }
float dig(vec2 p, int m) { // 일곱 토막 숫자
  float d = 9.0; if ((m & 1) != 0) d = min(d, bar(p - vec2(0.0, 0.90))); if ((m & 2) != 0) d = min(d, bar((p - vec2(0.44, 0.45)).yx)); if ((m & 4) != 0) d = min(d, bar((p - vec2(0.44, -0.45)).yx)); if ((m & 8) != 0) d = min(d, bar(p - vec2(0.0, -0.90)));
  if ((m & 16) != 0) d = min(d, bar((p - vec2(-0.44, -0.45)).yx)); if ((m & 32) != 0) d = min(d, bar((p - vec2(-0.44, 0.45)).yx)); if ((m & 64) != 0) d = min(d, bar(p)); return d; }
int mask(int n) { return n == 0 ? 63 : n == 1 ? 6 : n == 2 ? 91 : n == 3 ? 79 : n == 4 ? 102 : n == 5 ? 109 : n == 6 ? 125 : n == 7 ? 7 : n == 8 ? 127 : 111; }
void main() {
  int T = int(max(uS, 0.0) * 100.0 + 0.5); float y = (vQ.y - 0.5) * 2.0 / 0.78, d = 9.0, a = 9.0, w = fwidth(y) * 1.2;
  for (int i = 0; i < 4; i++) { float c = i == 0 ? 0.130 : i == 1 ? 0.345 : i == 2 ? 0.655 : 0.870; vec2 p = vec2((vQ.x - c) / 0.160 - 0.07 * y, y); if (abs(p.x) > 0.75) continue; int n = i == 0 ? T / 1000 : i == 1 ? T / 100 : i == 2 ? T / 10 : T; d = min(d, dig(p, mask(n - (n / 10) * 10))); a = min(a, dig(p, 127)); }
  { vec2 p = vec2((vQ.x - 0.5) / 0.160, y + 0.86); float q = max(abs(p.x), abs(p.y)) - 0.105; d = min(d, q); a = min(a, q); }
  float on = step(0.0, uS), l = 1.0 - smoothstep(-w, w, d), g = exp(-max(d, 0.0) * 5.0) * 0.16; gl_FragColor = vec4(vec3(1.0, 0.045, 0.015) * ((l * 5.5 + g * 3.0) * on + (1.0 - smoothstep(-w, w, a)) * 0.030) * uGain, 1.0); }`;
const HV = /* glsl */ `uniform float uR; varying vec2 vQ; void main() { vQ = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float d = -c.z; c.xyz *= 1.0 - 0.03 / max(0.1, length(c.xyz)); c.xy += position.xy * uR * (0.055 + 0.036 * d); gl_Position = projectionMatrix * c; }`;
const HF = /* glsl */ `uniform float uK; varying vec2 vQ; void main() { float r = length(vQ); if (r > 1.0) discard; float k = pow(1.0 - r, 3.0) * 1.1 + exp(-r * r * 90.0) * 2.4; gl_FragColor = vec4(vec3(1.0, 0.055, 0.02) * k * uK, 0.0); }`;
let dGeo = null, hGeo = null, lGeo = null, pGeo = null, tag = null;
function build() {
  dGeo = new THREE.PlaneGeometry(0.0800, 0.0310); hGeo = new THREE.PlaneGeometry(2, 2); lGeo = new THREE.CircleGeometry(0.0036, 14);
  // 덩이에 찍힌 글씨 (탄 사람 쪽 옆면 · 왼쪽 윗면)
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#16150f'; g.textBaseline = 'middle'; g.font = "900 82px 'Steer Wide', 'Arial Black', sans-serif"; g.fillText('C4', 6, 50); g.fillRect(172, 16, 76, 10); g.fillRect(172, 43, 76, 10); g.fillRect(172, 70, 48, 10);
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.globalAlpha = Math.random() * 0.7; g.fillRect(Math.random() * 256, Math.random() * 96, 1 + Math.random() * 3, 1 + Math.random() * 2); } // (닳은 자국)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; tag = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.82, roughness: 0.6, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const P = [], N = [], U = [], I = [], quad = (o, x, y, n) => { const k = P.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(o[0] + x[0] * a + y[0] * b, o[1] + x[1] * a + y[1] * b, o[2] + x[2] * a + y[2] * b); N.push(...n); U.push(a, b); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad([-0.004, 0.0135, 0.0636], [0.062, 0, 0], [0, 0.0232, 0], [0, 0, 1]); quad([-0.113, 0.0472, 0.0530], [0.052, 0, 0], [0, 0, -0.0195], [0, 1, 0]); pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); pGeo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); pGeo.setIndex(I);
}
export class C4 {
  constructor(geo, mat) {
    if (!dGeo) build(); this.g = new THREE.Group(); this.g.name = 'c4'; this.g.matrixAutoUpdate = false; this.g.visible = false; const b = new THREE.Mesh(geo, mat); b.castShadow = false; b.receiveShadow = true;
    this.U = { uS: { value: -1 }, uGain: { value: 1 } }; const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, z = new V(...BOX.z), y = new V(...BOX.y), x = new V(1, 0, 0), q = new Q().setFromRotationMatrix(new M4().makeBasis(x, y, z)), at = (dx, dy, dz, o) => { o.position.set(...BOX.c).addScaledVector(x, dx).addScaledVector(y, dy).addScaledVector(z, dz); o.quaternion.copy(q); return o; };
    const d = at(0.006, 0.004, 0.0121, new THREE.Mesh(dGeo, new THREE.ShaderMaterial({ vertexShader: DV, fragmentShader: DF, uniforms: this.U, ...ADD }))); this.led = at(-0.048, 0.0135, 0.0163, new THREE.Mesh(lGeo, new THREE.MeshBasicMaterial({ color: 0x300402 })));
    this.H = { uK: { value: 0 }, uR: { value: 1 } }; this.halo = at(-0.048, 0.0135, 0.018, new THREE.Mesh(hGeo, new THREE.ShaderMaterial({ vertexShader: HV, fragmentShader: HF, uniforms: this.H, ...ADD }))); this.g.add(b, d, this.led, this.halo, new THREE.Mesh(pGeo, tag)); this.g.traverse((o) => { o.frustumCulled = false; }); d.renderOrder = 6; this.halo.renderOrder = 7;
  }
  // tilt 붙일 오토바이 · th 켠 뒤 초 · left 남은 초 (−1 안 켜짐) · lit 불이 켜진 만큼 0~1 · gain 밝기
  put(tilt, th, left, lit, gain) {
    if (this.g.parent !== tilt) tilt.add(this.g); bombAt(th, this.g.matrix); this.g.matrixWorldNeedsUpdate = true; this.g.visible = true; this.U.uS.value = left; this.U.uGain.value = gain; this.led.material.color.setRGB(0.10 + 9 * lit * gain, 0.006 + 0.5 * lit * gain, 0.004 + 0.15 * lit * gain); this.H.uK.value = 2.6 * lit * gain; this.halo.visible = lit > 0.01;
  }
  off() { this.g.visible = false; }
}
