// 네모 세상 하늘: 띠로 끊긴 하늘색 + 점으로 찍은 해·달·별·오로라 + 멀리 겹겹이 선 산과 도시 (옛날 게임의 배경 그림처럼) + 네모 구름
import * as THREE from 'three';
import { AIR, AIR_GLSL, voxGeometry } from './blockmat.js';
import { Vox, col, h3, meshVox } from '../block/vox.js';

const v3 = () => ({ value: new THREE.Vector3() });
export const SKY = { d0: v3(), d1: v3(), d2: v3(), d3: v3(), uDisc: v3(), uCl: v3(), uCd: v3(), uK: { value: new THREE.Vector4() } /* 해 반지름° · 줄무늬 · 달 · 별 */, uAur: { value: 0 }, uFar: { value: new THREE.Vector3(0, 0, 0) } /* 지금 배경 · 다음 배경 · 섞임 */, uDir: v3() };
export function setSky(a, from, to, t) { for (const k of ['d0', 'd1', 'd2', 'd3']) SKY[k].value.set(...a[k]); SKY.uDisc.value.set(...a.disc); SKY.uCl.value.set(...a.cl); SKY.uCd.value.set(...a.cd); SKY.uK.value.set(a.discR, a.bars, a.moon, a.star); SKY.uAur.value = a.aur; SKY.uFar.value.set(from, to, t); SKY.uDir.value.set(...a.dir); }

