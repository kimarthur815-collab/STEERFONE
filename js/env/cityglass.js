// 도시 맵의 건물 재질 (2026-12-22 사용자 사진: 깨끗한 유리 빌딩 · 파랑·보라 네온 · 거울처럼 젖은 길. "너무 낡은데 난 이런 분위기를 원해" → "너무 네모네모야" · "디테일 살려")
//   창문은 그림이 아니라 셰이더가 방 안을 계산해 그림 (천장등 줄·안쪽 벽·책상·사람 그림자가 보는 각도에 따라 움직임). 모양은 js/env/cityshape.js
//   유리에는 둘레 도시(uEnv)가 비치고, 길 바로 옆 건물(hero)에는 달리는 탈것(uMir)도 비침. 건물 전부를 한 번에 그림 (BatchedMesh: 안 보이는 건물은 빼고 가까운 것부터)
import * as THREE from 'three';
import { shapeGeo, SHAPES } from './cityshape.js';

// 그물로: 이름·자세함 → BufferGeometry (한 번 만들면 기억)
const made = new Map();
export function toGeometry(G) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(G.A, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(G.I), 1)); return g; }
export function shapeGeometry(name, q) { const key = name + q; if (!made.has(key)) made.set(key, toGeometry(shapeGeo(name, q))); return made.get(key); }

// 화면이 같이 쓰는 셰이더 조각: 난수 · 가장자리 부드러운 줄 · 밤공기
export const CITY_GLSL = /* glsl */ `
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// per마다 있는 너비 w 줄이 폭 f 픽셀을 덮는 몫 (멀어져도 안 반짝거림)
float bar(float x, float per, float w, float f) {
  float g = max(f / per, 1e-4), k = min(w / per, 1.), a = x / per + .5 * k, p0 = a - .5 * g, p1 = a + .5 * g;
  return clamp((floor(p1) * k + min(fract(p1), k) - floor(p0) * k - min(fract(p0), k)) / g, 0., 1.);
}
vec3 ledCol(float k) { return k > .999 ? vec3(1., .90, 1.) : k < .40 ? vec3(.07, .30, 1.) : k < .60 ? vec3(.05, .62, 1.) : k < .82 ? vec3(.42, .10, 1.) : k < .95 ? vec3(1., .07, .62) : vec3(1., .42, .10); }
// 밤공기: 지평선은 도시 불빛에 물든 보라, 위는 짙은 남색
vec3 nightAir(vec3 d) {
  float y = max(d.y, 0.), az = .5 + .5 * sin(atan(d.z, d.x) * 2. + .8);
  vec3 low = mix(vec3(.030, .042, .210), vec3(.130, .034, .215), az);
  return mix(low, vec3(.0050, .0065, .030), 1. - exp(-y * 3.4));
}
vec3 cityFog(vec3 c, vec3 w) {
  vec3 d = w - cameraPosition; float L = length(d);
  return mix(nightAir(d / L), clamp(c, 0., 40.), exp(-L * .0024 * exp(-max(w.y - 30., 0.) * .0045)));
}`;

