// 네모 세상 재질: 빛은 거의 다 구워 두고 색만 스테이지에 맞춰 바뀜 (모든 재질이 같이 보는 AIR). 가까이서는 네모 사이 금과 네모마다 조금씩 다른 밝기
import * as THREE from 'three';
import { LAMP_GLSL } from './lamps.js';

const v3 = () => ({ value: new THREE.Vector3() });
// 지금 공기: uSun 해 · uSunD 해 쪽 · uSky 위 빛 · uGnd 아래 빛 · uFog 먼 데(rgb + 1/m) · uFogS 해 쪽 먼 데 · uEm 네온 · uTime
export const AIR = { uSun: v3(), uSunD: v3(), uSky: v3(), uGnd: v3(), uFog: { value: new THREE.Vector4(1, 1, 1, 0.001) }, uFogS: v3(), uEm: { value: 0 }, uTime: { value: 0 } };
export function setAir(a) { AIR.uSun.value.set(...a.sun); AIR.uSunD.value.set(...a.dir); AIR.uSky.value.set(...a.sky); AIR.uGnd.value.set(...a.gnd); AIR.uFog.value.set(a.fog[0], a.fog[1], a.fog[2], a.fogK); AIR.uFogS.value.set(...a.fogS); AIR.uEm.value = a.em; }

export const AIR_GLSL = /* glsl */ `
uniform vec3 uSun, uSunD, uSky, uGnd, uFogS; uniform vec4 uFog; uniform float uEm, uTime;
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
// 먼 데: 해 쪽은 해 색으로. v 카메라에서 그 자리까지
vec3 fogCol(vec3 v) { float a = max(0., dot(normalize(v.xz + 1e-4), normalize(uSunD.xz + 1e-4))); return mix(uFog.rgb, uFogS, a * a * a); }
float fogK(float d) { d *= uFog.w; return 1. - exp(-d * d * 1.15); }
`;
// 색칠하는 쪽에서만 (fwidth)
export const CELL_GLSL = /* glsl */ `
// 네모 낱낱: q 면 안의 자리(네모 단위) → 곱할 밝기
float cell(vec2 q, float seed) { vec2 w = fwidth(q); float m = max(w.x, w.y), k = 1. - smoothstep(.12, .55, m); if (k <= 0.) return 1.; vec2 e = abs(fract(q) - .5); float l = smoothstep(.455 - m, .5, max(e.x, e.y)); return 1. + k * ((h12(floor(q) + seed) - .5) * .13 - l * .13); }
`;
export const LAMPS = LAMP_GLSL.replace('vec3 E = glowAt(wp);', 'vec3 E = vec3(0.);');
// 탈것 그림자: 해 쪽으로 이은 선이 탈것 상자를 지나면 그늘 (그림자 지도 없이 셈 — 약한 기기에서도 늘 땅에 붙어 보임) + 바로 밑 어둠
//   uCarA 바닥 가운데 xyz · 반너비 (0이면 없음), uCarB 앞 방향 xz · 반길이 · 키. 가까운 것부터 NC대
export const NC = 6;
export const CARS = { uCarA: { value: Array.from({ length: NC }, () => new THREE.Vector4()) }, uCarB: { value: Array.from({ length: NC }, () => new THREE.Vector4(1, 0, 1, 1)) } };
export const SHADE_GLSL = /* glsl */ `
uniform vec4 uCarA[${NC}], uCarB[${NC}];
vec2 carShadow(vec3 p) { // x 해가 닿는 몫, y 둘레 빛
  vec2 o = vec2(1.), s = uSunD.xz / max(uSunD.y, .14);
  for (int i = 0; i < ${NC}; i++) { vec4 A = uCarA[i], B = uCarB[i]; if (A.w <= 0.) break; vec2 r = p.xz - A.xz; if (dot(r, r) > 190.) continue; vec2 c = vec2(dot(r, B.xy), r.x * B.y - r.y * B.x), q = vec2(dot(s, B.xy), s.x * B.y - s.y * B.x), L = vec2(B.z, A.w); q += vec2(1e-3) * step(abs(q), vec2(1e-3));
    vec2 u = (-L - c) / q, v = (L - c) / q, a = min(u, v), b = max(u, v); float h = max(0., A.y - p.y), lo = max(max(a.x, a.y), h), hi = min(min(b.x, b.y), h + B.w); o.x *= 1. - smoothstep(0., .22, (hi - lo) * length(q));
    vec2 d = abs(c) - L; o.y *= 1. - .66 * smoothstep(.32, -.30, max(d.x, d.y)) * (1. - smoothstep(.1, 1.2, h)); }
  return o; }`;
