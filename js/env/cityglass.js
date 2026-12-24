// 도시 맵의 건물 재질 (2026-12-22 사용자 사진: 깨끗한 유리 빌딩 · 파랑·보라 네온 · 거울처럼 젖은 길. "너무 낡은데 난 이런 분위기를 원해" → "너무 네모네모야" · "디테일 살려")
//   창문은 그림이 아니라 셰이더가 방 안을 계산해 그림 (천장등 줄·안쪽 벽·책상·사람 그림자가 보는 각도에 따라 움직임). 모양은 js/env/cityshape.js
//   유리에는 둘레 도시(uEnv)가 비치고, 길 바로 옆 건물(hero)에는 달리는 탈것(uMir)도 비침. 건물 전부를 한 번에 그림 (BatchedMesh: 안 보이는 건물은 빼고 가까운 것부터)
import * as THREE from 'three';
import { shapeGeo, SHAPES } from './cityshape.js';
import { CRACK_GLSL } from './citycrack.js';
import { LEDC } from './citygeo.js';

// 그물로: 이름·자세함 → BufferGeometry (한 번 만들면 기억)
const made = new Map();
export function toGeometry(G) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(G.A, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(G.I), 1)); return g; }
export function shapeGeometry(name, q) { const key = name + q; if (!made.has(key)) made.set(key, toGeometry(shapeGeo(name, q))); return made.get(key); }

// 밤공기 색 (모든 도시 재질이 같은 것을 가리킴 — js/env/cityworld.js가 구역 따라 천천히 바꿈): 지평선 색 둘, 하늘 꼭대기
// 더하는 빛: 색만 더하고 알파는 안 건드림 (알파가 1을 넘으면 마라토너 '잔상' 동안 색이 안 빠지는 자리로 읽혀서 — js/env/post.js uNeo)
export const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const AIR = { value: [new THREE.Vector3(0.03, 0.042, 0.21), new THREE.Vector3(0.13, 0.034, 0.215), new THREE.Vector3(0.005, 0.0065, 0.03)] };
// 화면이 같이 쓰는 셰이더 조각: 난수 · 가장자리 부드러운 줄 · 밤공기
export const CITY_GLSL = /* glsl */ `
float powp(float x, float e) { return pow(max(x, 1e-6), e); } // (밑이 0 아래면 기계마다 다른 값이 나옴)
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// per마다 있는 너비 w 줄이 폭 f 픽셀을 덮는 몫 (멀어져도 안 반짝거림)
float barN(float a, float k, float g) { // (a 자리 · k 너비 · g 픽셀 폭을 per로 나눈 값)
  g = max(g, 1e-4); k = min(k, 1.); float p0 = a + .5 * (k - g), p1 = p0 + g;
  return clamp(((floor(p1) - floor(p0)) * k + min(fract(p1), k) - min(fract(p0), k)) / g, 0., 1.);
}
float bar(float x, float per, float w, float f) { return barN(x / per, w / per, f / per); }
// 네온 색 열 가지 (js/env/citygeo.js HUE와 같은 차례) · 1이면 흰빛, 2면 따뜻한 빛
const vec3 LEDC[10] = vec3[10](vec3(.07, .30, 1.), vec3(.05, .62, 1.), vec3(.42, .10, 1.), vec3(1., .07, .62), vec3(1., .05, .09), vec3(1., .34, .05), vec3(1., .70, .12), vec3(.08, 1., .34), vec3(.04, .95, .70), vec3(1., .78, .92));
vec3 ledCol(float k) { return k > 1.5 ? vec3(1., .74, .42) : k > .999 ? vec3(1., .90, 1.) : LEDC[int(clamp(k, 0., .999) * 10.)]; }
// 밤공기: 지평선은 도시 불빛에 물든 색(구역마다 다름 — uAir 두 색), 위는 짙은 남색
uniform vec3 uAir[3];
vec3 nightAir(vec3 d) {
  float y = max(d.y, 0.), az = .5 + .5 * (1.3934134 * d.x * d.z + .7173561 * (d.x * d.x - d.z * d.z)) / max(d.x * d.x + d.z * d.z, 1e-6); // = .5 + .5 sin(2 · 방향각 + .8)
  return mix(mix(uAir[0], uAir[1], az), uAir[2], 1. - exp(-y * 3.4));
}
vec3 cityFog(vec3 c, vec3 w) {
  vec3 d = w - cameraPosition; float L = length(d);
  return mix(nightAir(d / L), clamp(c, 0., 40.), exp(-L * .0024 * exp(-max(w.y - 30., 0.) * .0045)));
}`;