const VERT = /* glsl */ `
#include <batching_pars_vertex>
attribute vec4 aP; uniform sampler2D uInst;
varying vec3 vW, vN; varying vec4 vP; flat varying vec4 vA, vB;
void main() {
  #include <batching_vertex>
  int id = int(getIndirectIndex(gl_DrawID)) * 2; vA = texelFetch(uInst, ivec2(id, 0), 0); vB = texelFetch(uInst, ivec2(id + 1, 0), 0);
  mat3 M = mat3(batchingMatrix); vec4 w = batchingMatrix * vec4(position, 1.); vW = w.xyz;
  vN = normalize(M * (normal / vec3(dot(M[0], M[0]), dot(M[1], M[1]), dot(M[2], M[2]))));
  vec3 t = vec3(-normal.z, 0., normal.x); float l = length(t); vP = aP; // (유리 칸 너비는 건물을 늘린 만큼 같이)
  if (aP.w < .5 || (aP.w > 7.5 && aP.w < 8.5)) vP.z *= l > 1e-3 ? length(M * (t / l)) : 1.;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// vA: 난수 · 층 높이 m · 방 하나가 유리 몇 장 · 켜진 몫  /  vB: 네온 색 둘 · 벽 모습(0 통유리 1 가로 띠 2 둥근 창 3 집) · 네온 세기 0~1 (+2면 hero: 길 옆)
// vP: 유리 = 유리 칸 번호·층 번호·칸 너비 m / 나머지 = 길이 m·가로지른 몫·LED 번진 몫, w = 부분 번호 (js/env/citygeo.js PART)
const FRAG = /* glsl */ `
${CITY_GLSL}
uniform samplerCube uEnv; uniform sampler2D uMir; uniform vec2 uRes; uniform float uMirK, uMirF, uEnvK, uTime; uniform vec4 uHit[8]; uniform int uHitN;
varying vec3 vW, vN; varying vec4 vP; flat varying vec4 vA, vB;
vec3 envAt(vec3 r, float l) { return min(textureLod(uEnv, r, l).rgb, 7.) * uEnvK; }
vec3 roomCol(float k) { return k < .40 ? vec3(1., .64, .82) : k < .64 ? vec3(.52, .70, 1.) : k < .78 ? vec3(.16, .48, 1.) : k < .90 ? vec3(.62, .20, 1.) : vec3(1., .66, .46); }
#ifndef LOW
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
// 껍질·쇠·지붕·풀: 둘레 불빛을 받음 + 이음새 + 옆 LED가 번진 빛
vec3 solid(vec3 V, vec3 N, int k, vec3 la, float seam) {
  vec3 alb = k == 1 ? vec3(.120, .124, .150) : k == 9 ? vec3(.03, .10, .05) : k == 5 ? vec3(.022, .024, .034) : vec3(.034, .037, .050); float c = max(-dot(V, N), 0.), f0 = k == 2 ? .30 : .06, F = f0 + (1. - f0) * pow(1. - c, 5.);
  vec3 E = envAt(N, 6.) * 1.2 + vec3(.010, .012, .030) + vec3(.020, .018, .050) * (.5 + .5 * N.y);
  return alb * (1. - .45 * seam) * (E + la * vP.z * 1.1) + envAt(reflect(V, N), k == 2 ? 2.2 : 3.2) * F * (k == 9 ? .15 : .75) * (1. - .5 * seam);
}
vec3 glass(vec3 V, vec3 N, vec3 lc, vec3 l2, bool shop) {
  float sd = vA.x, FH = shop ? 5.2 : vA.y, y = shop ? vP.y * vA.y / 5.2 : vP.y, pw = max(vP.z, .4), nr = shop ? 3. : vA.z, hero = step(1.5, vB.w), RW = pw * nr; int st = shop ? 4 : int(vB.z + .5);
  vec2 f = vec2(fwidth(vP.x) * pw, fwidth(y) * FH); vec3 Nh = normalize(vec3(N.x, 1e-5, N.z)), T = vec3(-Nh.z, 0., Nh.x), d = vec3(dot(V, T), V.y, max(-dot(V, Nh), .015));
  vec2 pn = floor(vec2(vP.x, y)); float rx = floor(vP.x / nr), fl = pn.y + floor(sd * 911.), SB = shop ? .95 : hero > .5 ? .55 : st == 1 ? 1.25 : .42 + .5 * fract(sd * 7.), cz = max(-dot(V, N), .015);
  vec2 id = vec2(rx + floor(sd * 317.), fl), q = vec2((vP.x - rx * nr) * pw, (y - pn.y) * FH);
  // 방의 불: 층 전체가 같은 불인 데도 있고 방마다 다른 데도 있음
  float same = step(h11(fl * 3.7 + 1.), st == 3 ? .1 : .5), on = step(mix(h12(id), h11(fl * 5.3), same), shop ? .93 : vA.w), k = mix(h12(id + 7.3), h11(fl * 3.1 + sd * 9.), .75 * same + .1); if (st == 3) k = fract(k * 1.7);
  vec3 C = mix(roomCol(k), ledCol(fract(vB.x + .12 * step(.7, h12(id + 4.)))) * 1.5 + .06, shop ? .15 : (1. - hero) * mix(.15, .62, fract(sd * 41.))) * on * mix(.45, 1.6, h12(id + 1.9)) * (shop ? 1.4 : hero > .5 ? .62 : .9), avg = C * .30; // (건물마다 파랑·보라로 물듦)
  float kp = smoothstep(.55, 1.3, max(f.x / pw, f.y / FH)); avg *= mix(.30 + 5.2 * pow(h12(pn + sd * 91.), 4.), 1.35, kp); // 멀리서는 유리 한 장마다 밝기가 다른 자잘한 불빛
  float far = max(f.x / pw * .4, f.y / FH), nl = fract(vB.w * .5) * 2., k1 = smoothstep(.10, .30, far), k2 = smoothstep(.5, 1.3, max(f.x / RW, f.y / FH)); vec3 col = avg;
#ifndef LOW
  if (k1 < 1. && on > .5) col = mix(room(vec2(q.x, min(q.y, FH - SB - .01)), d, vec3(RW, FH - SB, hero > .5 || shop ? 11. : 7.), id, C, max(f.x, f.y)), avg, k1);
  if (!shop && hero < .5) { float b = h12(id + 31.), cv = .25 + .65 * h12(id + 47.); if (b > .70) col = mix(col, C * (.20 + .10 * bar(q.y, .16, .08, f.y)), step(1. - cv, q.y / FH) * .85); } // 내려진 가리개
#else
  col = avg * (.55 + 1.1 * smoothstep(.2, .95, q.y / FH));
#endif
  col = mix(col, mix(vec3(.24, .25, .40), lc * .55, (1. - hero) * .5) * vA.w, k2) + vec3(.0016, .0022, .006);
  // 승강기 통로: 세로로 어두운 줄 위를 불빛이 오르내림
  if (!shop && hero < .5 && k2 < 1.) { float e = h11(pn.x * 1.7 + sd * 77.); if (e > .955) { float p = abs(fract(vP.y * vA.y / 74. + uTime * (e > .975 ? .035 : -.028) + e * 40.) - .5) * 74.; col = mix(col, lc * .05 + l2 * 5. * smoothstep(2.2, 1.6, p), 1. - k2); } }
  col *= vec3(.80, .90, 1.05);
  // 유리에 비친 도시: 유리 한 장마다 아주 조금 기울어 끊겨 보임
  vec2 j = (h22(pn + sd * 57.) - .5) * mix(.030, .012, hero) * (1. - k1); vec3 en = envAt(reflect(V, normalize(N + T * j.x + vec3(0., j.y, 0.))), mix(1., 4., k1)); float F = .07 + .93 * pow(1. - cz, 4.6);
  float sp = bar(y * FH + SB * .5, FH, SB, f.y); vec3 S = st == 0 || st == 4 ? vec3(.0035, .005, .012) : solid(V, N, 1, vec3(0.), 0.) * .6; col = mix(col, S, sp); col = mix(col, min(en, 6.), F * (1. - .7 * sp * float(st > 0)));
  if (shop) { float b = q.y - (FH - .95), m = step(0., b), u = q.x / RW, g = h12(vec2(floor(q.x / .42), id.x)), w = step(.10, u) * step(u, .90) * step(.22, b) * step(b, .72); // 간판 띠: 가게마다 다른 색 글자 덩어리
    vec3 sc = ledCol(h12(id + 13.)); col = mix(col, sc * (.10 + .25 * exp(-abs(b - .47) * 4.)) + mix(sc, vec3(1.), .35) * 5. * w * step(.24, g) * mix(1., step(.18, fract(q.x / .42)) * (step(.5, fract(g * 7.)) > .5 ? step(.12, abs(b - .47)) : step(.2, abs(fract(q.x / .42) - .55))), 1. - smoothstep(.02, .08, f.x)), m); }
  if (hero > .5 && uMirK > 0.) { vec2 mu = gl_FragCoord.xy / uRes; mu.x = mix(mu.x, 1. - mu.x, uMirF); vec4 m = texture2D(uMir, mu + j * vec2(.55, .35) + vec2(0., .0012 * sin(vP.x * 5.))); col = mix(col, m.rgb, m.a * uMirK * (.80 + .20 * F)); } // 달리는 탈것이 비침
  // 창틀: 비스듬히 보면 튀어나온 만큼 넓어 보임
  float U = vP.x * pw, dep = hero > .5 ? .10 : .07, mw = .07 + dep * min(abs(d.x) / d.z, 6.), fr;
  if (st == 2) { vec2 p = vec2((fract(vP.x) - .5) * pw, q.y - FH * .5), b = vec2(pw * .38, FH * .34); float s = rbox(p, b, .55 * min(b.x, b.y)), a = max(f.x, f.y); vec3 w = solid(V, N, 1, vec3(0.), max(bar(U, pw, .05, f.x), bar(y * FH, FH, .05, f.y))) + lc * .5 * exp(-max(s, 0.) * 9.) * on; col = mix(col, w, smoothstep(-a, a, s) * (1. - k2)); fr = 0.; }
  else if (st == 1) fr = bar(U, pw * 4., .28, f.x) * .8;
  else if (st == 3) fr = max(bar(U, pw * nr, .55, f.x), bar(U, pw, min(.06, pw), f.x));
  else fr = max(max(bar(U, pw, min(mw, pw * .6), f.x), bar(U, pw * 8., .6, f.x) * step(.55, fract(sd * 13.)) * (1. - hero)), max(bar(y * FH, FH, .12, f.y), hero > .5 || f.y < .1 ? bar(y * FH - FH * .30, FH, .05, f.y) : 0.));
  col = mix(col, vec3(.0045, .0055, .011) + envAt(reflect(V, N), 5.) * .10, fr);
  // 부서진 자리: 뾰족뾰족한 구멍(어두운 방) + 둘레로 뻗은 금
  for (int i = 0; i < uHitN; i++) { vec3 dv = vW - uHit[i].xyz; float R = uHit[i].w; if (dot(dv, dv) > R * R * 8.) continue; vec2 p = vec2(dot(dv, T), dv.y); float a = atan(p.y, p.x), r = length(p), s1 = a * 2.4 + float(i) * 3., k0 = floor(s1), u = fract(s1), e = R * mix(.55 + .6 * h11(k0 + float(i) * 7.), .55 + .6 * h11(k0 + 1. + float(i) * 7.), u) * (.82 + .30 * abs(u - .5)), aw = fwidth(r) + .004;
    float s2 = a * 5.1 + float(i), k3 = floor(s2), cr = smoothstep(.02 + aw, .0, abs(fract(s2) - .3 - .4 * h11(k3 + 5.) - .05 * sin(r * 4. + k3)) * r / 5.1) * smoothstep(R * (1.5 + 1.2 * h11(k3 + 2.)), e, r) + .7 * smoothstep(.02 + aw, 0., abs(r - R * (1.35 + .2 * h11(k3)))) * step(.45, h11(k3 + 9.)); col = mix(col, vec3(.55, .70, 1.) * .55 + en * .3, clamp(cr, 0., 1.) * .8);
    col = mix(col, avg * .35 + vec3(.003, .003, .006), smoothstep(e + aw, e - aw, r)); col += vec3(.35, .55, 1.) * .9 * smoothstep(.05 + aw, .0, abs(r - e)); }
  // 층 사이 짧은 LED 토막 (멀리서도 자잘하게 반짝임)
  if (!shop) { float a = h11(fl * 1.9 + sd * 5.), g = floor(vP.x / (4. + floor(a * 9.))), o = step(hero > .5 ? .8 : .80, h12(vec2(g, fl) + sd * 3.)); col += mix(lc, l2, step(.5, a)) * o * bar(y * FH, FH, .10 + f.y * .25, f.y) * 2.6 * (.35 + .65 * nl) * (1. - .6 * k2); }
  return col;
}
// 박은 자리 둘레의 네온은 지직거림
float flick() { float k = 1.; for (int i = 0; i < uHitN; i++) if (distance(vW, uHit[i].xyz) < uHit[i].w * 3.2) k = min(k, step(.62, h11(floor(uTime * 17.) + float(i) * 5.)) * .9 + .04); return k; }
void main() {
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN), la = ledCol(vB.x), lb = ledCol(vB.y), col; int k = int(vP.w + .5);
  if (k == 0 || k == 8) col = glass(V, N, la, lb, k == 8);
  else if (k == 3 || k == 4) { vec3 c = k == 3 ? la : lb; float t = fract(vP.x * .011 - uTime * .16 + vA.x * 3.); col = mix(c, vec3(1.), .05) * vP.z * (3.6 + 5. * smoothstep(.10, .0, abs(t - .5))) * fract(vB.w * .5) * 2. * flick() + vec3(.004, .005, .010); }
  else if (k == 6) col = vec3(11., .5, .35) * (.12 + smoothstep(.35, .5, fract(uTime * .45 + vA.x * 9.)) * smoothstep(1., .85, fract(uTime * .45 + vA.x * 9.)));
  else if (k == 7) { // 캡슐 앞면의 둥근 창
    float s = length(vP.xy) - .70, a = fwidth(length(vP.xy)) + 1e-4, on = step(.30, vP.z); vec3 C = roomCol(fract(vP.z * 9.7)) * on * (.5 + vP.z), c2 = C * (.16 + .55 * smoothstep(-.6, .7, vP.y) + 1.6 * smoothstep(.05, .0, abs(vP.y - .42)) * step(abs(vP.x), .4)); vec3 T = vec3(-N.z, 0., N.x);
    c2 *= 1. - .8 * step(abs(vP.x - dot(V, T) * .5 - .2), .10) * step(vP.y, .1); c2 = mix(c2, envAt(reflect(V, N), 1.5), .08 + .9 * pow(1. - max(-dot(V, N), 0.), 4.));
    col = mix(c2, solid(V, N, 1, la, 0.) + la * 5. * smoothstep(.05, .0, abs(s - .10)) * step(.62, vP.z), smoothstep(-a, a, s)); }
  else if (k == 10) { vec3 c = vB.y < .5 ? vec3(1., .30, .07) : vB.y < .8 ? vec3(1., .10, .16) : vec3(1., .16, .50); float w = max(-dot(V, N), 0.), a = fwidth(vP.x); col = mix(c, vec3(1., .85, .6), .30 * w * w) * (.55 + 2.1 * w * w) * (1. - .45 * bar(vP.x, .5, .06, a)) * (1. - .35 * bar(vP.y, .125, .02, fwidth(vP.y))); } // 종이 등불
  else if (k == 11) { // 자판기 앞면: 위는 간판, 가운데는 줄줄이 선 깡통, 아래는 나오는 구멍
    vec2 u = vP.xy; vec3 sc = ledCol(fract(vB.x + .31)); if (u.y > .84) col = sc * (1.2 + 1.6 * step(.18, abs(u.y - .92) * 6.) * step(.25, fract(u.x * 5.)) * step(.1, u.x) * step(u.x, .9)); else if (u.y > .24) { vec2 g = vec2(u.x * 6., (u.y - .24) * 6.7), i = floor(g), e = fract(g) - vec2(.5, .42); float h = h12(i + vA.x * 40.), m = smoothstep(.02, -.02, rbox(e, vec2(.24, .32), .08)); col = mix(vec3(.55, .62, .80) * (.35 + .5 * fract(g.y)), mix(ledCol(h), vec3(1.), step(.75, fract(h * 9.)) * .8) * (.7 + .8 * (.5 - abs(e.x))) * 1.6, m) * mix(1., .12, step(.93, h)); col += vec3(1.2) * smoothstep(.06, .0, abs(fract(g.y) - .97)) * step(i.y, 3.); } else col = vec3(.012, .014, .02) + sc * .5 * bar(u.y - .19, 9., .01, fwidth(u.y)) + vec3(.02, .03, .05) * step(rbox(u - vec2(.5, .09), vec2(.32, .045), .02), 0.); col = mix(col, envAt(reflect(V, N), 2.), .05 + .8 * pow(1. - max(-dot(V, N), 0.), 4.)); }
  else col = solid(V, N, k, la * fract(vB.w * .5) * 2., k == 1 ? bar(vP.x, 3.2, .05, fwidth(vP.x)) : 0.);
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;

