// 도시 맵 화면: 휘고 비틀린 유리 빌딩 숲 + 젖은 길 + 휘어진 전광판 + 밤하늘 (2026-12-22, 사용자가 준 사진 분위기 → "너무 네모네모야" · "디테일 살려")
import * as THREE from 'three';
import { CITY } from '../city.js';
import { AIR, CITY_GLSL, CityTowers, instanced } from './cityglass.js';
import { dropShapes, shapeGeo } from './cityshape.js';
import { HITS } from './citycrack.js';
import { LOOK, citySteps, unpackCity } from './cityplan.js';
import { sampler } from './citygeo.js';
import { CityLife } from './citylife.js';
import { CityVis } from './cityvis.js';
import { groundMesh, tunnelMesh, bakeGlow, GLOW } from './cityground.js';
import { buildTerrain } from '../terrain.js';
import { roadMesh, noiseTex, ribbon, wallMaterial, deckProf, CityRail, Mirror, noLamps } from './cityroad.js';
import { run } from '../steps.js';
import { asset, BASE } from '../assets.js';

// ---------- 전광판: 휘어지고 모서리가 둥근 화면. 깨진 수정 조각이 터지는 그림 + 이 게임 탈것 (uAd) ----------
const AD_VERT = 'attribute vec3 iPos; attribute vec4 iSize; attribute vec3 iK; varying vec3 vW; varying vec2 vUv, vS; flat varying vec2 vK; void main() { float c = cos(iSize.z), s = sin(iSize.z), b = iSize.w, w = iSize.x * (1. + iK.z * .05), h = iSize.y + iK.z * iSize.x * .05, x = position.x, side = abs(b) > .01 ? sin(x * b) / b : x, back = abs(b) > .01 ? (cos(x * b) - 1.) / b : 0.; vUv = uv; vS = vec2(w, h); vK = iK.xy; vW = iPos + vec3(-s, 0., -c) * side * w + vec3(c, 0., -s) * (back * w - iK.z * .35) + vec3(0., position.y * h, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }';
const AD_FRAG = `${CITY_GLSL} uniform sampler2D uAd, uSign; uniform float uTime; varying vec3 vW; varying vec2 vUv, vS; flat varying vec2 vK;
// 그림 번호: 0~3 수정 조각 · 4 행성 · 5 소리 막대 · 6 노을 · 7 로봇 얼굴 · 8 잉어 둘 · 9 흐르는 글자
const vec3 TA[10] = vec3[10](vec3(1., .05, .74), vec3(1., .05, .74), vec3(.05, .34, 1.), vec3(.05, .34, 1.), vec3(1., .05, .74), vec3(.02, .8, .9), vec3(1., .34, .06), vec3(.04, .62, 1.), vec3(1., .10, .07), vec3(1., .62, .10));
const vec3 TB[10] = vec3[10](vec3(.30, .04, 1.), vec3(.30, .04, 1.), vec3(.36, .08, 1.), vec3(.36, .08, 1.), vec3(.36, .08, 1.), vec3(.36, .08, 1.), vec3(1., .06, .45), vec3(.10, .20, 1.), vec3(1., .62, .14), vec3(.04, .75, 1.));
float rb(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 sunset(vec2 p, float t, float fp) {
  float hz = -.16; vec3 c = mix(mix(vec3(1., .26, .07), vec3(.42, .04, .40), smoothstep(hz, .62, p.y)), vec3(.03, .01, .14), smoothstep(.45, 1.1, p.y)) * .75; vec2 s = p - vec2(0., .14); float d = length(s), w = mix(-.05, .38, clamp((.16 - s.y) * 1.7, 0., 1.)), cut = smoothstep(.0, .05, abs(fract(s.y * 11. - t * .12) - .5) - w * .5 - .02);
  c = mix(c, mix(vec3(1., .10, .42), vec3(1., .80, .22), smoothstep(-.28, .34, s.y)) * 1.5, smoothstep(.366, .358, d) * (s.y > .15 ? 1. : cut)) + vec3(1., .30, .12) * .45 * exp(-max(d - .36, 0.) * 5.);
  for (int i = 0; i < 2; i++) { vec2 q = p - vec2(i == 0 ? -.40 : .43, hz - .02); q.x -= .10 * q.y * (i == 0 ? 1. : -1.); float tr = max(abs(q.x) - .012, max(-q.y, q.y - .52)), lv = 9.; vec2 l = q - vec2(0., .52); for (int j = 0; j < 7; j++) { float a = float(j) / 7. * 6.2832 + .2, u = dot(l, vec2(cos(a), sin(a) * .5 + .35)), v = dot(l, vec2(-sin(a), cos(a))) + 1.5 * u * u * sign(cos(a)); lv = min(lv, max(abs(v) - .022 * (1. - u / .24), max(-u, u - .24))); } c = mix(c, vec3(.03, .006, .05), smoothstep(.004, -.004, min(tr, lv))); }
  if (p.y < hz) { float z = .14 / (hz - p.y + .012), gx = abs(fract(p.x * z * 2. + .5) - .5), gy = abs(fract(z * .9 + t * .8) - .5), fx = fp * z * 2. + .03, fy = fp * z * z * 6.4 + .03; c = vec3(.035, .008, .09) + vec3(1., .10, .62) * (smoothstep(fx * 1.3, 0., gx) + smoothstep(fy * 1.3, 0., gy)) * exp(-z * .16) * 1.1; }
  return c; }
vec3 robot(vec2 p, float t, float k) {
  vec3 c = mix(vec3(.008, .020, .07), vec3(.015, .09, .20), p.y + .5) + vec3(.03, .30, .6) * step(.965, h12(floor(p * 24. + vec2(0., floor(t * 6.))))) * .6; float n = floor(t * .55 + k * 9.), bl = smoothstep(.0, .05, abs(fract(t * .21 + k) - .5) - .02); vec2 lk = vec2(sin(n * 2.4), cos(n * 1.7)) * vec2(.055, .03), h = p - vec2(0., .02 + .012 * sin(t * 1.6)); vec3 A = vec3(.04, .72, 1.);
  float hd = rb(h, vec2(.40, .32), .15), ear = min(rb(h - vec2(.455, 0.), vec2(.035, .10), .03), rb(h + vec2(.455, 0.), vec2(.035, .10), .03)), an = max(abs(h.x) - .010, max(.32 - h.y, h.y - .44)); c = mix(c, vec3(.006, .012, .030), smoothstep(.004, -.004, hd)); c += A * 1.5 * (smoothstep(.016, .004, abs(hd)) + smoothstep(.012, .002, abs(ear)) + smoothstep(.006, -.002, an)) + A * .25 * exp(-abs(hd) * 14.); c += vec3(1., .08, .55) * 2. * smoothstep(.040, .028, length(h - vec2(0., .465))) * (.5 + .5 * sin(t * 4.));
  for (int i = 0; i < 2; i++) { vec2 q = h - vec2(i == 0 ? -.165 : .165, .055) - lk; float d = rb(q, vec2(.068, max(.095 * bl, .010)), min(.05, max(.095 * bl, .010))); c += mix(A, vec3(1.), .5) * 1.7 * smoothstep(.005, -.005, d) + A * .5 * exp(-max(d, 0.) * 22.); c = mix(c, vec3(1., .10, .55) * 1.1, smoothstep(.052, .02, length((h - vec2(i == 0 ? -.27 : .27, -.07)) * vec2(1., 1.7))) * .75); }
  float m = h.y + .155 - (.030 * sin(h.x * 46. + t * 11.) * (.5 + .5 * sin(t * 2.3)) + .9 * h.x * h.x) * step(abs(h.x), .13); c += A * 1.6 * smoothstep(.013, .004, abs(m)) * step(abs(h.x), .13); return c; }
vec3 kois(vec2 p, float t, float fp) {
  float r = length(p), a0 = atan(p.y, p.x); vec3 c = mix(vec3(.13, .006, .016), vec3(.035, .003, .012), smoothstep(.1, .8, r)); c += vec3(1., .45, .10) * .22 * smoothstep(.05, .0, abs(fract(r * 5.5 - t * .35) - .5)) * smoothstep(.9, .3, r);
  for (int i = 0; i < 2; i++) { float a = a0 - t * .55 - float(i) * 3.14159; a = mod(a + 3.14159, 6.28318) - 3.14159; vec2 q = vec2(a * .30, r - .30 + .020 * sin(a * 6. - t * 5.)) / .30; float bd = length(vec2(q.x - .1, q.y * (2.1 + .9 * smoothstep(.1, -.9, q.x)))) - .62, tl = max(abs(abs(q.y) - .06 + (q.x + .75) * .55) - .13, max(-q.x - 1.35, q.x + .50)), fn = max(abs(q.x - .22 + abs(q.y) * .7) - .11, abs(q.y) - .52), d = min(min(bd, tl), fn), w = fp * 4.5 + .02, sp = step(.15, sin(q.x * 6. + float(i) * 2. + 1.) + .6 * sin(q.y * 9. + q.x * 4.)); vec3 K = i == 0 ? mix(vec3(1., .30, .04), vec3(1., .78, .45), sp) : mix(vec3(1., .92, .85), vec3(1., .06, .05), sp); c = mix(c, K * (1.25 - .5 * abs(q.y) * 1.6), smoothstep(w, -w, d)); c += vec3(1., .5, .15) * .20 * exp(-max(d, 0.) * 5.); c = mix(c, vec3(.01), smoothstep(.07, .04, length(vec2(q.x - .52, abs(q.y) - .15)))); }
  for (int i = 0; i < 9; i++) { float f = float(i), h = h11(f * 3.1 + 1.); vec2 u = vec2(fract(h * 7. + .05 * sin(t + f)) - .5, .8 - fract(h * 3. + t * (.05 + .04 * h)) * 1.6) - p, v = mat2(cos(t + f), sin(t + f), -sin(t + f), cos(t + f)) * u; c = mix(c, vec3(1., .45, .60) * 1.2, smoothstep(.034, .026, length(v * vec2(1., 1.9)))); }
  return c; }
vec3 words(vec2 uv, vec2 s, float t, float k, vec3 A, vec3 B, vec2 ux, vec2 uy) { float rows = max(2., floor(s.y / s.x * 2. + .5)); vec2 gs = vec2(rows * s.x / s.y * .5, rows); float y = uv.y * rows, r = floor(y), d = mod(r, 2.) * 2. - 1., x = uv.x * rows * s.x / s.y * .5 + t * .07 * d * (1. + h11(r + k * 9.)), c = floor(x), i = 16. + floor(h12(vec2(c, r) + k * 31.) * 15.99); vec4 q = vec4(mod(i, 4.) / 4., 1. - (512. + 256. * (floor((i - 16.) / 4.) + 1.)) / 2048., .25, .125); vec3 g = textureGrad(uSign, q.xy + clamp(vec2(fract(x), fract(y)), .02, .98) * q.zw, ux * gs * q.zw, uy * gs * q.zw).rgb; vec3 K = mod(r + c, 3.) < 1. ? A : mod(r + c, 3.) < 2. ? B : vec3(1., .9, .9); return K * .05 + K * g.g * .55 + mix(K, vec3(1.), .3) * g.r * 1.8; }
void main() {
  vec2 e = abs(vUv - .5) * vS - vS * .5 + .9; float sd = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - .9, aw = fwidth(sd), fp = length(fwidth(vUv) * vS) / min(vS.x, vS.y); vec2 ux = dFdx(vUv), uy = dFdy(vUv); if (sd > 0.) discard;
#ifdef CASE
  gl_FragColor = vec4(cityFog(vec3(.010, .011, .020) + vec3(.02, .03, .09) * smoothstep(-.5, 0., sd), vW), 1.); return;
#endif
  if (!gl_FrontFacing) { gl_FragColor = vec4(cityFog(vec3(.008, .009, .016) * (1. + bar(vUv.x * vS.x, 1.2, .1, .05)), vW), 1.); return; }
  vec2 p = (vUv - .5) * vS / min(vS.x, vS.y), q = p; float t = uTime * .25 + vK.x * 40., k = vK.x; vec2 ce = vec2(.12 * sin(t), .10 * cos(t * .7)); vec3 c;
  // 가운데에서 터져 나오는 수정 조각: 길쭉한 마름모, 한쪽 면은 밝고 한쪽은 어두움
  int ty = int(vK.y + .5); vec3 A = TA[ty], B = TB[ty]; vec2 w = p - ce; float r = length(w), ad = step(vK.y, .5) + step(2.5, vK.y) * step(vK.y, 3.5);
  if (vK.y < 3.5) {
    float gr = smoothstep(1.1, .0, r); c = mix(B * .05, A * .20, smoothstep(-.9, .8, p.y + .5 * p.x + .2 * sin(t))) + mix(A, vec3(1., .7, 1.), .25) * .75 * gr * gr * gr; vec2 dd = w * mat2(.8, .6, -.6, .8) * 7.; c += A * .10 * step(.93, h12(floor(dd))) ;
    for (int i = 0; i < 34; i++) { // 뒤의 큰 조각부터 앞의 작은 조각까지
      float h = float(i) + floor(k * 97.) * 34., z = float(i) / 34., a = 2.39996 * float(i) + 6.2832 * k + .10 * sin(uTime * .3 + z * 9.), h1 = h11(h * 3.7 + 2.), h2 = h11(h * 5.1 + 9.), len = mix(.62, .10, z) * mix(.6, 1.2, h1), rad = len * .42 + mix(.10, .52, h2 * z) + .02 * sin(uTime * .8 + h * 2.), wd = len * mix(.09, .24, h2); vec2 u = vec2(cos(a), sin(a)); float x = dot(w, u) - rad, y = dot(w, vec2(-u.y, u.x)) + x * (h1 - .5) * .22, m = abs(y) / wd + (x > 0. ? x / len : -x / (len * .5));
      if (m < 1.) { float h3 = h11(h * 9.7); vec3 K = h3 < .30 ? B * .10 : h3 < .62 ? mix(A, B, h1) * .8 : h3 < .86 ? mix(A, vec3(1., .85, 1.), .55) : vec3(1., .95, 1.); c = K * (y > 0. ? 1.15 : .34) * (1.25 - .95 * clamp(x / len + .3, 0., 1.)) + mix(A, vec3(1.), .6) * smoothstep(.88, 1., m) * .55; }
    }
  } else if (vK.y < 4.5) { // 고리 두른 행성과 별
    c = mix(vec3(.02, .015, .10), vec3(.10, .02, .16), vUv.y); vec2 g = floor(p * 22.); c += vec3(.8, .9, 1.) * step(.965, h12(g)) * smoothstep(.35, .1, length(fract(p * 22.) - .5)) * (.5 + .5 * sin(uTime * 2. + h12(g + 3.) * 30.)); float R = .30, z = sqrt(max(0., R * R - dot(p, p))), l = clamp(dot(vec3(p, z) / R, normalize(vec3(-.6, .5, .5))), 0., 1.); float bnd = .5 + .5 * sin((p.y + .06 * sin(p.x * 9. + t)) * 46.);
    vec2 o = mat2(.94, -.34, .34, .94) * p; o.y *= 3.6; float rr = length(o), ring = smoothstep(.40, .42, rr) * smoothstep(.62, .60, rr) * (.55 + .45 * sin(rr * 150.)); if (dot(p, p) < R * R) c = mix(vec3(1., .16, .55), vec3(.35, .12, 1.), bnd) * (l * 1.3 + .05); c = mix(c, vec3(.35, .75, 1.) * 1.3, ring * (o.y < 0. || dot(p, p) > R * R ? .9 : 0.));
  } else if (ty == 6) c = sunset(p, uTime, fp); else if (ty == 7) c = robot(p, uTime, k); else if (ty == 8) c = kois(p, uTime, fp); else if (ty == 9) c = words(vUv, vS, uTime, k, A, B, ux, uy);
  else { // 소리 막대와 물결
    c = mix(vec3(.01, .02, .07), vec3(.02, .10, .16), vUv.y); float n = 18., i = floor(vUv.x * n), hh = .12 + .62 * abs(sin(i * 1.7 + uTime * 1.3) * sin(i * .6 - uTime * .9)), fx = abs(fract(vUv.x * n) - .5); float on = step(vUv.y, hh) * step(fx, .36) * step(.22, fract(vUv.y * 34.)); c += mix(vec3(.05, .7, 1.), vec3(1., .08, .7), vUv.y / .75) * on * 1.4; for (int j = 0; j < 3; j++) { float y = .84 + .05 * sin(vUv.x * 9. + uTime * (1. + float(j) * .3) + float(j) * 2.); c += vec3(.5, .3, 1.) * smoothstep(.012, .0, abs(vUv.y - y)); }
  }
  if (ad > .5) { vec2 u = vec2(q.x * .98 + .5, q.y * .98 + .5); vec4 a = textureLod(uAd, u, 0.); if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) c = mix(c, a.rgb * a.rgb * 3.7, a.a); }
  // 가로로 지나가는 빛 · 점 격자 · 테두리
  float sw = (vUv.y - fract(uTime * .13 + k)) * 14.; c *= 1. + .5 * exp(-sw * sw); vec2 dt = vUv * vS / .11, fw = (abs(ux) + abs(uy)) * vS / .11; c *= mix(1., .55 + .9 * smoothstep(.55, .25, length(fract(dt) - .5)), 1. - smoothstep(.25, .8, max(fw.x, fw.y)));
  c = mix(c * 1.7, A * 4.2, smoothstep(-.12 - aw, -.12 + aw, sd));
  gl_FragColor = vec4(cityFog(c, vW), 1.); }`;