const FRAG = /* glsl */ `${AIR_GLSL}
uniform vec3 d0, d1, d2, d3, uDisc, uCl, uCd, uFar, uDir; uniform vec4 uK; uniform float uAur; varying vec3 vD;
float n1(float x) { float i = floor(x), f = fract(x); return mix(h11(i), h11(i + 1.), f * f * (3. - 2. * f)); }
float p1(float a, float f) { float n = floor(f * 360. + .5), x = a / 360. * n, i = floor(x), t = fract(x); return mix(h11(mod(i, n) + n * .37), h11(mod(i + 1., n) + n * .37), t * t * (3. - 2. * t)); } // 한 바퀴(360도)에 딱 맞아떨어지는 소음
vec3 grad(float e) { return e < 7. ? mix(d0, d1, e / 7.) : e < 26. ? mix(d1, d2, (e - 7.) / 19.) : mix(d2, d3, min(1., (e - 26.) / 40.)); }
// 멀리 선 것들의 높이(°): az 도, k 스테이지, l 겹 (0 먼 것, 1 가까운 것)
float ridge(float az, float k, float l) {
  float a = floor(az / 1.5) * 1.5 + l * 97., w = az / 360.;
  if (k < .5) return (l < .5 ? 2.4 + 3.4 * p1(a, .055) + 1.2 * p1(a, .19) : .8 + 2.6 * p1(a, .09) + .6 * p1(a, .33));
  if (k < 1.5) { float m = p1(a + 111., .07); return l < .5 ? 1.2 + (m > .62 ? 5.2 : m > .5 ? 3. : .3) : .5 + 1.5 * p1(a + 259., .05); }
  if (k < 2.5) return l < .5 ? -1. : -1.;
  if (k < 3.5) { float m = abs(fract(a * .0222222 + .2 * p1(a, .05)) - .5) * 2.; return l < .5 ? 4. + 9. * m + 2.4 * p1(a, .3) : 1.8 + 5. * (1. - m) + 1.6 * p1(a, .41); }
  float b = floor(az / (l < .5 ? 2.25 : 3.6)), h = h11(b + l * 31.); return l < .5 ? 2. + 7. * h * h : 1. + 4.6 * h;
}
vec3 farCol(float az, float e, float k, float l, float h) {
  float a = floor(az / 1.5), t = floor(e / .75); vec3 c;
  if (k < .5) c = l < .5 ? vec3(.10, .34, .40) : vec3(.10, .38, .16);
  else if (k < 1.5) c = l < .5 ? (mod(t, 3.) < 1. ? vec3(.62, .25, .12) : vec3(.74, .34, .17)) : vec3(.84, .55, .26);
  else if (k < 2.5) c = vec3(.2);
  else if (k < 3.5) { float sn = step(h - (l < .5 ? 3.6 : 2.2) - 1.6 * h11(a), e); c = mix(l < .5 ? vec3(.13, .17, .42) : vec3(.10, .15, .33), vec3(.72, .80, 1.), sn); }
  else { c = l < .5 ? vec3(.05, .025, .15) : vec3(.025, .014, .09); }
  vec3 o = k > 3.5 ? c : c * (uSky * 1.1 + uSun * .75); o = mix(o, uFog.rgb, l < .5 ? .60 : .34);
  if (k > 3.5) { vec2 q = vec2(az / .5, e / .55); float on = step(.62, h12(floor(q) + l * 37.)) * step(abs(fract(q.x) - .5), .32) * step(abs(fract(q.y) - .5), .30); vec3 w = h12(floor(q / vec2(3., 9.)) + 5.) < .5 ? vec3(1., .72, .30) : h12(floor(q / vec2(3., 9.)) + 9.) < .5 ? vec3(.30, .85, 1.) : vec3(1., .35, .75); o = mix(o, w * (l < .5 ? .75 : 1.1), on * min(1., uEm) * (l < .5 ? .6 : .85)); }
  return o; }
vec3 layer(vec3 c, float az, float e, float k) { for (int i = 0; i < 2; i++) { float l = float(i), h = ridge(az, k, l); h = floor(h / .75) * .75; if (e < h) c = farCol(az, e, k, l, h); } return c; }
void main() {
  vec3 d = normalize(vD); float e = degrees(asin(clamp(d.y, -1., 1.))), az = degrees(atan(-d.z, d.x)) + 180.;
  // 띠: 위로 갈수록 넓게, 띠가 바뀌는 데는 점을 섞음
  float ec = (floor(e / .8) + .5) * .8, ch = mod(floor(az / .8) + floor(e / .8), 2.), t = sqrt(max(ec, 0.)) * 2.1, f = fract(t); t = floor(t) + (f > .80 && ch > .5 ? 1. : 0.); vec3 c = grad((t / 2.1) * (t / 2.1));
  c = mix(c, uFogS * 1.05, .55 * exp(-max(ec, 0.) * .11) * pow(max(0., dot(normalize(d.xz), normalize(uDir.xz))), 5.)); // 해 쪽 지평선
  // 별
  if (uK.w > .01 && e > 3.) { vec2 q = vec2(az * cos(radians(floor(e / 6.) * 6.)), e) / .62; float h = h12(floor(q)); vec2 g = abs(fract(q) - .5); if (h > .985) { float tw = .55 + .45 * step(.35, fract(uTime * (.3 + h11(h * 91.)) + h * 40.)); c += vec3(.9, .94, 1.) * uK.w * tw * step(max(g.x, g.y), h > .9965 ? .42 : .24) * smoothstep(4., 16., e); } }
  // 오로라: 세로로 늘어진 네모 커튼
  if (uAur > .01 && e > 9. && e < 58.) { float a = floor(az / 1.125) * 1.125; for (int i = 0; i < 2; i++) { float j = float(i), b = 15. + 9. * p1(a + j * 131. + uTime * .6, .030) + 6. * sin(a * .0523599 + j * 2. + uTime * .06) + j * 9., hh = 9. + 15. * p1(a + j * 47. + uTime * .8, .13), y = (ec - b) / hh; if (y > 0. && y < 1.) { float q = floor((1. - y) * 5.) / 5.; c += mix(vec3(.45, .16, .85), vec3(.10, .95, .55), q) * q * .42 * uAur * (.45 + .55 * p1(a + uTime * 1.3, .37)); } } }
  // 해·달: 점으로 찍은 동그라미
  { vec3 s = uDir, r = normalize(cross(vec3(0., 1., 0.), s)), u = cross(s, r); float z = dot(d, s); if (z > .5) { vec2 q = vec2(dot(d, r), dot(d, u)) / z * 57.2958; float px = uK.x / 7.5; vec2 g = floor(q / px) + .5; float D = length(g), R = 7.5; vec3 k = uDisc;
      if (uK.y > .01) { k = mix(vec3(1., .30, .42), uDisc, clamp((g.y + 7.) / 11., 0., 1.)); float y = g.y; if (y < 2. && mod(floor(-y + 2.), 3.) < 1. + step(y, -4.)) D += 99. * uK.y; } // 노을 해: 아래쪽은 줄무늬로 끊김
      if (uK.z > .5) { k *= 1. - .16 * step(length(g - vec2(-2.5, 1.5)), 1.8) - .13 * step(length(g - vec2(2.5, -2.5)), 1.4) - .10 * step(length(g - vec2(3., 3.)), 1.1); }
      if (D < R) c = k * 1.25; else c += uDisc * .30 * exp(-(D > 90. ? length(q) / px - R : D - R) * .28) * (1. - uK.z * .55); } }
  // 지평선에 깔린 뭉게구름
  { float a = floor(az / 1.2) * 1.2, h = 3. + 5.5 * p1(a + uTime * .04, .085) * p1(a + 40., .031) + 1.4 * p1(a, .43); h = floor(h / .8) * .8; float b = 1.2 + 1.2 * p1(a + 70., .11); if (e < h && e > b && h > 4.4) { float top = step(h - 1.6 - .8 * h11(a), e); c = mix(c, mix(uCd, uCl, top), .72); } }
  if (e < 16.) { c = layer(c, az, max(e, -.5), uFar.x) * (1. - uFar.z) + (uFar.z > .001 ? layer(c, az, max(e, -.5), uFar.y) * uFar.z : vec3(0.)); }
  if (e < 1.2) c = mix(c, fogCol(d * 100.), smoothstep(1.2, -.4, e) * .85);
  gl_FragColor = vec4(c, 1.); }`;