const VERT = /* glsl */ `
#include <batching_pars_vertex>
attribute vec4 aP; uniform sampler2D uInst; uniform float uPxH; // uPxH 지금 그리는 그림의 세로 픽셀
varying vec3 vW, vN; varying vec4 vP; flat varying vec4 vA, vB, vC;
void main() {
  #include <batching_vertex>
  int id = int(getIndirectIndex(gl_DrawID)) * 3; vA = texelFetch(uInst, ivec2(id, 0), 0); vB = texelFetch(uInst, ivec2(id + 1, 0), 0); vC = texelFetch(uInst, ivec2(id + 2, 0), 0);
  mat3 M = mat3(batchingMatrix); vec4 w = batchingMatrix * vec4(position, 1.); vW = w.xyz;
  vN = normalize(M * (normal / vec3(dot(M[0], M[0]), dot(M[1], M[1]), dot(M[2], M[2]))));
  vec3 t = vec3(-normal.z, 0., normal.x); float l = length(t), ny = floor(vA.z / 256.) / 24., nx = floor(mod(vA.z, 256.) / 16.); vA.z = mod(vA.z, 16.); vP = aP; // (유리 칸 너비는 건물을 늘린 만큼 같이)
  if (aP.w < .5 || (aP.w > 7.5 && aP.w < 8.5)) { vP.z *= l > 1e-3 ? length(M * (t / l)) : 1.; vP.y *= ny; if (aP.w < .5) { vP.x *= nx; vP.z /= nx; } } // ny·nx: 줄이거나 늘린 건물도 층과 창이 진짜 크기가 되게 묶거나 나눔
  if (aP.w > 2.5 && abs(aP.y) > 9.5) { // 네온 띠: 카메라를 보게 폄. 너무 가늘면 한 픽셀 남짓으로 넓히고 그만큼 어둡게 (멀리서 안 깜빡이게)
    vec3 e = w.xyz - cameraPosition; float r = (abs(aP.y) - 10.) * .5 * (length(M[0]) + length(M[1])), k = max(1., .65 * max(length(e), .1) / (abs(projectionMatrix[1][1]) * uPxH * .5 * r)); w.xyz += normalize(cross(M * normal, e) + 1e-6) * sign(aP.y) * r * k; vP.y = 3. + sign(aP.y); vP.z /= k;
  }
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// vA: 난수 · 층 높이 m · 방 하나가 유리 몇 장 · 켜진 몫  /  vB: 네온 색 둘 · 벽 모습(0 통유리 1 가로 띠 2 둥근 창 3 집) · 네온 세기 0~1 (+2면 hero: 길 옆)
// vC: 그 네온 색들을 미리 셈해 숫자 하나에 담은 것 — 색 둘 · 방에 물드는 색 둘 (v0.202: 점마다 색 표를 뒤지면 인텔 내장 그래픽에서 한 장에 1ms쯤 더 걸림)
// vP: 유리 = 유리 칸 번호·층 번호·칸 너비 m / 나머지 = 길이 m·가로지른 몫·LED 번진 몫, w = 부분 번호 (js/env/citygeo.js PART)
// 갈래 (CityTowers SETS): GLASS 유리창 · SHOP 가게 · WALL 벽 전체가 화면인 것과 탈것이 비치는 것 · MISC 캡슐·등불·자판기 · HURT 깨진 자리 · LOW 약한 기기
const FRAG = /* glsl */ `
${CITY_GLSL}
#ifdef WALL
#define HERO step(1.5, vB.w)
#define MEDIA int(mod(vB.z + .5, 100.) / 10.)
#else
#define HERO 0.
#define MEDIA 0
#endif
uniform samplerCube uEnv; uniform sampler2D uMir; uniform vec2 uRes; uniform float uMirK, uMirF, uEnvK, uTime; uniform sampler2D uSign;
varying vec3 vW, vN; varying vec4 vP; flat varying vec4 vA, vB, vC;
vec3 unpk(float v) { return fract(v * vec3(3.90625e-3, 1.52587890625e-5, 5.9604644775390625e-8)) * 1.00392157; }
vec3 envAt(vec3 r, float l) { return min(textureLod(uEnv, r, l).rgb, 7.) * uEnvK; }
vec3 roomCol(float k) { return k < .40 ? vec3(1., .64, .82) : k < .64 ? vec3(.52, .70, 1.) : k < .78 ? vec3(.16, .48, 1.) : k < .90 ? vec3(.62, .20, 1.) : vec3(1., .66, .46); }
#if defined(GLASS) && !defined(LOW)
// 방 안: q = 유리 위 자리(방 왼쪽 아래에서 m), d = 보는 쪽(옆, 위, 안쪽), 크기 R = 너비·높이·깊이
vec3 room(vec2 q, vec3 d, vec3 R, vec2 id, vec3 C, float f) {
  if (abs(d.x) < 1e-3) d.x = 1e-3; if (abs(d.y) < 1e-3) d.y = 1e-3; vec3 iv = 1. / d;
  float ty = d.y > 0. ? (R.y - q.y) * iv.y : -q.y * iv.y, tx = d.x > 0. ? (R.x - q.x) * iv.x : -q.x * iv.x, tz = R.z * iv.z, t = min(min(tx, ty), tz);
  vec3 h = vec3(q, 0.) + d * t, col; float g = f * (1. + t * .12) / max(d.z, .25), fade = exp(-h.z * .075);
  float strip = bar(h.z - 1.5, 2.7, .17, g) * (1. - bar(h.x, 3.6, .5, g)); // 천장등: 앞면과 나란한 긴 줄
  if (t == ty && d.y > 0.) col = C * (.10 + .30 * exp(-abs(mod(h.z - .15, 2.7) - 1.35) * 1.9)) * (1. - .45 * bar(h.x, 1.2, .06, g)) + mix(C, vec3(1.), .35) * strip * 6.5;
  else if (t == ty) col = C * (.035 + .55 * strip);
  else if (t == tz) { // 안쪽 벽: 칸막이·화면·선반
    vec2 c = floor(vec2(h.x / 2.4, h.y / 1.25)), e = fract(vec2(h.x / 2.4, h.y / 1.25)); float k = h12(c + id * 3.7);
    col = C * mix(.05, .34, h.y * h.y / (R.y * R.y)) * (.55 + .7 * h11(c.x + id.x));
    float sc = step(.80, k) * step(.08, e.x) * step(e.x, .92) * step(.14, e.y) * step(e.y, .86);
    col = mix(col, mix(ledCol(fract(k * 57.)), vec3(1.), .25) * 1.3, sc);
    col *= 1. - .6 * bar(h.x, 2.4, .10, g);
  } else col = C * (.05 + .20 * h.y / R.y);
  col *= fade;
  if (f < .22) { // 가까이서: 책상·의자·화분 더미와 사람, 난간
    float k = 1. - smoothstep(.09, .22, f), t3 = 3.4 * iv.z, t1 = 1.3 * iv.z;
    if (t3 < t) { vec2 p = q + d.xy * t3; float c = floor(p.x / .85), a = h11(c * 1.37 + id.x * 9.1 + id.y * 4.3), y = a < .42 ? .74 : a < .62 ? 1.18 : a < .70 ? 1.95 : .0; col = mix(col, C * .035, k * step(p.y, y) * step(0., p.x) * step(p.x, R.x)); }
    if (t1 < t) {
      vec2 p = q + d.xy * t1; float c = floor(p.x / 1.05), a = h12(vec2(c, 5.) + id * 1.9), s = .92 + .14 * h11(c + 3.); vec2 e = vec2((fract(p.x / 1.05) - .5) * 1.05 + (a - .1) * .8, p.y) / s;
      float body = length(vec2(e.x, max(abs(e.y - 1.13) - .20, 0.))) - .20, legs = length(vec2(abs(e.x) - .085, max(abs(e.y - .45) - .40, 0.))) - .085, head = length(e - vec2(0., 1.63)) - .115;
      col = mix(col, C * .022, k * (1. - smoothstep(0., .02 + f, min(min(body, legs), head))) * step(a, .28));
      col = mix(col, C * .05, k * .8 * bar(p.y - 1.05, 50., .05, f));
    }
  }
  return col;
}
#endif
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
#if defined(SHOP) || defined(HURT)
// 가게: 0 편의점 · 1 옷가게 · 2 오락실 · 3 국숫집 · 4 꽃집 · 5 부품 가게
vec3 shopLight(int k, vec3 a) { return k == 0 ? vec3(.80, .92, 1.) : k == 1 ? vec3(1., .80, .66) : k == 2 ? mix(a, vec3(.35, .25, .6), .5) * .7 : k == 3 ? vec3(1., .56, .26) : k == 4 ? vec3(.92, .92, .74) : vec3(.55, .72, 1.); }
// 선반 위 물건들: 칸 너비 w · 높이 h m
vec3 goods(vec2 p, float w, float h, float sd, vec3 W, float f) {
  vec2 g = vec2(p.x / w, p.y / h), c = floor(g), e = fract(g); float n = h12(c + sd), m = h12(c.yx * 1.7 + sd + 9.), far = smoothstep(.12, .45, f / w); vec3 k = mix(ledCol(n * .999), vec3(.75), .35 + .4 * step(.7, m));
  float on = step(.08, e.x) * step(e.x, .92) * step(.13, e.y) * step(e.y, .42 + .48 * m); return W * mix(vec3(.05) + .22 * step(e.y, .11) + k * on * (.30 + .45 * e.y) * (.75 + .5 * step(.5, fract(e.y * 3. + m * 5.))), vec3(.05) + k * .20, far);
}
#endif
#ifdef HURT
${CRACK_GLSL}
#endif
// (안 쓰는 갈래에선 부르는 데도 컴파일러가 지움)
#ifndef SHOP
#ifndef HURT
vec3 shopLight(int k, vec3 a) { return vec3(0.); }
#endif
vec3 shopFlat(vec2 p, int kd, float sd, vec3 W, float f, vec3 a, vec3 b) { return vec3(0.); } vec3 shopIn(vec2 q, vec3 d, vec3 R, vec2 id, int kd, vec3 W, float f, vec3 a, vec3 b) { return vec3(0.); }
#endif
#ifndef WALL
vec3 media(int m, vec2 p, float sd, vec3 a, vec3 b) { return vec3(0.); }
#endif
#ifndef GLASS
vec3 room(vec2 q, vec3 d, vec3 R, vec2 id, vec3 C, float f) { return vec3(0.); }
#endif
#ifdef LOW
// 약한 기기의 방: 천장·바닥·안쪽 벽만 (천장등 줄은 보는 각도 따라 움직임)
vec3 roomLite(vec2 q, vec3 d, vec3 R, float id, vec3 C) {
  if (abs(d.y) < 1e-3) d.y = 1e-3; float ty = (d.y > 0. ? R.y - q.y : -q.y) / d.y, tz = R.z / d.z, t = min(ty, tz), z = d.z * t, y = clamp((q.y + d.y * t) / R.y, 0., 1.), li = smoothstep(.09, .02, abs(fract(z / 2.7 + .35) - .5));
  return C * (tz < ty ? mix(.05, .36, y * y) * (.5 + .8 * h11(floor((q.x + d.x * t) / 2.4) + id)) : d.y > 0. ? .17 + 4.2 * li : .05 + .4 * li) * exp(-z * .075);
}
#ifdef SHOP
// 약한 기기의 가게: 안쪽 깊이 없이 창에 붙인 그림으로 (가게마다 다르게)
vec3 shopFlat(vec2 p, int kd, float sd, vec3 W, float f, vec3 a, vec3 b) {
  vec3 col = W * (.05 + .10 * smoothstep(0., 3.6, p.y)); float n;
  if (kd == 1) { float c = floor(p.x / .24); n = h11(c + sd); col = W * .16 + mix(ledCol(n * .999), vec3(.8), .55) * W * .22 * step(.75 + .4 * h11(c * 1.7 + sd), p.y) * step(p.y, 1.9) * step(.15, fract(p.x / .24)); }
  else if (kd == 2) { float c = floor(p.x / .95), u = fract(p.x / .95); n = h11(c + sd); vec3 k = mix(a, b, step(.5, n)); col = k * (.05 + .06 * step(2.15, p.y)); // 늘어선 오락기: 위 간판·화면·조이스틱 줄
    if (p.y < 1.95 && u > .05 && u < .95) { col = vec3(.012, .012, .02); if (p.y > .95 && p.y < 1.50 && u > .15 && u < .85) col = mix(k * (.25 + .65 * step(.45, h12(floor(vec2(u * 9., p.y * 11. - floor(uTime * (2. + 3. * n)))) + n * 9.))), k * .55, smoothstep(.03, .09, f)); if (p.y > 1.64 && p.y < 1.88) col = k * 1.5; if (abs(p.y - .86) < .03) col = vec3(1., .85, .9) * .7; if (p.y < .7) col += k * .12 * step(abs(u - .5), .32) * step(.12, p.y); } }
  else if (kd == 3) { float c = floor(p.x / .82); col = W * (.20 + .16 * step(1.9, p.y)); col = mix(col, W * .03, step(length(vec2((fract(p.x / .82) - .5) * .82, max(abs(p.y - 1.05) - .28, 0.))), .20) * step(h11(c + sd), .6)); col = mix(col, W * vec3(.16, .08, .05), step(p.y, .9)); if (p.y > 2.3 && p.y < 3.) col = mix(a, vec3(.5, .04, .05), .4) * .36 * step(.05, fract(p.x / .9)); }
  else if (kd == 4) { n = h12(floor(p / .11) + sd); col = W * .14 + (n > .62 ? mix(ledCol(.35 + .3 * fract(n * 9.)), vec3(1.), .2) * .4 : vec3(.03, .17, .06)) * step(p.y, .9 + .5 * h11(floor(p.x / .6) + sd)); }
  else col = goods(p, .5, .5, sd, W * .5, f) * step(p.y, 2.5) + W * .10 * step(2.5, p.y);
  return col + W * .9 * bar(p.y - 3.05, 50., .09, f);
}
#endif
#elif defined(SHOP)
vec3 shopIn(vec2 q, vec3 d, vec3 R, vec2 id, int kd, vec3 W, float f, vec3 a, vec3 b) {
  if (abs(d.x) < 1e-3) d.x = 1e-3; if (abs(d.y) < 1e-3) d.y = 1e-3; vec3 iv = 1. / d; float sd = floor(h12(id + 5.) * 90.), Z = 4.6 + 2.6 * h12(id + 3.);
  float ty = d.y > 0. ? (R.y - q.y) * iv.y : -q.y * iv.y, tx = d.x > 0. ? (R.x - q.x) * iv.x : -q.x * iv.x, tz = Z * iv.z, t = min(min(tx, ty), tz); vec3 h = vec3(q, 0.) + d * t, col; float g = f * (1. + t * .12) / max(d.z, .25), dim = kd == 2 ? .5 : 1.;
  float li = bar(h.z - .7, 1.7, .13, g) * (1. - bar(h.x, 2.7, .4, g));
  if (t == ty && d.y > 0.) col = W * dim * (.13 + .20 * exp(-abs(mod(h.z + .1, 1.7) - .87) * 3.) + li * 5.) * (1. - .4 * bar(h.x, .9, .03, g));
  else if (t == ty) col = W * dim * (.10 + .05 * mod(floor(h.x / .6) + floor(h.z / .6), 2.) + .35 * li);
  else { vec2 p = t == tz ? h.xy : h.zy; float back = t == tz ? 1.25 : .8;
    if (kd == 1) { float c = floor(p.x / .19), n = h11(c + sd), len = .75 + .35 * h11(c * 1.7 + sd); vec3 k = mix(ledCol(n * .999), vec3(.8), .45 + .4 * step(.6, h11(c + 3.))); float on = step(1.85 - len, p.y) * step(p.y, 1.85) * step(.12, fract(p.x / .19)); col = W * back * (.16 + .10 * p.y / R.y + on * k * (.22 + .25 * fract(p.x / .19)) - .10 * (1. - on) * step(p.y, 1.9)) + W * 2.2 * bar(p.y - 2.35, 50., .05, g); } // 걸린 옷
    else if (kd == 2) { vec2 e = vec2(p.x / 1.5, (p.y - 1.) / 1.15), c = floor(e), u = fract(e); float n = h12(c + sd), sc = step(.07, u.x) * step(u.x, .93) * step(.08, u.y) * step(u.y, .9); vec3 k = mix(a, b, n); col = k * .05 + sc * (k * (.35 + .5 * step(.5, fract(u.y * 6. + u.x * 3. - uTime * (.8 + n)))) + vec3(1.) * .5 * smoothstep(.16, .1, length(u - .5 - .25 * vec2(sin(uTime * 1.7 + n * 30.), cos(uTime * 1.3 + n * 9.))))); } // 벽 화면들
    else if (kd == 3) { float c = floor(p.x / .42), on = step(1.75, p.y) * step(p.y, 2.75 - .25 * h11(c + sd)) * step(.12, fract(p.x / .42)) * step(fract(p.x / .42), .88); col = W * back * (vec3(.16, .13, .11) * (1. + .5 * step(.5, fract(p.x / 1.1))) + on * vec3(.75, .66, .50) * (.35 + .4 * step(.35, h12(floor(vec2(p.x / .07, p.y / .13)) + sd)))); if (p.y < 1.7) col = goods(p, .34, .42, sd, W * .8, g); } // 차림표와 그릇
    else col = goods(p, kd == 5 ? .30 : .44, kd == 5 ? .30 : .50, sd, W * back, g); if (kd == 5) col += mix(a, b, h12(floor(p / .30))) * step(.86, h12(floor(p / .30) + sd)) * (.4 + .6 * step(.4, fract(uTime * .9 + h12(floor(p / .30)) * 7.))) * 1.2; }
  col *= exp(-h.z * .05);
  float t2 = 2.5 * iv.z, t1 = 1.05 * iv.z;
  if (t2 < t && f < .25) { vec2 p = q + d.xy * t2; // 가운데 줄: 진열대·오락기, 서성이는 사람
    if (kd == 0 || kd == 5) { float s = step(p.y, 1.45) * step(.5, mod(p.x + sd * .13, 3.4)); if (s > .5) col = goods(p, .26, .36, sd + 7., W * 1.1, g); }
    if (kd == 2) { float c = floor(p.x / .95), u = fract(p.x / .95), n = h11(c + sd); if (p.y < 1.95 && u > .06 && u < .94) { vec3 k = mix(a, b, step(.5, n)); col = vec3(.012, .012, .02); if (p.y > .95 && p.y < 1.48 && u > .16 && u < .84) col = k * (.5 + .9 * step(.45, h12(floor(vec2(u * 9., p.y * 11. - floor(uTime * (2. + 3. * n)))) + n * 9.))); if (p.y > 1.62 && p.y < 1.88) col = k * 2.6; if (abs(p.y - .86) < .03) col = vec3(1., .85, .9) * 1.2; } }
    float c = floor(p.x / 1.3), n = h12(vec2(c, 7.) + id * 1.3); vec2 e = vec2((fract(p.x / 1.3) - .5) * 1.3 + (n - .15) * .9, p.y) / (.94 + .1 * n); float bd = length(vec2(e.x, max(abs(e.y - 1.13) - .20, 0.))) - .20, lg = length(vec2(abs(e.x) - .085, max(abs(e.y - .45) - .40, 0.))) - .085, hd = length(e - vec2(0., 1.63)) - .115; col = mix(col, W * .035 + ledCol(n * 3.) * W * .05 * step(bd, 0.), (1. - smoothstep(0., .02 + f, min(min(bd, lg), hd))) * step(n, .30)); }
  if (t1 < t && f < .25) { vec2 p = q + d.xy * t1; // 창 바로 안쪽
    if (kd == 1) { float c = floor(p.x / 1.35), n = h12(vec2(c, 3.) + sd); vec2 e = vec2((fract(p.x / 1.35) - .5) * 1.35, p.y - .28); float bd = length(vec2(e.x, max(abs(e.y - 1.16) - .20, 0.))) - .19, sk = max(abs(e.x) - .10 - .22 * clamp(1. - e.y, 0., 1.), max(.35 - e.y, e.y - 1.02)), lg = length(vec2(abs(e.x) - .08, max(abs(e.y - .4) - .38, 0.))) - .055, hd = length((e - vec2(0., 1.64)) * vec2(1.15, 1.)) - .105, s = min(min(bd, n > .5 ? sk : 9.), min(lg, hd)); vec3 k = mix(ledCol(n * .999), vec3(.9), .35); if (n < .72) { col = mix(col, W * (hd < min(bd, lg) || lg < min(bd, sk) ? vec3(.42, .38, .36) : k * .55) * (.55 + .6 * smoothstep(.3, -.2, e.x)), 1. - smoothstep(0., .015 + f, s)); col = mix(col, W * .20, step(p.y, .28) * step(abs(e.x), .42)); } } // 마네킹
    else if (kd == 3) { float c = floor(p.x / .82), n = h11(c + sd); vec2 e = vec2((fract(p.x / .82) - .5) * .82, p.y); float bd = length(vec2(e.x, max(abs(e.y - 1.05) - .16, 0.))) - .20, hd = length(e - vec2(0., 1.44)) - .115; col = mix(col, W * vec3(.05, .035, .03), (1. - smoothstep(0., .02 + f, min(bd, hd))) * step(n, .62)); col = mix(col, W * vec3(.30, .15, .08) * (.7 + .3 * step(.1, fract(p.x / .5))), step(p.y, .92)); } // 등 돌리고 앉은 손님과 긴 상
    else if (kd == 4) { float c = floor(p.x / .55), n = h11(c + sd), top = .55 + .85 * n; vec2 e = vec2((fract(p.x / .55) - .5) * .55, p.y); float lf = length(vec2(e.x * 1.1, e.y - top)) - .24 - .07 * sin(atan(e.y - top, e.x) * 7. + n * 9.); col = mix(col, W * vec3(.24, .14, .10), step(abs(e.x), .13 + .05 * e.y) * step(e.y, .34)); col = mix(col, vec3(.04, .20, .07) * W * 1.6, step(abs(e.x), .012) * step(e.y, top)); vec3 fl = h12(floor(p / .055) + sd) > .55 ? mix(ledCol(.35 + .3 * n), vec3(1.), .25) * .9 : vec3(.05, .26, .09); col = mix(col, fl * W, 1. - smoothstep(0., .02 + f, lf)); } }
  if (kd == 3) { float t0 = .14 * iv.z; vec2 p = q + d.xy * t0; if (t0 < t && p.y > 2.35 && p.y < 3.05 && fract(p.x / .9) > .04) { vec2 e = vec2((fract(p.x / .9) - .52) * .9, p.y - 2.70); col = mix(a, vec3(.5, .04, .05), .4) * .42 * (.75 + .25 * sin(p.x * 21. + uTime * .8)); col = mix(col, vec3(1., .9, .8) * .8, smoothstep(.035, .02, abs(length(e) - .19)) + step(abs(e.x), .025) * step(abs(e.y), .12)); } } // 문 앞 천
  return col;
}
#endif
// 껍질·쇠·지붕·풀: 둘레 불빛을 받음 + 이음새 + 옆 LED가 번진 빛
vec3 solid(vec3 V, vec3 N, int k, vec3 la, float seam) {
  vec3 alb = k == 1 ? vec3(.120, .124, .150) : k == 9 ? vec3(.03, .10, .05) : k == 5 ? vec3(.022, .024, .034) : vec3(.034, .037, .050); float c = max(-dot(V, N), 0.), f0 = k == 2 ? .30 : .06, F = f0 + (1. - f0) * powp(1. - c, 5.);
  vec3 E = envAt(N, 6.) * 1.2 + vec3(.010, .012, .030) + vec3(.020, .018, .050) * (.5 + .5 * N.y);
  return alb * (1. - .45 * seam) * (E + la * vP.z * 1.1) + envAt(reflect(V, N), k == 2 ? 2.2 : 3.2) * F * (k == 9 ? .15 : .75) * (1. - .5 * seam);
}
#ifdef WALL
// 건물 전체가 화면인 벽: m 종류, p 둘레(밖에서 볼 때 왼쪽으로 커짐)·높이 m → 색
vec3 media(int m, vec2 p, float sd, vec3 a, vec3 b) {
  float t = uTime + sd * 60.;
  if (m == 1) { float w = .5 + .5 * sin(p.y * .16 + 1.6 * sin(p.x * .13 + t * .7) - t * 1.6); return mix(a, b, .5 + .5 * sin(p.x * .10 + sin(p.y * .07 - t) * 2.)) * smoothstep(.25, .95, w); }
  if (m == 2) { float i = floor(p.x / 3.2), h = 8. + 80. * abs(sin(i * 1.7 + t * 1.1) * sin(i * .7 - t * .8)), y = mod(p.y, 100.); return mix(a, b, clamp(y / 80., 0., 1.)) * step(y, h) * step(.2, fract(p.y / 2.7)) * step(.18, fract(p.x / 3.2)) + vec3(1.) * smoothstep(1.6, .0, abs(y - h - 3.)) * .8; }
  if (m == 3) { float s = fract((p.x + p.y * .8) * .035 - t * .28); return mix(a, b, step(.5, fract((p.x + p.y * .8) * .0175 - t * .14))) * smoothstep(.0, .06, s) * smoothstep(.55, .48, s); }
  if (m == 4) { vec2 c = vec2(46., 58.), g = floor(p / c), e = (fract(p / c) - .5) * c; float r = length(e), q = fract(r * .055 - t * .42 + h12(g)); return mix(a, b, h12(g + 5.)) * smoothstep(.0, .25, q) * smoothstep(.62, .5, q) * smoothstep(30., 12., r) * 1.3; }
  if (m == 5) { float i = floor(p.x / 1.7), v = fract(p.y * .013 + t * (.12 + .25 * h11(i * 3.1)) + h11(i + 7.)); return mix(b, a, step(.5, h11(i * 5.3))) * powp(v, 7.) * 1.5 * step(.3, h11(i * 9.1 + 1.)); }
  float row = floor(p.y / 13.), x = fract(-p.x / 27. + t * .035 * (mod(row, 2.) * 2. - 1.) + h11(row) * .7), i = 16. + floor(h11(row * 3.7 + floor(t * .02)) * 15.99); vec4 r = vec4(mod(i, 4.) / 4., 1. - (512. + 256. * (floor((i - 16.) / 4.) + 1.)) / 2048., .25, .125); // 흐르는 큰 글자
  return mix(a, b, mod(row, 2.)) * textureLod(uSign, r.xy + vec2(clamp(x, .03, .97), clamp(fract(p.y / 13.), .05, .95)) * r.zw, 2.).r * 1.5;
}
#endif
#if defined(GLASS) || defined(SHOP)
vec3 glass(vec3 V, vec3 N, vec3 lc, vec3 l2, bool shop, vec2 dP) {
  float sd = vA.x, FH = shop ? 5.2 : vA.y, y = shop ? vP.y * vA.y / 5.2 : vP.y, pw = max(vP.z, .4), nr = shop ? 3. : vA.z, hero = HERO, RW = pw * nr; int st = shop ? 4 : int(mod(vB.z + .5, 10.)), md = shop ? 0 : MEDIA;
  float ipw = 1. / pw, iFH = 1. / FH; vec2 g = vec2(dP.x, dP.y * (shop ? vA.y / 5.2 : 1.)), f = g * vec2(pw, FH); vec3 Nh = normalize(vec3(N.x, 1e-5, N.z)), T = vec3(-Nh.z, 0., Nh.x), d = vec3(dot(V, T), V.y, max(-dot(V, Nh), .015));
  vec2 pn = floor(vec2(vP.x, y)); float rx = floor(vP.x / nr), fl = pn.y + floor(sd * 911.), SB = shop ? .95 : hero > .5 ? .55 : min(st == 1 ? 1.25 : .42 + .5 * fract(sd * 7.), FH * .4), cz = max(-dot(V, N), .015), SN = SB * iFH;
  vec2 id = vec2(rx + floor(sd * 317.), fl), q = vec2((vP.x - rx * nr) * pw, (y - pn.y) * FH);
  // 방의 불: 층 전체가 같은 불인 데도 있고 방마다 다른 데도 있음
  float same = step(h11(fl * 3.7 + 1.), st == 3 ? .1 : .5), on = step(mix(h12(id), h11(fl * 5.3), same), shop ? .93 : vA.w), k = mix(h12(id + 7.3), h11(fl * 3.1 + sd * 9.), .75 * same + .1); if (st == 3) k = fract(k * 1.7);
  vec3 C = mix(roomCol(k), unpk(h12(id + 4.) < .7 ? vC.z : vC.w) * 1.5 + .06, shop ? .15 : (1. - hero) * mix(.15, .62, fract(sd * 41.))) * on * mix(.45, 1.6, h12(id + 1.9)) * (shop ? 1.4 : hero > .5 ? .62 : .9), avg = C * .30; // (건물마다 파랑·보라로 물듦)
  int kd = shop ? int(h12(id + 77.) * 5.999) : 0; vec3 W = shop ? shopLight(kd, lc) * mix(.7, 1.15, h12(id + 1.9)) : vec3(0.); if (shop) avg = W * (kd == 2 ? .30 : .19);
  float kp = smoothstep(.55, 1.3, max(g.x, g.y)); if (!shop) { float h = h12(pn + sd * 91.); h *= h; avg *= mix(.30 + 5.2 * h * h, 1.35, kp); } // 멀리서는 유리 한 장마다 밝기가 다른 자잘한 불빛
  float far = max(g.x * .4, g.y), nl = fract(vB.w * .5) * 2., nl2 = .55 + .45 * nl, k1 = smoothstep(.10, .30, far), k2 = smoothstep(.5, 1.3, max(g.x / nr, g.y)); vec3 col = avg;
#ifndef LOW
  if (shop) { if (k1 < 1.) col = mix(shopIn(vec2(q.x, min(q.y, FH - SB - .01)), d, vec3(RW, FH - SB, 6.), id, kd, W, max(f.x, f.y), lc, l2), avg, k1); }
  else if (k1 < 1. && on > .5) col = mix(room(vec2(q.x, min(q.y, FH - SB - .01)), d, vec3(RW, FH - SB, hero > .5 ? 11. : 7.), id, C, max(f.x, f.y)), avg, k1);
  if (!shop && hero < .5) { float b = h12(id + 31.), cv = .25 + .65 * h12(id + 47.); if (b > .70) col = mix(col, C * (.20 + .10 * bar(q.y, .16, .08, f.y)), step(1. - cv, q.y * iFH) * .85); } // 내려진 가리개
#else
  col = shop ? mix(shopFlat(q, kd, floor(sd * 90.) + rx * 7., W, max(f.x, f.y), lc, l2), avg * .8, k1) : k1 < 1. && on > .5 ? mix(roomLite(vec2(q.x, min(q.y, FH - SB - .01)), d, vec3(RW, FH - SB, 7.), id.x, C), avg, k1) : avg;
#endif
  col = mix(col, mix(vec3(.24, .25, .40), lc * .55, (1. - hero) * .5) * vA.w, k2) + vec3(.0016, .0022, .006);
  // 승강기 통로: 세로로 어두운 줄 위를 불빛이 오르내림
  if (!shop && hero < .5 && k2 < 1.) { float e = h11(pn.x * 1.7 + sd * 77.); if (e > .955) { float p = abs(fract(vP.y * vA.y / 74. + uTime * (e > .975 ? .035 : -.028) + e * 40.) - .5) * 74.; col = mix(col, lc * .05 + l2 * 5. * smoothstep(2.2, 1.6, p), 1. - k2); } }
  col *= vec3(.80, .90, 1.05);
  // 박혀서 깨진 창 (js/env/citycrack.js)
  float hs = 0., open = 0., ln = 0., torn = 0.; vec3 Nr = N;
#ifdef HURT
  if (vB.z > 99.) {
    vec2 lp = vec2(vP.x - pn.x, y - pn.y) * vec2(pw, FH), sz = vec2(pw, FH - SB); vec4 hu = hurt(pn, lp, sz, shop ? 8. : 0., T);
    if (hu.x > .5 && lp.y < sz.y) {
      float aw = max(f.x, f.y) * .7, sp = h12(pn + sd * 31.), r = length(hu.yz), rim; vec2 ce; vec4 w = web(hu.yz, sp, aw, ce, rim); hs = hu.x; Nr = normalize(N + (T * w.y + vec3(0., w.z, 0.)) * .40); ln = w.x * .9 + (hs < 1.5 ? .45 * exp(-r * 6.) : 0.);
      if (hs > 1.5) { // 떨어져 나감: 틀에 닿은 조각만 드문드문 남음. torn 맞은 자리의 창틀은 뜯김
        vec2 c = lp + ce - hu.yz; float k = smoothstep(.35, 1.8, length(ce)), ed = min(min(c.x, sz.x - c.x), min(c.y, sz.y - c.y)); open = step(mix(-.4, .03 + .46 * w.w * w.w, k), ed); torn = smoothstep(1.0, .5, r + .3 * h11(floor(lp.y / .3) + pn.x));
        vec3 D = den(vec2(q.x, min(q.y, sz.y - .01)), d, vec3(RW, sz.y, shop ? 5.5 : 6.5), id, max(shop ? W * .45 : C * .6, roomCol(fract(sp * 7.)) * .32) * (1. + 3.4 * exp(-hu.w * .9) * step(.55 * smoothstep(.5, 1.6, hu.w), h11(floor(uTime * 16.) + sp * 9.))), max(f.x, f.y), shop); vec2 pz = lp + d.xy / d.z * .16; // (.16: 벽 두께)
        if (torn < .5 && (pz.x < 0. || pz.x > pw || pz.y < 0. || pz.y > sz.y)) D = pz.y < 0. ? vec3(.04, .045, .06) + vec3(.5, .65, .75) * step(.7, h12(floor(vec2(lp.x + d.x / d.z * .16, pz.y) / .014))) * .28 : envAt(N, 6.) * .10 + vec3(.010, .011, .016);
        col = mix(col, D, open); ln = mix(ln * .8 + rim * (.35 + .9 * w.w), 0., open);
      }
    }
  }
#endif
  // 유리에 비친 도시: 유리 한 장마다 아주 조금 기울어 끊겨 보임
  vec2 j = (h22(pn + sd * 57.) - .5) * mix(.030, .012, hero) * (1. - k1); vec3 en = envAt(reflect(V, normalize(Nr + T * j.x + vec3(0., j.y, 0.))), mix(1., 4., k1)); float cq = 1. - cz, c4 = cq * cq * cq * cq, F = (.07 + .93 * c4 * (.4 + .6 * cq) + .16 * step(.5, hs)) * (1. - open); // (≈ cq^4.6)
  float sp = barN(y + SN * .5, SN, g.y); vec3 S = vec3(.0035, .005, .012); if (st > 0 && st < 4) S = solid(V, N, 1, vec3(0.), 0.) * .6; col = mix(col, S, sp); col = mix(col, min(en, 6.), F * (1. - .7 * sp * float(st > 0)));
  if (shop) { float b = q.y - (FH - .95), m = step(0., b), u = q.x / RW, g = h12(vec2(floor(q.x / .42), id.x)), w = step(.10, u) * step(u, .90) * step(.22, b) * step(b, .72); // 간판 띠: 가게마다 다른 색 글자 덩어리
    float hc = h12(id + 13.); vec3 sc = hc < .42 ? lc : hc < .78 ? l2 : ledCol(fract(hc * 37.)); col = mix(col, sc * (.10 + .25 * exp(-abs(b - .47) * 4.)) + mix(sc, vec3(1.), .35) * 5. * w * step(.24, g) * mix(1., step(.18, fract(q.x / .42)) * (step(.5, fract(g * 7.)) > .5 ? step(.12, abs(b - .47)) : step(.2, abs(fract(q.x / .42) - .55))), 1. - smoothstep(.02, .08, f.x)), m); }
  if (hero > .5 && uMirK > 0.) { vec2 mu = gl_FragCoord.xy / uRes; mu.x = mix(mu.x, 1. - mu.x, uMirF); vec4 m = textureLod(uMir, mu + j * vec2(.55, .35) + vec2(0., .0012 * sin(vP.x * 5.)), 0.); col = mix(col, m.rgb, m.a * uMirK * (.80 + .20 * F) * (1. - open)); } // 달리는 탈것이 비침
  // 창틀: 비스듬히 보면 튀어나온 만큼 넓어 보임
  float U = vP.x * pw, dep = hero > .5 ? .10 : .07, mw = .07 + dep * min(abs(d.x) / d.z, 6.), fr;
  if (st == 2) { vec2 p = vec2((fract(vP.x) - .5) * pw, q.y - FH * .5), b = vec2(pw * .38, FH * .34); float s = rbox(p, b, .55 * min(b.x, b.y)), a = max(f.x, f.y); vec3 w = solid(V, N, 1, vec3(0.), max(barN(vP.x, .05 * ipw, g.x), barN(y, .05 * iFH, g.y))) + lc * .5 * exp(-max(s, 0.) * 9.) * on; col = mix(col, w, smoothstep(-a, a, s) * (1. - k2)); fr = 0.; }
  else if (st == 1) fr = barN(vP.x * .25, .07 * ipw, g.x * .25) * .8;
  else if (st == 3) fr = max(barN(vP.x / nr, .55 * ipw / nr, g.x / nr), barN(vP.x, .06 * ipw, g.x));
  else { fr = max(barN(vP.x, min(mw * ipw, .6), g.x), barN(y, .12 * iFH, g.y)); if (hero < .5 && fract(sd * 13.) > .55) fr = max(fr, barN(vP.x * .125, .075 * ipw, g.x * .125)); if (hero > .5 || f.y < .1) fr = max(fr, barN(y - .30, .05 * iFH, g.y)); }
  fr *= 1. - torn; col = mix(col, vec3(.0045, .0055, .011) + min(en, 3.) * .08, fr); if (hs > .5) { float lu = dot(col, vec3(.3, .5, .2)); col = mix(col, (envAt(N, 4.) * 1.4 + envAt(reflect(V, Nr), 3.) * .5 + vec3(.10, .13, .17)) * mix(1.3, .12, smoothstep(.25, .9, lu)), min(ln, 1.) * .85 * (1. - fr)); }
  if (md > 0) { float ds = pw / 7.; vec2 m = vec2(vP.x * pw, y * FH), c0 = floor(m / ds), e = fract(m / ds) - .5; float a = max(f.x, f.y) / ds, k = mix(smoothstep(.40, .22, length(e)) * 2.2, .75, smoothstep(.22, .7, a)); col = col * mix(.5, 1., open) + media(md, (c0 + .5) * ds, sd, lc, l2) * k * 1.7 * nl2 * (1. - open) * (hs > .5 ? step(.55, h12(c0 + floor(uTime * 9.) * .13)) : 1.) * (1. - .75 * fr) * (1. - .85 * barN(y, .34 * iFH, g.y)); } // (점 LED가 층마다 띠로 붙은 유리벽)
  // 층 사이 짧은 LED 토막 (멀리서도 자잘하게 반짝임)
  if (!shop) { float a = h11(fl * 1.9 + sd * 5.), u = floor(vP.x / (4. + floor(a * 9.))), o = step(.80, h12(vec2(u, fl) + sd * 3.)); col += mix(lc, l2, step(.5, a)) * o * barN(y, .10 * iFH + g.y * .25, g.y) * 2.6 * (.35 + .65 * nl) * (1. - .6 * k2); }
  return col;
}
#endif
#ifndef HURT
float flick() { return 1.; }
#else
// 박은 자리 둘레의 네온은 지직거림
float flick() { float k = 1.; if (vB.z > 99.) for (int i = 0; i < uHitN; i++) if (distance(vW, uHitA[i].xyz) < 2. + uHitB[i].w * 2.) k = min(k, step(.62, h11(floor(uTime * 17.) + float(i) * 5.)) * .9 + .04); return k; }
#endif
void main() {
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN), la = unpk(vC.x), lb = unpk(vC.y), col; int k = int(vP.w + .5); vec2 dP = fwidth(vP.xy); float fw = length(fwidth(vW)) * .5; // (화면 미분은 맨 앞에서 한 번만: 갈림길·반복문 안에서 쓰면 윈도우 그래픽 변환이 느려지거나 실패함)
#if defined(SHOP) && !defined(GLASS)
  col = glass(V, N, la, lb, true, dP);