function boards(list, U) {
  const G = new THREE.Group(), base = new THREE.PlaneGeometry(1, 1, 24, 1);
  for (const k of [1, 0]) { const g = instanced(base, list, [['iPos', 3, (b) => [b.x, b.z, -b.y]], ['iSize', 4, (b) => [b.w, b.h, b.a, b.bend || 0]], ['iK', 3, (b) => [b.k, b.t, k]]]), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: k ? { CASE: 1 } : {}, uniforms: { uAir: AIR, uAd: U.uAd, uSign: U.uSign, uTime: U.uTime }, vertexShader: AD_VERT, fragmentShader: AD_FRAG, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 2.5; G.add(m); } return G; // (2.5: 건물에 가려진 전광판을 안 칠하게 — v0.211, 유리 건물 옆에서 2ms)
}

// ---------- 밤하늘 ----------
export function citySky(U) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uAir: AIR, uNoise: U.uNoise, uTime: U.uTime },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `${CITY_GLSL} uniform sampler2D uNoise; uniform float uTime; varying vec3 vD;
float cloud(vec2 p) { return texture2D(uNoise, p).r * .55 + texture2D(uNoise, p * 2.3 + .4).g * .28 + texture2D(uNoise, p * 5.1 + .7).b * .17; }
void main() { vec3 d = normalize(vD); vec3 c = nightAir(d); float y = max(d.y, .02); vec2 p = d.xz / (y + .20) * .10 + vec2(uTime * .0009, uTime * .0004); float a = cloud(p), b = cloud(p + vec2(.012, .02)), cl = smoothstep(.40, .74, a) * smoothstep(.0, .14, d.y), rim = clamp((a - b) * 5., 0., 1.);
  c = mix(c, mix(uAir[1] * .42, uAir[0] * .36, smoothstep(.08, .75, d.y)) * (.55 + 1.5 * smoothstep(.5, .9, a)), cl * .85) + cl * rim * mix(uAir[1] * 1.3, uAir[0] * 1.15, smoothstep(.1, .7, d.y)) * .8; gl_FragColor = vec4(c, 1.); }` }));
  m.frustumCulled = false; m.renderOrder = 900; return m;
}
export { LOOK };
// 같은 재질의 그물들을 하나로 이어 붙임
function joined(L) {
  const g = new THREE.BufferGeometry(), I = []; let b = 0; for (const x of L) { for (const i of x.index.array) I.push(i + b); b += x.attributes.position.count; } g.setIndex(I);
  for (const k of Object.keys(L[0].attributes)) { const all = L.map((x) => x.attributes[k].array), a = new Float32Array(all.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of all) { a.set(x, o); o += x.length; } g.setAttribute(k, new THREE.BufferAttribute(a, L[0].attributes[k].itemSize)); }
  return g;
}
// 미리 셈해 둔 도시 (js/env/cityplan.js packCity). 맵을 만들기 시작할 때 먼저 받아 두고(js/env/cityworld.js early), 받은 것은 한 번만 씀. 못 받으면 null
const FILE = new Map();
export function cityFile(top, take = true) { const p = FILE.get(top) || fetch(asset(`${BASE}dist/city${top}.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (take) FILE.delete(top); else FILE.set(top, p); return p; }
// ---------- 전부 모으기 ----------
// opt: { scene 게임 장면 (없으면 혼자 쓰는 새 장면), mirror 젖은 길 거울 (약한 기기는 끔), top 자세함 2·1, low 가벼운 길·땅, flat 창과 가게를 방 계산 없이 그림으로, plain 거울에 비·드론·불꽃은 안 비춤, half 길 바탕은 반 크기로 }
export class CityView {
  // later: true면 _build()를 부르는 쪽이 한 단계씩 돌림 (화면이 안 멈추게 나눠 만들기)
  constructor(track, renderer, o = {}) { if (!o.later) run(this._build(track, renderer, o)); }
  *_build(track, renderer, { scene = null, terrain = null, lamps = null, mirror = true, top = 2, low = false, flat = low, lod, bytes = false, plain = low, half = false, life = {}, later = false } = {}) {
    const U = (this.U = { uEnv: { value: null }, uEnvK: { value: 0 }, uMir: { value: null }, uMirK: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uPxH: { value: 720 }, uRefl: { value: null }, uSm1: { value: null }, uSm2: { value: null }, uCap: { value: new THREE.Vector4(1, 0, 0, 4) }, uReflP: { value: new THREE.Vector4(0, 1, 0, -1e6) }, uGlow: { value: null }, uGlowC: { value: null }, uTun: { value: new THREE.Vector2(...(track.tunnel || [1e9, 2e9])) }, uGlowR: { value: new THREE.Vector4(GLOW.x0, GLOW.y0, 1 / GLOW.w, 1 / GLOW.h) }, uReflM: { value: new THREE.Matrix4() }, uNoise: { value: noiseTex() }, uTime: { value: 0 }, uAd: { value: null }, uSign: { value: (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; })() }, uRain: { value: 0 }, uMirF: { value: 0 }, uRoad: { value: null }, uHitA: { value: Array.from({ length: HITS }, () => new THREE.Vector4()) }, uHitB: { value: Array.from({ length: HITS }, () => new THREE.Vector4()) }, uHitM: { value: new Uint32Array(HITS * 2) }, uHitN: { value: 0 }, lamps: lamps || noLamps() });
    this.plain = plain; this.track = track; this.renderer = renderer; this.scene = scene || new THREE.Scene(); const S = (this.group = new THREE.Group()), plan = later ? cityFile(top) : null, O = LOOK.over, [d0, d1] = track.decks[0]; this.scene.add(S); yield;
    // 무엇을 어디에 둘지 미리 셈해 둔 것을 받는 동안, 자리와 상관없는 땅·길·난간·고가부터
    this.ground = groundMesh(track, terrain || buildTerrain(track, track.terrainOpts), U, mirror, low); this.sky = citySky(U); yield; this.road = roadMesh(track, 0, track.length, U, mirror, low, half); if (half) { this.baseS = new THREE.Scene(); this.baseS.add(this.road.userData.base); this.baseT = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }); U.uRoad.value = this.baseT.texture; } yield;
    // 상판은 130m쯤씩 나눔 (v0.212: 예전엔 한 덩이라, 안 보이는 데도 늘 다 그렸음)
    const decks = new Map(), W = track.wallHalf, add = (key, s0, s1, prof, o) => { const n = Math.max(2, Math.round((s1 - s0) / o.step)), m = Math.max(1, Math.round((s1 - s0) / 130)), S = (k) => s0 + ((s1 - s0) * Math.round((n * k) / m)) / n; for (let k = 0; k < m; k++) { const q = key + k; if (!decks.has(q)) decks.set(q, []); decks.get(q).push(ribbon(track, S(k), S(k + 1), prof, o)); } }; add('d', d0 - 8, d1 + 8, deckProf(W + 0.5), { step: 3 });
    this.rails = new CityRail(track, U, track.rails || null, { fine: !low }); yield;
    // 왼쪽 머리 위 고가: 처음과 끝은 옆으로 벌어져 나감
    const w = O.half, off = (s) => { const k = Math.min(1, Math.max(0, (s - O.s[1] + 90) / 90)), j = Math.min(1, Math.max(0, (O.s[0] + 70 - s) / 70)); return [O.d + 26 * k * k + 18 * j * j, O.up + 7 * k * k]; }, wall = (e) => [[w - 0.1, 0.02], [w - 0.05, 0.5], [w + 0.02, 0.86], [w + 0.12, 0.95], [w + 0.22, 0.86], [w + 0.27, 0.5], [w + 0.24, 0]].map(([x, z]) => [x * e, z, 1]), tube = (d, z, r, p) => Array.from({ length: 6 }, (_, i) => [d + r * Math.cos((i / 5) * Math.PI * 2), z + r * Math.sin((i / 5) * Math.PI * 2), p]);
    add('o', O.s[0], O.s[1], deckProf(w + 0.2, 1.5), { step: 3, off }); for (const [d, z, r, p] of [[-2.5, -1.35, 0.16, 3], [-2.95, -1.25, 0.09, 3], [2.4, -1.4, 0.12, 3], [-1.3, -1.62, 0.05, 4], [1.3, -1.62, 0.05, 5]]) add('o', O.s[0], O.s[1], tube(d, z, r, p), { step: 4, off }); for (const e of [1, -1]) { add('o', O.s[0], O.s[1], wall(e), { step: 3, off }); add('o', O.s[0], O.s[1], tube(e * (w + 0.34), 0.42, 0.07, 4), { step: 3, off }); add('o', O.s[0], O.s[1], tube(e * (w + 0.1), 1.3, 0.04, 3), { step: 3, off }); add('o', O.s[0], O.s[1], tube(e * (w + 0.12), 1.0, 0.035, 5), { step: 3, off }); }
    const over = (this.over = new THREE.Group()), om = wallMaterial(U); for (const L of decks.values()) { const m = new THREE.Mesh(joined(L), om); m.renderOrder = 1.5; over.add(m); } // (1.5 = 길 다음에: 길에 가려질 상판을 안 칠함)
    this.mirror = mirror ? new Mirror(U, plain ? 0.07 : 0.2) : null; this.bytes = bytes; this.low = low; this.near = low ? 240 : 1e9; this.heroX = LOOK.hero.x;
    const J = plan && (yield plan), D = (this.data = J ? yield* unpackCity(J, track, top) : yield* citySteps(track, top)); if (J && J.vis) this.vis = new CityVis(J.vis, track); yield; // (못 받았으면 여기서 셈. 그땐 보이는 것 표도 없어서 다 그림)
    for (const k of new Set(D.list.map((b) => !b.geo && b.k))) if (k) for (let q = top; q >= 0; q--) { shapeGeo(k, q); yield; } // (건물 모양을 하나씩 만들어 두고)
    this.towers = new CityTowers(D.list, U, { top, low: flat, lod }); dropShapes(); yield; [U.uGlow.value, U.uGlowC.value] = yield* bakeGlow(track, D.lights); S.add(this.sky, this.ground, (this.tunnel = tunnelMesh(track, U, this.ground.userData.low)), this.towers.mesh, boards(D.ads, U), this.road, this.rails.group, over);
    yield; this.life = new CityLife(this, life); S.add(this.life.group); this.ready = this.life.ready;
  }
  update(dt, cam) {
    this.U.uTime.value += dt; { const b = this.vis ? this.vis.at(cam.x, -cam.z, cam.y) : null; this.towers.see(b); this.life.pick(b); } this.towers.update(cam, Math.min(1, Math.max(0.4, this.U.uPxH.value / 900))); this.rails.lod(cam); { const m = this.tunnel.children[0], q = m.geometry.boundingSphere; m.visible = q.center.distanceTo(cam) < q.radius + 260; }
    this.life.update(dt, cam); this.towers.spin(this.U.uTime.value);
  }
  // 길 바탕을 반 크기 판에 (길 거울을 그린 뒤, 화면을 그리기 전에)
  base(camera) {
    if (!this.baseT) return; const r = this.renderer, was = r.getRenderTarget(), c = r.getClearColor(this._cc || (this._cc = new THREE.Color())), a = r.getClearAlpha(), A = AIR.value[0];
    r.setRenderTarget(this.baseT); r.setClearColor((this._ca || (this._ca = new THREE.Color())).setRGB(A.x, A.y, A.z), 0); r.clear(); r.render(this.baseS, camera); r.setRenderTarget(was); r.setClearColor(c, a);
  }
  setSize(x, y) { if (this.baseT) this.baseT.setSize(Math.max(4, Math.ceil(x / 2)), Math.max(4, Math.ceil(y / 2))); }
  // 둘레 비침: 코스 위치 s에서 찍은 상자 그림 (유리·쇠·탈것이 같이 씀). bounce 2면 한 번 더 찍어 유리 속 유리까지. bytes: 반정밀 밉맵을 못 만드는 폰
  capture(size = 256, s = 1490, bounce = 2, up = 5) {
    const i = Math.round(s / this.track.seg) % this.track.count, make = (n) => new THREE.WebGLCubeRenderTarget(n, { type: this.bytes ? THREE.UnsignedByteType : THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), p = new THREE.Vector3(this.track.x[i], this.track.z[i] + up, -this.track.y[i]), U = this.U, was = [U.uEnv.value, U.uEnvK.value], px = U.uPxH.value; let last = null; U.uPxH.value = size;
    const hid = this.scene.children.filter((o) => o !== this.group && o.visible && !o.isDirectionalLight); for (const o of hid) o.visible = false; // (도시만: 차·출발 문은 안 찍힘)
    this.road.visible = this.ground.visible = this.life.group.visible = false; this.towers.see(this.vis ? this.vis.at(p.x, -p.z, p.y) : null); this.towers.update(p); this.rails.lod(p); this.tunnel.children[0].visible = true; U.uEnvK.value = 0;
    for (let b = 0; b < bounce; b++) { const t = make(size), c = new THREE.CubeCamera(0.5, 3000, t); c.position.copy(p); c.update(this.renderer, this.scene); if (last) last.dispose(); last = t; U.uEnv.value = t.texture; U.uEnvK.value = 1; }
    for (const o of hid) o.visible = true; this.road.visible = this.ground.visible = this.life.group.visible = true; U.uPxH.value = px; if (was[0]) { U.uEnv.value = was[0]; U.uEnvK.value = was[1]; } this.capRT = last; return last.texture;
  }
  // 젖은 길에 비친 화면: 길 평면에 맞춰 (at: 탈것 { x, y, z } 게임 좌표 — 길 위면 앞 1~15m의 고른 기울기(1m마다 툭툭 바뀌면 비친 그림이 떨림), 길 밖이면 평평한 땅)
  reflect(camera, at) {
    if (!this.mirror) return; const t = this.track, q = t.closest(at.x, at.y, this._h ?? -1, at.z, this._q || (this._q = {})), n = this._n || (this._n = new THREE.Vector3()), p = this._p || (this._p = new THREE.Vector3()); this._h = q.i;
    if (Math.abs(q.d) < t.wallHalf + 2) { const at = this._smp || (this._smp = sampler(t)), a = at(q.s + 1), b = at(q.s + 15), c = at(q.s + 8), g = (b.z - a.z) / 14; n.set(-c.tx * g, 1, c.ty * g).normalize(); p.set(c.x, c.z, -c.y); } else { n.set(0, 1, 0); p.set(at.x, CITY.street - 0.3, -at.y); }
    const k = this.U.uMirK.value, R = this.near; this.road.visible = this.ground.visible = false; this.U.uMirK.value = 0;
    this.towers.mirrored(R, true); this.rails.lod(null); if (this.low) this.sky.visible = false; if (this.plain) this.life.minor(false); // (낮음: 거울엔 가까운 건물과 네온만. 사용자 PC에서 거울 한 장이 5ms → 3ms쯤)
    this.mirror.render(this.renderer, this.scene, camera, p, n);
    this.towers.mirrored(R, false); this.rails.lod(camera.getWorldPosition(this._cw || (this._cw = new THREE.Vector3()))); if (this.low) this.sky.visible = true; if (this.plain) this.life.minor(true); this.road.visible = this.ground.visible = true; this.U.uMirK.value = k;
  }
}