export function skyDome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...AIR, ...SKY }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }', fragmentShader: FRAG }));
  m.frustumCulled = false; m.renderOrder = 900; return m;
}

// 네모 구름: 모양 넷, 카메라 둘레 넓은 네모 안에서 바람에 흘러가며 되풀이
const CV = /* glsl */ `${AIR_GLSL} attribute vec4 iP; attribute float iS; attribute vec4 aE; uniform vec3 uCl, uCd, uC; uniform float uSpan; varying vec3 vL, vFg; varying float vK;
void main() { vec3 o = iP.xyz; o.xz += uTime * vec2(2.4, .8); o.xz = mod(o.xz - uC.xz + uSpan * .5, uSpan) - uSpan * .5 + uC.xz; vec3 p = position * iP.w + o; float up = aE.z, sd = max(0., dot(normal, uSunD)); vL = mix(uCd, uCl, clamp(up * .75 + sd * .45 - .05, 0., 1.)) * mix(.8, 1., aE.x); vec3 v = p - cameraPosition; float d = length(v.xz); vK = max(1. - exp(-d * d * uFog.w * uFog.w * .5), smoothstep(uSpan * .36, uSpan * .5, d)); vFg = fogCol(v); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export function clouds(n = 44, span = 1700) {
  const W = col('cloud', 0xffffff), G = new THREE.Group(); G.name = 'block-clouds'; const uC = { value: new THREE.Vector3() }, mat = new THREE.ShaderMaterial({ uniforms: { ...AIR, uCl: SKY.uCl, uCd: SKY.uCd, uC, uSpan: { value: span } }, vertexShader: CV, fragmentShader: 'varying vec3 vL, vFg; varying float vK; void main() { gl_FragColor = vec4(mix(vL, vFg, vK), 1.); }' });
  for (let k = 0; k < 4; k++) {
    const v = new Vox(16, 6, 9), bl = [[[5, 1, 4, 4, 2, 3], [9, 2, 4, 4, 3.4, 3.4], [12.5, 1, 4.5, 3, 1.8, 2.6]], [[4, 1, 4, 3.4, 2.2, 3], [8, 1.4, 4, 3.6, 2.4, 3.2], [12, 1, 4, 3, 1.6, 2.4]], [[7, 1.5, 4, 6.4, 3, 3.6], [10, 2.4, 4, 3, 3, 3]], [[3.6, 1, 3.4, 3, 1.6, 2.4], [7.6, 1.8, 4.4, 3.6, 3, 3.4], [12, 1, 5, 3.4, 2, 2.6]]][k];
    for (const [x, y, z, a, b, c] of bl) v.ball(x, y, z, a, b, c, W, 0.25, k + 3);
    const g = new THREE.InstancedBufferGeometry(), s = voxGeometry(meshVox(v, { u: 1, floor: false })); for (const a of ['position', 'normal', 'aE']) g.setAttribute(a, s.attributes[a]); g.setIndex(s.index);
    const m = Math.floor(n / 4), P = new Float32Array(m * 4); for (let i = 0; i < m; i++) { const r = (q) => h3(i, k, q, 5); P.set([r(1) * span, 92 + r(2) * 88 + (r(3) > 0.75 ? 60 : 0), r(4) * span, 3.2 + r(5) * 3.4], i * 4); } g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.instanceCount = m;
    const me = new THREE.Mesh(g, mat); me.frustumCulled = false; me.renderOrder = 890; G.add(me);
  }
  G.userData.at = (c) => uC.value.copy(c); return G;
}