#else
#ifdef SHOP
  if (k == 0 || k == 8) col = glass(V, N, la, lb, k == 8, dP); else
#elif defined(GLASS)
  if (k == 0) col = glass(V, N, la, lb, false, dP); else
#endif
  if (k == 3 || k == 4 || k == 12) { // 네온 관: 건물마다 움직임이 다름 (그대로 · 흐르는 빛 · 토막토막 달림 · 두 색이 번갈아 · 천천히 숨쉼)
    vec3 c = k == 3 ? la : k == 4 ? lb : vec3(1., .84, .94); float s = fract(vA.x * 13.7), x = vP.x, p = 1.;
    if (s > .28 && s < .50) p = .72 + 1.35 * smoothstep(.10, .0, abs(fract(x * .011 - uTime * .16 + s * 3.) - .5)); else if (s >= .50 && s < .66) p = .14 + 1.35 * smoothstep(.62, .50, abs(fract(x * .14 - uTime * .8) - .5) * 2.); else if (s >= .66 && s < .84) c = mix(c, k == 3 ? lb : la, k == 12 ? 0. : smoothstep(.35, .65, .5 + .5 * sin(uTime * 1.1 + x * .03 + s * 40.))); else if (s >= .84) p = .40 + .8 * (.5 + .5 * sin(uTime * 1.7 + s * 40.));
    float o = vP.y > 5. ? max(-dot(V, N), 0.) : 1. - abs(vP.y > 1.5 ? vP.y - 3. : 2. * vP.y - 1.); // o 관 가운데 1 → 가장자리 0 (둥근 관 · 카메라를 보는 띠 · 납작한 띠)
    col = mix(c, vec3(1.), .04 + .40 * o * o) * vP.z * 3.8 * (.72 + .5 * o) * p * fract(vB.w * .5) * 2. * flick() + vec3(.004, .005, .010); } // (유리관 속처럼 가운데가 하얗게 달궈짐)
  else if (k == 6) col = vec3(11., .5, .35) * (.12 + smoothstep(.35, .5, fract(uTime * .45 + vA.x * 9.)) * smoothstep(1., .85, fract(uTime * .45 + vA.x * 9.)));