export function instanced(base, list, attrs) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.attributes[k]);
  for (const [k, n, fn] of attrs) { const a = new Float32Array(list.length * n); list.forEach((o, i) => a.set(fn(o), i * n)); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n)); }
  g.instanceCount = list.length; return g;
}

// 건물 전부: { k: 모양 이름, x, y(북), z(바닥 높이), a(앞이 보는 쪽), w, d, h, seed, lit, hue, hue2 } 또는 { geo: [가까이, 중간, 멀리] (세상 좌표 Geo), … }
export class CityTowers {
  constructor(list, U, { lod = [100, 320], top = 2, low = false } = {}) {
    this.lod = lod; this.top = top; this.list = list; const G = new Map(), get = (b) => { const key = b.geo || b.k; if (!G.has(key)) G.set(key, [2, 1, 0].map((q) => (q > top ? null : b.geo ? toGeometry(b.geo[2 - q]) : shapeGeometry(b.k, q)))); return G.get(key); };
    let v = 0, i = 0; for (const b of list) get(b); for (const L of G.values()) for (const g of L) if (g) { v += g.attributes.position.count; i += g.index.count; }
    const data = new Float32Array(list.length * 8), tex = new THREE.DataTexture(data, list.length * 2, 1, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({ defines: low ? { LOW: 1 } : {}, uniforms: { uInst: { value: tex }, uEnv: U.uEnv, uMir: U.uMir, uRes: U.uRes, uMirK: U.uMirK, uMirF: U.uMirF, uEnvK: U.uEnvK, uTime: U.uTime, uHit: U.uHit, uHitN: U.uHitN }, vertexShader: VERT, fragmentShader: FRAG });
    const m = (this.mesh = new THREE.BatchedMesh(list.length, v, i, mat)); m.frustumCulled = false; m.sortObjects = true; const ids = new Map(); for (const [k, L] of G) ids.set(k, L.map((g) => (g ? m.addGeometry(g) : -1)));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    this.items = list.map((b, n) => {
      const L = ids.get(b.geo || b.k), S = b.geo ? null : SHAPES[b.k], sx = S ? b.w / S.W : 1, sz = S ? b.d / S.D : 1, sy = S ? b.h / S.H : 1, id = m.addInstance(L[2]);
      M.compose(S ? new THREE.Vector3(b.x, b.z, -b.y) : new THREE.Vector3(), S ? Q.setFromAxisAngle(Y, b.a + Math.PI / 2) : Q.identity(), new THREE.Vector3(sx, sy, sz)); m.setMatrixAt(id, M);
      data.set([b.seed, ((S && S.fh) || b.fh || 4.2) * sy, (S ? S.rooms : b.rooms) || 4, b.lit ?? 0.55, b.hue ?? 0.2, b.hue2 ?? 0.7, S ? S.style : b.style || 0, Math.min(0.999, b.neon ?? 0.8) + (b.hero ? 2 : 0)], id * 8);
      return (b.item = { id, L, x: b.x, z: -b.y, r: b.r ?? Math.max(b.w, b.d) / 2, q: 0, y1: b.z + b.h, ls: b.ls || 1 });
    });
  }
  // 카메라에서 거리로 자세함 고르기 (경계에서 왔다 갔다 하지 않게 8% 여유)
  update(cam) { for (const t of this.items) { const d = Math.hypot(t.x - cam.x, t.z - cam.z, Math.max(0, cam.y - t.y1)) - t.r, q = Math.min(this.top, d < this.lod[0] * t.ls * (t.q === 2 ? 1.08 : 1) ? 2 : d < this.lod[1] * t.ls * (t.q >= 1 ? 1.08 : 1) ? 1 : 0); if (q !== t.q) { t.q = q; this.mesh.setGeometryIdAt(t.id, t.L[2 - q]); } } }
}