// 물건 (js/block/vox.js 그물): inst면 여러 개 (iP 자리·크기, iR cos·sin·밝기·흔들림 때)
const VERT = /* glsl */ `${AIR_GLSL}
attribute vec4 aC, aE;
#ifdef INST
attribute vec4 iP, iR;
#endif
uniform float uU, uNear, uFar; varying vec3 vL, vFg; varying vec2 vF; varying float vK, vS;
void main() {
  vec3 p = position, n = vec3(0.); vec2 h; float up = aE.z; 
#ifdef INST
#ifdef RAIL
  p.x *= iP.w; p.y += p.x * iR.w; p = vec3(p.x * iR.x + p.z * iR.y, p.y, -p.x * iR.y + p.z * iR.x) + iP.xyz; vS = 0.; float tint = 1.; // (난간: 길이에 맞게 늘이고 비탈에 맞게 기울임)
#else
  float t = uTime * 1.7 + iR.w * 6.2832; p.xz += aE.w * vec2(sin(t), cos(t * .8)) * .16; float sc = iP.w; p *= sc; p = vec3(p.x * iR.x + p.z * iR.y, p.y, -p.x * iR.y + p.z * iR.x) + iP.xyz;
#ifdef HOP
  { float a = floor((uTime * (2.6 + iR.w * 1.6) + iR.w * 9.) * 4.) / 4.; p.y += max(0., sin(a * 3.1416)) * .32 * step(.25, fract(iR.w * 7.)); } // (구경하는 사람: 폴짝폴짝)
#endif
  vS = iR.w * 91.; float tint = iR.z;
#endif
#else
  float tint = 1.; vS = 0.; p = (modelMatrix * vec4(p, 1.)).xyz;
#endif
  // 면 안의 자리: 옆면은 (가로, 높이), 위아래는 (가로, 세로) — normal은 축 하나
  h = abs(normal.y) > .5 ? position.xz : abs(normal.x) > .5 ? position.zy : position.xy; vF = h / uU;
  vec3 c = lin(aC.rgb) * tint, amb = mix(uGnd, uSky, up); vL = mix(c * (amb * aE.x + uSun * aC.a), c * (.95 + uEm * .5), aE.y * min(1., uEm * 1.4)); // (aE.y: 밤에 스스로 빛나는 몫)
  vec3 v = p - cameraPosition; vK = fogK(length(v)); vFg = fogCol(v); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = /* glsl */ `${AIR_GLSL} ${CELL_GLSL}
varying vec3 vL, vFg; varying vec2 vF; varying float vK, vS;
void main() { gl_FragColor = vec4(mix(vL * cell(vF, vS), vFg, vK), 1.); }`;
export function voxMaterial({ inst = true, u = 0.5 } = {}) { return new THREE.ShaderMaterial({ defines: inst ? { INST: 1 } : {}, uniforms: { ...AIR, uU: { value: u } }, vertexShader: VERT, fragmentShader: FRAG }); }
// 그물 자료 → 그물
export function voxGeometry(m) {
  const g = new THREE.BufferGeometry(), n = new Int8Array(m.p.length), P = m.p; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(m.c, 4, true)); g.setAttribute('aE', new THREE.BufferAttribute(m.e, 4, true));
  for (let i = 0; i < P.length; i += 12) { // 네 점씩: 어느 축이 같은가
    const ax = P[i] === P[i + 3] && P[i] === P[i + 6] ? 0 : P[i + 1] === P[i + 4] && P[i + 1] === P[i + 7] ? 1 : 2; for (let k = 0; k < 4; k++) n[i + k * 3 + ax] = 127; }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setIndex(new THREE.BufferAttribute(m.ix, 1)); return g;
}