#ifdef MISC
  else if (k == 7) { // 캡슐 앞면의 둥근 창
    float s = length(vP.xy) - .70, a = max(dP.x, dP.y) * 1.2 + 1e-4, on = step(.30, vP.z); vec3 C = roomCol(fract(vP.z * 9.7)) * on * (.5 + vP.z), c2 = C * (.16 + .55 * smoothstep(-.6, .7, vP.y) + 1.6 * smoothstep(.05, .0, abs(vP.y - .42)) * step(abs(vP.x), .4)); vec3 T = vec3(-N.z, 0., N.x);
    c2 *= 1. - .8 * step(abs(vP.x - dot(V, T) * .5 - .2), .10) * step(vP.y, .1); c2 = mix(c2, envAt(reflect(V, N), 1.5), .08 + .9 * powp(1. - max(-dot(V, N), 0.), 4.));
    col = mix(c2, solid(V, N, 1, la, 0.) + la * 5. * smoothstep(.05, .0, abs(s - .10)) * step(.62, vP.z), smoothstep(-a, a, s)); }
  else if (k == 10) { vec3 c = vB.y < .5 ? vec3(1., .30, .07) : vB.y < .8 ? vec3(1., .10, .16) : vec3(1., .16, .50); float w = max(-dot(V, N), 0.), a = dP.x; col = mix(c, vec3(1., .85, .6), .30 * w * w) * (.55 + 2.1 * w * w) * (1. - .45 * bar(vP.x, .5, .06, a)) * (1. - .35 * bar(vP.y, .125, .02, dP.y)); } // 종이 등불
  else if (k == 11) { // 자판기 앞면: 위는 간판, 가운데는 줄줄이 선 깡통, 아래는 나오는 구멍
    vec2 u = vP.xy; vec3 sc = ledCol(fract(vB.x + .31)); if (u.y > .84) col = sc * (1.2 + 1.6 * step(.18, abs(u.y - .92) * 6.) * step(.25, fract(u.x * 5.)) * step(.1, u.x) * step(u.x, .9)); else if (u.y > .24) { vec2 g = vec2(u.x * 6., (u.y - .24) * 6.7), i = floor(g), e = fract(g) - vec2(.5, .42); float h = h12(i + vA.x * 40.), m = smoothstep(.02, -.02, rbox(e, vec2(.24, .32), .08)); col = mix(vec3(.55, .62, .80) * (.35 + .5 * fract(g.y)), mix(ledCol(h), vec3(1.), step(.75, fract(h * 9.)) * .8) * (.7 + .8 * (.5 - abs(e.x))) * 1.6, m) * mix(1., .12, step(.93, h)); col += vec3(1.2) * smoothstep(.06, .0, abs(fract(g.y) - .97)) * step(i.y, 3.); } else col = vec3(.012, .014, .02) + sc * .5 * bar(u.y - .19, 9., .01, dP.y) + vec3(.02, .03, .05) * step(rbox(u - vec2(.5, .09), vec2(.32, .045), .02), 0.); col = mix(col, envAt(reflect(V, N), 2.), .05 + .8 * powp(1. - max(-dot(V, N), 0.), 4.)); }
#endif
  else { col = solid(V, N, k, la * fract(vB.w * .5) * 2., k == 1 ? bar(vP.x, 3.2, .05, dP.x) : 0.);
#ifdef HURT
    if (vB.z > 99.) col = scar(col, N, fw);
#endif
  }
#endif
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;

// 네온 색 (위 ledCol과 같은 표) → 숫자 하나 (빨강 + 초록·256 + 파랑·65536)
const packLed = (k) => (k > 1.5 ? [1, 0.74, 0.42] : k > 0.999 ? [1, 0.9, 1] : LEDC[Math.floor(Math.min(0.999, Math.max(0, k)) * 10)]).reduce((v, c, i) => v + Math.round(c * 255) * 256 ** i, 0);
export function instanced(base, list, attrs) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.attributes[k]);
  for (const [k, n, fn] of attrs) { const a = new Float32Array(list.length * n); list.forEach((o, i) => a.set(fn(o), i * n)); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n)); }
  g.instanceCount = list.length; return g;
}

// 셰이더 갈래 (v0.212): 한 셰이더가 다 하면 안 쓰는 셈(깨진 창·가게·화면 벽)이 들어 있는 것만으로 느려짐 — 사용자 PC(인텔 HD 4600)에서 재 보고 나눔 (만드는 시간도 4초 → 1초)
//   0 보통 건물 · 1 가게 창 (가게가 있는 건물에서 가게 면만 떼어 냄) · 2 벽 전체가 화면이거나 탈것이 비치거나 캡슐인 건물 · 3 유리가 없는 작은 것. 깨진 데가 있는 갈래만 다 하는 셰이더(ALL)로 바꿈 (맵이 뜬 뒤에 뒤에서 만들어 둠: prep)
const SETS = [{ GLASS: 1 }, { SHOP: 1 }, { GLASS: 1, WALL: 1, MISC: 1 }, { MISC: 1 }], ALL = { GLASS: 1, SHOP: 1, WALL: 1, MISC: 1, HURT: 1 }, ORDER = [2.05, 2, 2.08, 2.1];
// 그물에서 ok(부분 번호)인 세모만
function only(g, ok) {
  const I = g.index.array, at = new Map(), out = [], A = g.attributes, o = new THREE.BufferGeometry(); for (let i = 0; i < I.length; i += 3) if (ok(A.aP.array[I[i] * 4 + 3])) for (let k = 0; k < 3; k++) { const v = I[i + k]; if (!at.has(v)) at.set(v, at.size); out.push(at.get(v)); }
  if (!out.length) return null; for (const n of ['position', 'normal', 'aP']) { const S = A[n], w = S.itemSize, a = new Float32Array(at.size * w); for (const [v, k] of at) for (let j = 0; j < w; j++) a[k * w + j] = S.array[v * w + j]; o.setAttribute(n, new THREE.BufferAttribute(a, w)); } o.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); return o;
}
class Batch {
  // list: [{ b 건물, L 그물 [가까이, 중간, 멀리] }]
  constructor(list, U, set, low) {
    const G = new Map(); let v = 0, i = 0; for (const { L } of list) if (!G.has(L)) { G.set(L, null); for (const g of L) if (g) { v += g.attributes.position.count; i += g.index.count; } }
    const data = (this.data = new Float32Array(list.length * 12)), tex = (this.tex = new THREE.DataTexture(data, list.length * 3, 1, THREE.RGBAFormat, THREE.FloatType)); tex.needsUpdate = true;
    const uniforms = { uAir: AIR, uInst: { value: tex }, uEnv: U.uEnv, uMir: U.uMir, uRes: U.uRes, uPxH: U.uPxH, uMirK: U.uMirK, uMirF: U.uMirF, uEnvK: U.uEnvK, uTime: U.uTime, uHitA: U.uHitA, uHitB: U.uHitB, uHitM: U.uHitM, uHitN: U.uHitN, uSign: U.uSign };
    [this.plain, this.all] = [SETS[set], ALL].map((D) => new THREE.ShaderMaterial({ defines: low ? { LOW: 1, ...D } : { ...D }, uniforms, vertexShader: VERT, fragmentShader: FRAG })); this.hurt = new Set();
    const m = (this.mesh = new THREE.BatchedMesh(list.length, v, i, this.plain)); m.frustumCulled = false; m.renderOrder = ORDER[set]; m.sortObjects = true; for (const L of G.keys()) G.set(L, L.map((g) => (g ? m.addGeometry(g) : -1)));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); this.spins = [];
    for (const { b, L: g } of list) {
      const L = G.get(g), S = b.geo ? null : SHAPES[b.k], sx = S ? b.w / S.W : 1, sz = S ? b.d / S.D : 1, sy = S ? b.h / S.H : 1, id = m.addInstance(L[2]);
      M.compose(S ? new THREE.Vector3(b.x, b.z, -b.y) : new THREE.Vector3(), S ? Q.setFromAxisAngle(Y, b.a + Math.PI / 2) : Q.identity(), new THREE.Vector3(sx, sy, sz)); m.setMatrixAt(id, M); if (b.spin) this.spins.push({ id, M: M.clone(), v: b.spin, y: b.axis === 'y' });
      const f0 = ((S && S.fh) || b.fh || 4.2) * sy, ny = f0 < 2.7 ? 1 / Math.min(4, Math.round(3.5 / f0)) : f0 > 7 ? Math.min(4, Math.round(f0 / 4.6)) : 1, nx = Math.max(1, Math.min(6, Math.round(Math.max(sx, sz) / 1.5)));
      b.nx = nx; b.ny = ny; data.set([b.seed, f0 / ny, ((S ? S.rooms : b.rooms) || 4) + 16 * nx + 256 * Math.round(24 * ny), b.lit ?? 0.55, b.hue ?? 0.2, b.hue2 ?? 0.7, (S ? S.style : b.style || 0) + 10 * (b.media || 0), Math.min(0.999, b.neon ?? 0.8) + (b.hero ? 2 : 0), ...[b.hue ?? 0.2, b.hue2 ?? 0.7, (b.hue ?? 0.2) % 1, ((b.hue ?? 0.2) + 0.12) % 1].map(packLed)], id * 12);
      // 건물 하나 = 조각 하나나 둘 (둘째는 가게 면)
      const p = { id, L, bat: this, mesh: m }; if (b.item) b.item.P.push(p); else b.item = { ...p, P: [p], x: b.x, z: -b.y, r: b.r ?? Math.max(b.w, b.d) / 2, q: 0, y1: b.z + b.h, ls: b.ls || 1, small: !!b.prop && Math.max(b.w, b.d) < 2.6, keep: !!b.still, seen: true, on: true, loose: false, tiny: false };
    }
  }
}
// 건물 전부: { k: 모양 이름, x, y(북), z(바닥 높이), a(앞이 보는 쪽), w, d, h, seed, lit, hue, hue2 } 또는 { geo: [가까이, 중간, 멀리] (세상 좌표 Geo), … }
export class CityTowers {
  constructor(list, U, { lod = [100, 320], top = 2, low = false } = {}) {
    this.lod = lod; this.top = top; this.list = list; const G = new Map(), S = SETS.map(() => []);
    // 모양마다: 그물 · 든 부분(js/env/citygeo.js PART) · 가게가 있으면 가게 면과 나머지를 떼어 놓은 것
    const get = (b) => { const key = b.geo || b.k; if (!G.has(key)) { const L = [2, 1, 0].map((q) => (q > top ? null : b.geo ? toGeometry(b.geo[2 - q]) : shapeGeometry(b.k, q))), P = new Set(); for (const g of L) if (g) { const A = g.attributes.aP.array; for (let i = 3; i < A.length; i += 4) P.add(A[i]); } const shop = P.has(8); G.set(key, { P, L: shop ? L.map((g) => g && only(g, (p) => p !== 8)) : L, shop: shop ? L.map((g) => g && only(g, (p) => p === 8)) : null }); } return G.get(key); };
    for (const b of list) { const { P, L, shop } = get(b); b.item = null; S[!P.has(0) && !shop ? 3 : P.has(7) || P.has(10) || P.has(11) || b.media || b.hero ? 2 : 0].push({ b, L }); if (shop) S[1].push({ b, L: shop }); }
    this.bats = []; for (const i of [0, 2, 3, 1]) if (S[i].length) this.bats.push(new Batch(S[i], U, i, low)); this.mesh = new THREE.Group(); this.mesh.add(...this.bats.map((b) => b.mesh)); // (가게 면은 맨 뒤에 만들어서 둘째 조각이 됨)
    this.items = list.map((b) => b.item);
  }
  // 깨진 데가 있는 건물만 셰이더가 깨진 자리를 셈 (벽 모습 번호에 100을 더해 둠)
  mark(b, on) { for (const { id, bat: B } of b.item.P) { const i = id * 12 + 6, v = (B.data[i] % 100) + (on ? 100 : 0); if (v !== B.data[i]) { B.data[i] = v; B.tex.needsUpdate = true; } if (on) B.hurt.add(b); else B.hurt.delete(b); this._mat(B); } }
  _mat(B) { B.mesh.material = this.step > 2 && (B.hurt.size || this.step === 3) ? B.all : B.plain; }
  // 다 하는 셰이더를 만들어 둠 (장마다 한 번 부름): 시키기 → 다 될 때까지 기다리기(화면은 안 멈춤) → 자리 이름 받기 → 한 번 그려 보기. 그 전에 박으면 금은 다 만들어진 뒤에 보임
  //   shade(fn): fn 안에서 그리는 것의 셰이더만 시키고 그 목록을 돌려줌 (js/warm.js dry)
  prep(shade) {
    if (this.step === 4) return; this.step = this.step || 0;
    if (this.step === 0) { for (const B of this.bats) B.mesh.material = B.all; try { this.want = shade(); } finally { for (const B of this.bats) B.mesh.material = B.plain; } this.step = 1; } else if (this.step === 1) { if (this.want.every((p) => p.isReady())) this.step = 2; } else if (this.step === 2) { const p = this.want.pop(); if (p) { p.getUniforms(); p.getAttributes(); } else this.step = 3; } else this.step = 4;
    for (const B of this.bats) this._mat(B);
  }
  // 화면 자리 P에서 가장 가까운 벽 (n: 벽에서 나오는 쪽, only: 유리만) → { d 거리, p 벽 위 자리, n, t 옆쪽, part 부분, u·v 창 번호, w·h 창 크기 m } 또는 null
  probe(b, P, n, only) { let best = null; for (const p of b.item.P) { const r = this._probe(b, p, P, n, only); if (r && (!best || r.d < best.d)) best = r; } return best; }
  _probe(b, { mesh: m, id: at0, L, bat }, P, n, only) {
    const g = m.geometry, A = g.attributes, R = m.getGeometryRangeAt(L.find((id) => id >= 0)), M = new THREE.Matrix4(); m.getMatrixAt(at0, M); const e = M.elements, V = [0, 1, 2].map(() => new THREE.Vector3()), q = new THREE.Vector3(), N = new THREE.Vector3(), bc = new THREE.Vector3(), F = new THREE.Vector3(), T = new THREE.Triangle(), I = g.index.array; let best = null;
    for (let i = R.indexStart; i < R.indexStart + R.indexCount; i += 3) {
      const k = [I[i], I[i + 1], I[i + 2]], y = k.map((j) => A.position.getY(j) * e[5] + e[13]); if (Math.min(...y) > P.y + 1.5 || Math.max(...y) < P.y - 1.5) continue; const part = A.aP.getW(k[0]); if (part === 3 || part === 4 || part === 6 || part === 9 || part === 10 || part === 12 || (only && part !== 0 && part !== 8)) continue;
      k.forEach((j, o) => V[o].fromBufferAttribute(A.position, j).applyMatrix4(M)); T.set(V[0], V[1], V[2]); T.closestPointToPoint(P, q); const d = q.distanceTo(P); if (best && d >= best.d) continue; T.getNormal(F); if (F.dot(n) < 0) F.negate(); if (F.dot(n) < 0.35) continue;
      THREE.Triangle.getBarycoord(q, V[0], V[1], V[2], bc); const at = (o) => A.aP.getComponent(k[0], o) * bc.x + A.aP.getComponent(k[1], o) * bc.y + A.aP.getComponent(k[2], o) * bc.z; N.fromBufferAttribute(A.normal, k[0]); const lx = -N.z, lz = N.x, l = Math.hypot(lx, lz) || 1, sx = Math.hypot(e[0], e[1], e[2]), sz = Math.hypot(e[8], e[9], e[10]), h = bat.data[at0 * 12 + 1], shop = part === 8;
      best = { d, p: q.clone(), n: new THREE.Vector3(F.x, 0, F.z).normalize(), part, u: at(0) * (shop ? 1 : b.nx), v: at(1) * b.ny * (shop ? h / 5.2 : 1), w: (at(2) * Math.hypot((lx / l) * sx, (lz / l) * sz)) / (shop ? 1 : b.nx), h: shop ? 5.2 : h };
    }
    if (best) best.t = new THREE.Vector3(-best.n.z, 0, best.n.x); return best;
  }
  // 도는 것 (관람차·지구본)
  spin(t) { const R = this._r || (this._r = new THREE.Matrix4()); for (const B of this.bats) for (const s of B.spins) { if (s.y) R.makeRotationY(t * s.v); else R.makeRotationZ(t * s.v); B.mesh.setMatrixAt(s.id, R.premultiply(s.M)); } }
  // 카메라에서 거리로 자세함 고르기 (경계에서 왔다 갔다 하지 않게 8% 여유). k: 그림이 작을수록 덜 자세히 (세로 900픽셀이면 1). 작은 물건은 두어 픽셀밖에 안 되면 뺌
  update(cam, k = 1) {
    this.k = k; for (const t of this.items) {
      if (!t.seen && !t.loose) continue; const x = t.x - cam.x, y = Math.max(0, cam.y - t.y1), z = t.z - cam.z, d = (t.d = Math.sqrt(x * x + y * y + z * z) - t.r); // (Math.hypot은 부를 때마다 메모리를 잡음)
      if (t.small) { t.tiny = d > t.r * 420 * k * (t.tiny ? 1 : 1.08); this._show(t); } if (!t.on) continue;
      const q = this._q(d, t, k); if (q !== t.q) { t.q = q; this._geo(t, q); }
    }
  }
  _geo(t, q) { for (const p of t.P) p.mesh.setGeometryIdAt(p.id, p.L[2 - q]); }
  _vis(t, on) { for (const p of t.P) p.mesh.setVisibleAt(p.id, on); }
  _q(d, t, k) { k *= t.ls; return Math.min(this.top, d < this.lod[0] * k * (t.q === 2 ? 1.08 : 1) ? 2 : d < this.lod[1] * k * (t.q >= 1 ? 1.08 : 1) ? 1 : 0); }
  // 보이는 것만 (v0.212, 표 js/env/cityvis.js). bits null이면 전부. 치여서 날아간 물건(loose)은 늘
  see(bits) { if (bits === this.bits) return; this.bits = bits; const L = this.items; for (let i = 0; i < L.length; i++) { L[i].seen = !bits || !!((bits[i >> 3] >> (i & 7)) & 1); this._show(L[i]); } }
  _show(t) { const on = (t.seen || t.loose) && !t.tiny; if (on !== t.on) { t.on = on; this._vis(t, on); } }
  loose(t, on) { t.loose = on; this._show(t); }
  // 길 거울을 그리는 동안: R m보다 먼 건물(낮음)과 40m보다 먼 작은 물건은 빼고, 나머지도 한결 덜 자세히 (작은 그림에 흐리게 비쳐서 티가 안 남. 길을 건너는 빛 문·고리(keep)는 비친 빛이 어두워져서 그대로)
  mirrored(R, on) {
    const H = this._hid || (this._hid = []), G = this._sim || (this._sim = []);
    if (on) { H.length = G.length = 0; for (const t of this.items) if (t.on) { if (t.d > R || (t.small && t.d > 40)) { H.push(t); this._vis(t, false); } else if (t.q && !t.keep) { const q = this._q(t.d, t, this.k * 0.4); if (q < t.q) { G.push(t); this._geo(t, q); } } } }
    else { for (const t of H) this._vis(t, true); for (const t of G) this._geo(t, t.q); }
  }
}
