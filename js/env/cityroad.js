// 도시 맵의 길: 거울처럼 젖은 노면(길 기울기에 맞춘 거울 카메라) · 휘어진 LED 난간벽과 손잡이(판마다 찌그러지고 부서짐) · 고가 상판
import * as THREE from 'three';
import { AIR, CITY_GLSL } from './cityglass.js';
import { sampler } from './citygeo.js';
import { ZONE_GLSL } from './cityzone.js';
import { LAMP_GLSL, makeLampUniforms } from './lamps.js';
import { FullScreenQuad } from '../../vendor/addons/postprocessing/Pass.js';

// 이어 붙여도 티 안 나는 잡음 그림 (R 굵은 얼룩 · G B 잔물결 · A 고운 알갱이)
export function noiseTex(n = 256) {
  let s = 9; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), out = new Uint8Array(n * n * 4);
  [[4, 5], [8, 5], [8, 5], [64, 2]].forEach(([c0, oct], ch) => {
    const acc = new Float32Array(n * n); let amp = 1;
    for (let o = 0, c = c0; o < oct; o++, c *= 2, amp *= 0.55) {
      const g = Float32Array.from({ length: c * c }, rnd);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = (x / n) * c, fy = (y / n) * c, ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), jx = (ix + 1) % c, jy = (iy + 1) % c; acc[y * n + x] += amp * ((g[iy * c + ix] * (1 - u) + g[iy * c + jx] * u) * (1 - v) + (g[jy * c + ix] * (1 - u) + g[jy * c + jx] * u) * v); }
    }
    let lo = 1e9, hi = -1e9; for (const a of acc) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
    for (let i = 0; i < n * n; i++) out[i * 4 + ch] = (255 * (acc[i] - lo)) / (hi - lo);
  });
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// 단면 [[옆, 높이, 부분]] → 조각마다 [[옆, 높이, 법선 옆, 법선 위, 길이] ×2, 부분]: 꺾인 각이 작으면 법선을 이어 둥글게
export function section(prof, soft = 0.55) {
  const E = [], out = []; for (let k = 0; k < prof.length - 1; k++) { const dx = prof[k + 1][0] - prof[k][0], dz = prof[k + 1][1] - prof[k][1], l = Math.hypot(dx, dz) || 1; E.push([-dz / l, dx / l, l]); }
  let len = 0; const mix = (a, b) => { if (!b || a[0] * b[0] + a[1] * b[1] < soft) return a; const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); return [x / l, z / l]; };
  for (let k = 0; k < E.length; k++) { const a = mix(E[k], E[k - 1]), b = mix(E[k], E[k + 1]); out.push([[prof[k][0], prof[k][1], a[0], a[1], len], [prof[k + 1][0], prof[k + 1][1], b[0], b[1], len + E[k][2]], prof[k][2] || 0]); len += E[k][2]; } return out;
}
// 길을 따라가는 띠: uv = (s, 단면을 따라간 길이), part. off(s) → [옆, 위] 옮김
export function ribbon(track, s0, s1, prof, { step = 2, off = null, soft = 0.55 } = {}) {
  const n = Math.max(2, Math.round((s1 - s0) / step)), P = [], M = [], U = [], K = [], I = [], S = section(prof, soft), at = sampler(track), w = S.length * 2;
  for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n, p = at(s), o = off ? off(s) : [0, 0]; for (const [a, b, part] of S) for (const e of [a, b]) { const d = e[0] + o[0]; P.push(p.x - p.ty * d, p.z + e[1] + o[1], -(p.y + p.tx * d)); M.push(-p.ty * e[2], e[3], -p.tx * e[2]); U.push(s, e[4]); K.push(part); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < S.length; k++) { const a = i * w + k * 2, b = a + w; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('part', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g;
}

// ---------- 젖은 바닥의 비침: 거울 화면을 물 고인 데는 또렷하게, 젖은 아스팔트는 세로로 길게 번진 빛줄기로. 노면·보도가 같이 씀 ----------
//   (v0.231 사용자 "도시 도로 바닥 빛 비치는게 좀 이상해") 예전엔 점마다 표본을 흩뿌려 번지게 해서 뜨개질 같은 무늬가 화면에 붙어 있었고, 거울 평면에서 벗어난 오르막은 멀리서 찍은 둘레 그림으로 바뀌어 뿌연 얼룩이 생겼음
//   → 번진 그림을 미리 고르게 만들어 두고(Mirror.smear), 길이 휘어도 거울 화면에서 맞는 자리를 찾아 읽음
export const wetUniforms = (U) => ({ uRefl: U.uRefl, uSm1: U.uSm1, uSm2: U.uSm2, uReflM: U.uReflM, uReflP: U.uReflP, uNoise: U.uNoise, uEnv: U.uEnv, uEnvK: U.uEnvK, uTime: U.uTime, uRain: U.uRain, uGlow: U.uGlow, uGlowR: U.uGlowR, ...U.lamps });
export const noLamps = makeLampUniforms;
export const WET_GLSL = /* glsl */ `
uniform sampler2D uRefl, uSm1, uSm2, uNoise, uGlow; uniform samplerCube uEnv; uniform float uTime, uRain, uEnvK; uniform vec4 uGlowR, uReflP; uniform mat4 uReflM;
varying vec3 vW;
vec4 glowAt(vec2 p) { vec2 u = (vec2(p.x, -p.y) - uGlowR.xy) * uGlowR.zw; vec4 g = texture2D(uGlow, u); vec2 e = abs(u - .5); return max(e.x, e.y) > .5 ? vec4(0., 0., 0., 60.) : g; }
vec3 glowAt(vec3 w) { return vec3(0.); }
${LAMP_GLSL}
// 헤드라이트가 비춘 바닥 + 차 밑 그늘 (uLampP: 차 앞 끝, uLampD.w: 차 반쪽 너비 m)
float carShade(vec3 w) { vec4 a, b, h, hw = vec4(uLampD[0].w, uLampD[1].w, uLampD[2].w, uLampD[3].w), i = 1. / max(hw, .01); lampRel(w, a, b, h); a = (a + hw * 2.3) * i / 2.55; b *= i / 1.08; a *= a; b *= b; vec4 k = 1. - .82 * exp(-b * b - a * a) * smoothstep(1.4, .1, abs(h + .7)) * step(1e-4, hw); k.xy *= k.zw; return k.x * k.y; }
// 빗방울이 물에 떨어져 퍼지는 고리 (기울기)
#ifdef LOW
#define DROPS 1
#else
#define DROPS 2
#endif
vec2 drops(vec2 p, float t) { vec2 g = vec2(0.); for (int i = 0; i < DROPS; i++) { vec2 c = floor(p), e = fract(p) - .5; float k = h12(c + float(i) * 17.), q = t * (1.1 + k * .5) + k * 9., a = fract(q); e -= (h22(c + floor(q) * 3.1) - .5) * .5; float r = length(e), w = sin((r - a * .42) * 60.) * smoothstep(.06, .0, abs(r - a * .42)) * (1. - a); g += e / (r + 1e-3) * w; p = p * 1.7 + 3.3; } return g; }
// V 보는 쪽 · N 바닥 법선 · n 잔물결의 기울기 (세상 xz) · r 번짐 0 고인 물 ~ 1 젖은 아스팔트 · wet 물 고인 몫
//   거울 평면(탈것 앞 길) 위의 점은 거울 화면을 그대로 읽는 것과 같고, 벗어난 점은 비친 쪽으로 REACH m 나아간 데가 거울 화면의 어디인지 찾음
#define REACH 18.
vec3 wetRefl(vec3 V, vec3 N, float L, vec2 n, float r, float wet) {
  if (uRain > .01 && wet > .04 && L < 34.) n += drops(vW.xz * 2.6, uTime) * .035 * uRain * wet * smoothstep(34., 6., L);
  vec3 R = reflect(V, normalize(N + vec3(n.x, 0., n.y))); R.y = max(R.y, .004); vec4 m = vec4(0.);
#ifdef MIRROR
  float k = smoothstep(9., 5., abs(dot(vW, uReflP.xyz) - uReflP.w));
  if (k > 0.) {
    vec4 q = uReflM * vec4(vW + R * REACH, 1.); vec2 uv = q.xy / max(q.w, .1);
    m = mix(mix(textureLod(uRefl, uv, 0.), textureLod(uSm1, uv, 0.), smoothstep(.0, .45, r)), textureLod(uSm2, uv, 0.), smoothstep(.35, 1., r)) * k;
  }
#endif
  if (m.a < .99) { // 거울 화면에 없는 데 (낮음: 먼 건물·하늘, 다른 층의 길): 구역마다 찍어 둔 둘레 그림
    vec3 e = min(textureLod(uEnv, vec3(R.x, R.y + .10 * r, R.z), .4 + r * 4.).rgb, 7.);
#ifndef LOW
    e = e * .5 + .25 * (min(textureLod(uEnv, vec3(R.x, R.y + .02 + .30 * r, R.z), .4 + r * 4.).rgb, 7.) + min(textureLod(uEnv, vec3(R.x, max(R.y - .12 * r, .0), R.z), .4 + r * 4.).rgb, 7.));
#endif
    m.rgb += (1. - m.a) * uEnvK * e;
  }
  return m.rgb;
}`;

// ---------- 노면 ----------
// 구역 색 둘은 2m마다 있는 정점에서 셈 (12m에 걸쳐 천천히 바뀜)
//   (v0.212 빠르게) 터널 안인지와 밤공기 색·짙기도 정점에서: 멀리서만 짙어지는 값이라 2m 간격이면 충분함
const ROAD_VERT = `${CITY_GLSL} ${ZONE_GLSL} varying vec3 vW, vN, vZa, vZb; varying vec2 vUv; varying vec4 vAir; varying float vTun; uniform vec2 uTun;
#ifdef CANYON
attribute vec2 along; varying vec2 vT; flat varying vec3 vPat;
#endif
void main() { vUv = uv; vW = position; vN = normal; vec3 e = position - cameraPosition; float L = length(e); vAir = vec4(nightAir(e / L), exp(-L * .0024 * exp(-max(position.y - 30., 0.) * .0045))); float s = uv.x, tun = vTun = smoothstep(uTun.x - 12., uTun.x + 14., s) * smoothstep(uTun.y + 12., uTun.y - 14., s); vZa = mix(zoneA(s), tunCol((s - uTun.x) / (uTun.y - uTun.x)), tun); vZb = zoneB(s); 
#ifdef CANYON
 vT = along; int z = zoneI(s); vPat = z == 1 ? vec3(4.5, .74, .34) : z == 2 || z == 5 ? vec3(2.6, .20, .30) : z == 3 ? vec3(1e4, 1e4, .16) : z == 4 ? vec3(9., 1.35, .30) : z == 6 ? vec3(2.7, .30, .30) : vec3(9., 1.85, .20);
#endif
 gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
// 길에 그은 줄: 넷을 한꺼번에 (픽셀을 덮는 몫 lc: 가장자리 · 가운데 · 차로 · 박힌 빛) · 출발선 바둑무늬 · 24m마다 이음매. g: 잡음 (낡은 정도)
const LINES_GLSL = /* glsl */ `
vec4 lh = vec4(.07, .065, .065, .0375), lc = min(clamp((lh - abs(vec4(ad - uHalf + 2.02, d, ad - uHalf * .5 + .9, ad - uHalf + 1.64))) * i2.x + .5, 0., 1.), 2. * lh * i2.x);
line = max(max(lc.y, lc.z) * step(.55, fract(s / 11.)), lc.x) * (.62 + .38 * smoothstep(.25, .5, g)); ledOn = lc.w;
float sa = s > uLen * .5 ? s - uLen : s; if (abs(sa) < .75 && ad < uHalf - 1.8) line = mix(.04, 1., mod(floor(sa / .75 + 9.) + floor(d / .5625 + 40.), 2.));
joint = min(clamp((.05 - 24. * abs(fract((s + .05 * step(.5, fract(d * 4.))) / 24. + .5) - .5)) * i2.y + .5, 0., 1.), .10 * i2.y);`;
// 노면에 박힌 빛 토막: 앞으로 달려 나감
const LED_GLSL = '{ float on = ledOn * bar(s, 3.2, 1.1, fw.y), g = smoothstep(.32, .0, abs(fract(s * .0125 - uTime * .62) - .5)); led = mix(vZa, vZb, g * .6) * on * (.55 + 3.6 * g) * (1. - .5 * smoothstep(.6, 2., fw.y / 1.1)); }';
// BASE: 줄 없는 바탕만 (반 크기 판에 먼저 그림). 알파에는 줄에 닿을 빛의 밝기
const ROAD_FRAG = /* glsl */ `
${CITY_GLSL} ${WET_GLSL}
uniform float uHalf, uLen, uMid; varying vec2 vUv; varying vec3 vN, vZa, vZb; varying vec4 vAir; varying float vTun;
#ifdef CANYON
// 거울 화면이 없는 약한 기기 (v0.231): 길 양옆을 벽 둘이 선 골짜기로 보고, 비친 쪽이 벽의 어디에 닿는지 찾아 구역마다 찍어 둔 그림에서 읽음
//   → 예전엔 아주 먼 그림처럼 화면에 붙어 있었지만, 이제 지나가는 건물·네온 밑으로 빛줄기가 같이 지나감. 난간의 불빛은 그 자리에서 셈
uniform vec4 uCap; varying vec2 vT; flat varying vec3 vPat; // uCap: 찍은 자리의 길 방향 xz · 코스 자리 · 높이
vec3 canyon(vec3 R, float s, float d, float r, float tun) {
  float a = dot(R.xz, vT), b = dot(R.xz, vec2(vT.y, -vT.x)), e = b < 0. ? -1. : 1., i = 1. / max(abs(b), .015), t = (uHalf - .15 - e * d) * i, y = R.y * t, w = .09 + .075 * r * min(t, 16.);
  // 난간: 무늬 띠(높이 0.47m)와 밑의 가는 줄. 멀고 거칠수록 위아래로 길게
  float x = s + a * t, u = abs(fract(x / vPat.x) - .5) * vPat.x, f = w * .7 + .08, p = mix(smoothstep(vPat.y + f, vPat.y - f, u), min(vPat.y * 2. / vPat.x, 1.), smoothstep(.3, 1., f / vPat.x)), o = .5 / (w * w);
  vec3 c = vZa * (4.4 * p * vPat.z / (vPat.z + w * 2.) * exp(-(y - .47) * (y - .47) * o) + .11 / (.1 + w) * exp(-(y - .07) * (y - .07) * o));
  // 골짜기: 벽에 닿은 자리 → 찍은 자리에서 본 방향. 80m마다 되풀이 (이음매 둘레는 아주 흐리게 읽어 안 보이게)
  float g = (19. - e * d) * i, q = fract((s + a * g - uCap.z) / 80. + .5) - .5, j = smoothstep(60., 150., g); vec3 v = mix(vec3(q * 80., R.y * g - uCap.w, d + b * g) / (g + 6.), vec3(a, R.y, b), j);
  vec2 m = uCap.xy * v.x + vec2(uCap.y, -uCap.x) * v.z; float l = mix(1.3 + r * 2., 5., (1. - j) * smoothstep(.36, .5, abs(q))), z = .03 + .22 * r;
  vec3 k = .5 * uEnvK * (min(textureLod(uEnv, vec3(m.x, v.y + z, m.y), l).rgb, 7.) + min(textureLod(uEnv, vec3(m.x, v.y - z * .5, m.y), l).rgb, 7.));
  // 터널: 8m마다 두른 빛 고리와 벽 화면을 셈으로 (벽이나 천장에 닿은 자리)
  if (tun > .01) { float A = b * b * .0102 + R.y * R.y * .0121, D = d * b * .0102, h = (sqrt(max(D * D + A * (1. - d * d * .0102), 0.)) - D) / max(A, 1e-5), S = s + a * h, G = .22 + .055 * r * h, B = abs(fract((S + 4.) / 8. + .5) - .5) * 8., Y = R.y * h; k = mix(k, vZa * (.18 + .80 / (.35 + G) * exp(-B * B / (2. * G * G)) + .40 * smoothstep(1., 2.4, Y) * smoothstep(8.5, 5., Y) * (.6 + .4 * sin(S * .42))), tun); }
  return c + k * smoothstep(.55, 1.1, y);
}
#endif
void main() {
  vec3 V = vW - cameraPosition, N = normalize(vN); float L = length(V); V /= L;
  float d = vUv.y - uMid, s = vUv.x, ad = abs(d), tun = vTun, line = 0., joint = 0., ledOn = 0., sr = s / uLen; vec3 led = vec3(0.);
  // 잡음: a 넓은 얼룩, b 작은 얼룩 (둘 다 길 방향으로 길쭉하게), c 알갱이와 잔물결
  vec4 a = texture2D(uNoise, vec2(sr * 32., d * .047)), b = texture2D(uNoise, vec2(sr * 174., d * .19 + .3)), c = texture2D(uNoise, vW.xz * 1.9);
  // 물이 고이는 데: 길이 낮은 얼룩 · 바퀴가 눌러 놓은 두 줄 · 길 가장자리. 비가 오는 동안은 조금 더 넓음. 터널 안은 덜 젖음
  float rut = smoothstep(.50, .05, abs(abs(mod(ad, 3.4) - 1.7) - .8)), edge = smoothstep(uHalf - 3.1, uHalf - .9, ad), wet = smoothstep(.49, .66, a.r * .64 + b.r * .36 + .05 * rut + .12 * edge + .035 * uRain) * (1. - .5 * tun), r = mix(.58 + .30 * b.g, .12, wet);
#ifndef BASE
  { vec2 fw = fwidth(vec2(d, s)), i2 = 1. / max(fw, 1e-4); float g = c.a + b.g * .4; ${LINES_GLSL} ${LED_GLSL} }
  r = mix(r, .55, line * .6);
#endif
  vec2 n = (c.gb - .5) * mix(.050, .0, smoothstep(.0, .7, wet)) + (b.gb - .5) * mix(.014, .0070, wet);
  float g4 = 1. - clamp(-dot(V, N), 0., 1.); g4 *= g4; g4 *= g4; 
#ifdef CANYON
  if (uRain > .01 && wet > .04 && L < 34.) n += drops(vW.xz * 2.6, uTime) * .035 * uRain * wet * smoothstep(34., 6., L);
  vec3 R = reflect(V, normalize(N + vec3(n.x, 0., n.y))); R.y = max(R.y, .004); vec3 rf = canyon(R, s, d, r, tun);
#else
  vec3 rf = wetRefl(V, N, L, n, r, wet);
#endif
  float F = mix(.075 + .80 * g4, .05 + .90 * g4, wet) * mix(.40 + 1.2 * c.a, 1., max(wet, smoothstep(8., 40., L))) * (1. - .30 * joint); // (알갱이 하나하나에 빛이 걸려 줄기가 잘게 부서짐)
  // 아스팔트: 가로등·벽 LED·가게 불빛
  vec3 alb = mix(vec3(.042, .044, .052) * (.40 + 1.2 * c.a) * (.75 + .5 * b.r) * (1. - .15 * rut) * (1. - .45 * wet), vec3(.30, .31, .36), line);
  float ls = (fract((s - 14.) / 34. + .5) - .5) * 4., lamp = exp(-ls * ls) * (1. - tun);
  vec3 za = vZa, zb = vZb;
  vec3 E = za * mix(.16, .55, tun) + vec3(.10, .08, .22) + mix(vec3(.90, .86, 1.), zb, .35) * lamp * .55 + mix(za, vec3(1.), .3) * .8 * exp(-max(uHalf - ad, 0.) * .8) + glowAt(vW.xz).rgb * step(vW.y, 11.5) * step(9., vW.y) * .8 + lampPools(vW) * 4.;
  float sh = carShade(vW); vec3 col = alb * E * (1. - .6 * joint) * (1. - F) * sh + rf * F * mix(sh, 1., .35);
#ifdef BASE
  gl_FragColor = vec4(mix(vAir.rgb, clamp(col, 0., 40.), vAir.a), dot(E, vec3(.30, .55, .15)) * (1. - F) * sh * vAir.a);
#else
  gl_FragColor = vec4(mix(vAir.rgb, clamp(col + led, 0., 40.), vAir.a), 1.);
#endif
}`;
// 반 크기로 그려 둔 바탕(uRoad) 위에 줄과 빛 토막만 또렷하게. 줄이 없는 데(대부분)는 바탕만 베끼고 끝냄 (사용자 PC에서 1.6 → 0.7ms)
const TOP_FRAG = /* glsl */ `
${CITY_GLSL}
uniform sampler2D uRoad, uNoise; uniform vec2 uRes; uniform float uHalf, uLen, uTime; varying vec3 vW, vZa, vZb; varying vec2 vUv; varying vec4 vAir; varying float vTun;
void main() {
  float d = vUv.y - uHalf, s = vUv.x, ad = abs(d); vec2 fw = fwidth(vec2(d, s)), i2 = 1. / max(fw, 1e-4); vec4 h = textureLod(uRoad, gl_FragCoord.xy / uRes, 0.); vec3 col = h.rgb;
  if (fw.x < .045) col *= 1. + (textureLod(uNoise, vW.xz * 1.9, .5 * log2(fw.x * fw.y) + 8.4).a - .5) * 1.25 * smoothstep(.045, .008, fw.x); // 가까운 아스팔트의 알갱이 (반 크기 판에서는 뭉개져서 여기서 또렷하게)
  if (min(abs(ad - uHalf + 1.83) - .19, min(ad, abs(ad - uHalf * .5 + .9))) < .08 + fw.x || 24. * abs(fract(s / 24. + .5) - .5) < .1 + fw.y || s < .8 || s > uLen - .8) {
    float line, joint, ledOn, g = textureLod(uNoise, vW.xz * 1.9, .5 * log2(fw.x * fw.y) + 9.).a + .2; vec3 led; ${LINES_GLSL} ${LED_GLSL}
    // 줄에 닿는 빛의 색: 구역 색에, 가로등·헤드라이트가 더 비춘 만큼 희게
    vec3 T = vZa * mix(.16, .55, vTun) + vec3(.10, .08, .22); float l = dot(T, vec3(.30, .55, .15)); T = mix(T / l, vec3(1.05, .98, .88), clamp(1. - l * vAir.a / max(h.a, 1e-4), 0., 1.));
    col = col * (1. - .45 * joint) + vec3(.28, .29, .335) * T * line * h.a + led * vAir.a;
  }
  gl_FragColor = vec4(col, 1.);
}`;
// half: 바탕(비침·물웅덩이·불빛)은 반 크기로 먼저 그리고(userData.base를 js/env/cityview.js base가 그림) 화면에는 줄만 또렷하게 (v0.212: 길이 화면에서 가장 무거웠음 — 바탕은 원래 흐릿한 그림이라 반 크기여도 거의 같음)
// 노면 법선에 오르막 기울기를 넣음 (비침이 길을 따라 휘게): 앞뒤 3m의 높이로
function tilted(track, g) { const at = sampler(track), U = g.attributes.uv.array, N = g.attributes.normal.array, T = new Float32Array(U.length); for (let i = 0; i < U.length / 2; i++) { const s = U[i * 2], a = at(s - 3), b = at(s + 3), p = at(s), k = (b.z - a.z) / 6, l = Math.hypot(k, 1); N[i * 3] = (-p.tx * k) / l; N[i * 3 + 1] = 1 / l; N[i * 3 + 2] = (p.ty * k) / l; T[i * 2] = p.tx; T[i * 2 + 1] = -p.ty; } g.setAttribute('along', new THREE.BufferAttribute(T, 2)); return g; }
export function roadMesh(track, s0, s1, U, mirror = true, low = false, half = false) {
  const W = track.wallHalf, defines = { ...(mirror ? { MIRROR: 1 } : { CANYON: 1 }), ...(low && { LOW: 1 }) }, uni = { uAir: AIR, uHalf: { value: W + 0.3 }, uLen: { value: track.length }, uTun: U.uTun, uNoise: U.uNoise, uTime: U.uTime };
  const mesh = (w, D, uniforms, fragmentShader) => { const m = new THREE.Mesh(tilted(track, ribbon(track, s0, s1, [[-w, 0], [w, 0]])), new THREE.ShaderMaterial({ defines: D, uniforms: { ...uni, ...uniforms }, vertexShader: ROAD_VERT, fragmentShader, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 1; return m; };
  if (!half) return mesh(W + 0.3, defines, { ...wetUniforms(U), uCap: U.uCap, uMid: { value: W + 0.3 } }, ROAD_FRAG);
  const m = mesh(W + 0.3, {}, { uRoad: U.uRoad, uRes: U.uRes }, TOP_FRAG); m.userData.base = mesh(W + 1.2, { ...defines, BASE: 1 }, { ...wetUniforms(U), uCap: U.uCap, uMid: { value: W + 1.2 } }, ROAD_FRAG); return m; // (바탕은 옆으로 조금 넓게: 반 크기 판의 가장자리가 안 번지게)
}

// ---------- 난간벽·고가 상판·쇠: 부분 0 안쪽 면(LED 등) · 1 껍질 · 2 고가 밑 · 3 쇠 · 4 LED · 5 LED 둘째 색 ----------
const WALL_FRAG = /* glsl */ `
${CITY_GLSL}
uniform samplerCube uEnv; uniform sampler2D uNoise; uniform float uEnvK, uTime; uniform vec2 uTun;
varying vec3 vW, vN; varying vec2 vUv; varying float vPart;
${ZONE_GLSL}
// 난간 화면 띠의 무늬 (구역마다 다름): 켜진 몫, b 둘째 색 몫. 멀리서는 평균 밝기로 (자글거리지 않게)
float wallPat(int z, float s, float y, float aa, float px, out float b) {
  float p, av, sz, c, x; b = 0.;
  if (z == 1) { c = floor(s / 4.5); x = (fract(s / 4.5) - .5) * 4.5; float i = clamp(floor(x / .52 + .5), -1., 1.); b = step(.5, fract(c * .5 + .1)); av = .13; sz = .3; p = smoothstep(.14 + aa, .14 - aa, length(vec2(x - i * .52, y))); } // 등불 같은 점 셋씩
  else if (z == 2 || z == 5) { c = floor(s / 2.6); x = (fract(s / 2.6) - .5) * 2.6 + abs(y) * 1.15 - .15; b = .5 + .5 * sin(c * .7); av = .10; sz = .3; p = smoothstep(.15 + aa, .15 - aa, abs(x)) * smoothstep(.17 + aa, .17 - aa, abs(y)); float g = smoothstep(.4, .0, abs(fract(s * .0115 - uTime * .85) - .5)); p *= .35 + 1.5 * g; av *= .35 + 1.5 * g; } // 앞을 가리키는 꺾쇠
  else if (z == 3) { b = smoothstep(.12, .0, abs(fract(s * .008 - uTime * .4) - .5)); av = .28 * (.6 + 1.8 * b); sz = 9.; p = smoothstep(.055 + aa, .055 - aa, abs(y)) * step(.03, fract(s / 24.)) * (.6 + 1.8 * b); } // 길게 이어진 줄에 지나가는 빛
  else if (z == 4) { x = (fract(s / 9.) - .5) * 9. - y * .9; float i = clamp(floor(x / .60 + .5), -2., 2.); b = step(1.5, abs(i)); av = .13; sz = .25; p = smoothstep(.12 + aa, .12 - aa, abs(x - i * .60)) * smoothstep(.17 + aa, .17 - aa, abs(y)); } // 비스듬한 막대 다섯씩
  else if (z == 6) { c = floor(s / 2.7); x = (fract(s / 2.7) - .5) * 2.7; b = step(.5, fract(c * .5 + .1)); av = .12; sz = .5; p = smoothstep(aa, -aa, abs(x) * .36 + abs(y) - .165); } // 잎 같은 마름모
  else { c = floor(s / 9.); x = (fract(s / 9.) - .5) * 9.; b = step(.5, fract(c * .5 + .1)); av = .16; sz = 2.; p = smoothstep(.085 + aa, .085 - aa, length(vec2(max(abs(x) - 1.75, 0.), y))); } // 알약 모양 등
  return mix(p, av, smoothstep(sz * .8, sz * 3., px));
}
vec3 envAt(vec3 r, float l) { return min(textureLod(uEnv, r, l).rgb, 7.) * uEnvK; }
void main() {
  vec3 V = normalize(vW - cameraPosition), N = normalize(vN); if (dot(N, V) > 0.) N = -N; vec3 R = reflect(V, N); vec2 fw = fwidth(vUv);
  float s = vUv.x, h = vUv.y, nz = texture2D(uNoise, vec2(s, h + vW.y) * .19).r, cs = max(-dot(V, N), 0.); int k = int(vPart + .5); vec3 col, amb = envAt(N, 6.) * 1.35 + vec3(.012, .013, .034), za = zoneA(s), zb = zoneB(s); if (s > uTun.x && s < uTun.y) { za = tunCol((s - uTun.x) / (uTun.y - uTun.x)); zb = mix(za, vec3(1.), .6); }
  if (k == 3) col = vec3(.012, .013, .022) + envAt(R, 2.2) * mix(.50, 1., powp(1. - cs, 5.));
  else if (k > 3) { vec3 c = k == 4 ? za : zb; col = mix(c, vec3(1.), .12) * (5. + 4. * smoothstep(.12, 0., abs(fract(s * .013 - uTime * .22) - .5))); }
  else {
    float F = .045 + .7 * powp(1. - cs, 5.); vec3 alb = vec3(.115, .120, .150) * (.72 + .5 * nz), E = amb;
    if (k == 0) { // 안쪽 면: 어두운 화면 띠 안에 구역마다 다른 무늬, 콘크리트에 번진 빛. 밑에는 가는 빛 줄
      float y = h - .47, aa = max(fw.x, fw.y) * .7 + .004, b, p = wallPat(zoneI(s), s, y, aa, fw.x, b); vec3 lc = mix(za, zb, b);
      E += mix(za, zb, .3) * 1.1 * exp(-max(abs(y) - .2, 0.) * 7.) + za * .9 * exp(-h * 9.); alb *= 1. - .6 * bar(s, 4., .045, fw.x);
      col = alb * E + envAt(R, 4.) * F * .7; col = mix(col, vec3(.006, .007, .012) + envAt(R, 3.) * F * .5 + lc * .05, smoothstep(.205 + aa, .205 - aa, abs(y))); col += mix(lc, vec3(1.), .10) * 4.6 * p + za * 3.6 * bar(h - .07, 50., .035, fw.y);
    } else if (k == 1) { alb *= 1. - .6 * bar(s, 4., .045, fw.x); col = alb * 1.6 * E + envAt(R, 3.2) * F; }
    else { // 고가 밑: 갈비뼈와 빛 줄
      float rib = bar(s, 6., .55, fw.x); alb *= mix(.9, 2.2, rib) * (1. - .5 * bar(h, 1.1, .05, fw.y)); col = alb * (E + za * .5 * exp(-abs(h - 1.1) * 1.6)) + envAt(R, 4.) * F * .6; col += mix(za, vec3(1.), .08) * 4.5 * bar(h - 1.1, 50., .11, fw.y) * (1. - rib); }
  }
  gl_FragColor = vec4(cityFog(col, vW), 1.);
}`;
const WALL_VERT = 'attribute float part; varying vec3 vW, vN; varying vec2 vUv; varying float vPart; void main() { vUv = uv; vPart = part; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
export const wallMaterial = (U) => new THREE.ShaderMaterial({ uniforms: { uAir: AIR, uEnv: U.uEnv, uEnvK: U.uEnvK, uNoise: U.uNoise, uTime: U.uTime, uTun: U.uTun }, vertexShader: WALL_VERT, fragmentShader: WALL_FRAG, side: THREE.DoubleSide });

const tubeProf = (d, z, r, part = 3, n = 6) => Array.from({ length: n + 1 }, (_, i) => [d + r * Math.cos((i / n) * Math.PI * 2), z + r * Math.sin((i / n) * Math.PI * 2), part]);
// 상판: 새 날개처럼 얇아지는 단면 (half: 반폭, 두께 t)
export const deckProf = (w, t = 2.1) => { const R = [[w, 0.02, 1], [w + 0.14, -0.12, 1], [w + 0.16, -0.32, 1], [w + 0.04, -0.52, 2], [w - 0.9, -0.42 * t, 2], [w - 2.4, -0.66 * t, 2], [w * 0.34, -0.95 * t, 2], [0, -t, 2]]; return [...R, ...R.slice(0, -1).reverse().map(([x, z], i, A) => [-x, z, i >= A.length - 3 ? 1 : 2])]; };

// ---------- 난간: 4m 판마다 휜 벽 + 손잡이 관 둘 + 기둥 (물리는 js/rails.js, 부서지는 짜임은 js/env/railview.js와 같음) ----------
const BARRIER = [[0.02, 0, 0], [0.045, 0.12, 0], [0.09, 0.3, 0], [0.15, 0.5, 0], [0.19, 0.68, 0], [0.2, 0.8, 1], [0.235, 0.895, 1], [0.31, 0.925, 1], [0.385, 0.89, 1], [0.44, 0.7, 1], [0.49, 0.36, 1], [0.5, -0.02, 1]];
export class CityRail {
  constructor(track, U, rails = null, { s0 = 0, s1 = track.length, fine = true, chunk = 24 } = {}) {
    this.track = track; this.rails = rails; this.W = track.wallHalf; this.n = rails ? rails.n : Math.round(track.length / 4); this.len = track.length / this.n; this.group = new THREE.Group(); this.mat = wallMaterial(U); this.debris = []; this.at = sampler(track);
    this.rows = fine ? 4 : 2; this.S = [...section(BARRIER), ...section(tubeProf(0.33, 1.2, 0.026, 3, fine ? 5 : 3)), ...section(tubeProf(0.36, 1.46, 0.045, 3, fine ? 6 : 4))]; const R = this.rows, k0 = Math.max(0, Math.floor(s0 / this.len)), k1 = Math.min(this.n, Math.ceil(s1 / this.len)); this.F = new Float32Array(this.n * R * 5);
    for (let k = 0; k < this.n; k++) for (let j = 0; j < R; j++) { const p = this.at((k + j / (R - 1)) * this.len); this.F.set([p.x, p.y, p.z, -p.ty, p.tx], (k * R + j) * 5); }
    this.nv = this.S.length * 2 * R + 16; const uv = [], part = [], ix = []; this.uv0 = uv; this.ix = ix; // 판 하나의 점 순서: 단면 조각마다 R줄 × 2, 그 뒤 기둥 두 개
    this.S.forEach(([a, b, p], q) => { const o = q * 2 * R; for (let j = 0; j < R; j++) for (const e of [a, b]) { uv.push([j / (R - 1), e[4]]); part.push(p); } for (let j = 0; j < R - 1; j++) { const v = o + j * 2; ix.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); } });
    for (let h = 0; h < 2; h++) { const o = uv.length; for (let i = 0; i < 8; i++) { uv.push([0.25 + h * 0.5, 0]); part.push(3); } for (const [a, b] of [[0, 1], [2, 3]]) for (let j = 0; j < 1; j++) ix.push(o + a, o + b, o + a + 4, o + a + 4, o + b, o + b + 4); }
    // 멀리서와 길 거울에서 쓰는 간단한 짜임 (v0.212, 같은 점을 같이 씀): 벽은 안쪽·윗·바깥 세 면, 손잡이 관은 세모, 가운데 줄과 기둥은 뺌 → 판 하나에 삼각형 140개 대신 18개
    const nt = [fine ? 5 : 3, fine ? 6 : 4], run3 = (o, n) => [0, 1, 2].map((k) => [o + Math.floor((k * n) / 3), o + Math.floor(((k + 1) * n) / 3) - 1]), B = BARRIER.length - 1; this.fx = [];
    for (const [q0, q1] of [[0, 4], [5, 8], [9, B - 1], ...run3(B, nt[0]), ...run3(B + nt[0], nt[1])]) { const a = q0 * 2 * R, b = q1 * 2 * R + 1, c = a + (R - 1) * 2, d = b + (R - 1) * 2; this.fx.push(a, b, c, c, b, d); }
    this.part0 = part; this.beams = []; for (let k = k0; k < k1; k += chunk) this.beams.push(this._chunk(k, Math.min(k1, k + chunk)));
  }
  _chunk(k0, k1) {
    const np = k1 - k0, nv = this.nv, tot = np * 2 * nv, P = new Float32Array(tot * 3), N = new Float32Array(tot * 3), U = new Float32Array(tot * 2), K = new Float32Array(tot), I = new Uint32Array(np * 2 * this.ix.length), J = new Uint32Array(np * 2 * this.fx.length), g = new THREE.BufferGeometry(), ch = { k0, k1, np, g };
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('part', new THREE.BufferAttribute(K, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
    for (const side of [0, 1]) for (let k = k0; k < k1; k++) { const o = (side * np + k - k0) * nv; for (let v = 0; v < nv; v++) { U[(o + v) * 2] = (k + this.uv0[v][0]) * this.len; U[(o + v) * 2 + 1] = this.uv0[v][1]; K[o + v] = this.part0[v]; } this.ix.forEach((x, i) => { I[(side * np + k - k0) * this.ix.length + i] = o + x; }); this.fx.forEach((x, i) => { J[(side * np + k - k0) * this.fx.length + i] = o + x; }); this._panel(ch, side, k); }
    g.computeBoundingSphere(); g.boundingSphere.radius += 1.5; const f = (ch.far = new THREE.BufferGeometry()); for (const n in g.attributes) f.setAttribute(n, g.attributes[n]); f.setIndex(new THREE.BufferAttribute(J, 1)); f.boundingSphere = g.boundingSphere; ch.mesh = new THREE.Mesh(g, this.mat); ch.mesh.receiveShadow = false; this.group.add(ch.mesh); return ch;
  }
  // 판 k의 점과 법선. 뚫린 판은 한 점으로 모음. out·at: 날아가는 조각용
  _panel(ch, side, k, out = ch.g.attributes.position.array, nor = ch.g.attributes.normal.array, o = (side * ch.np + k - ch.k0) * this.nv, whole = false) {
    const R = this.rows, sg = side ? -1 : 1, F = this.F, r = this.rails, gone = !whole && r && r.broken[side][k]; let v = o * 3;
    const put = (j, d, z, nd, nz) => { const f = (k * R + j) * 5, e = gone || !r ? 0 : r.offsetAt(side, (k + j / (R - 1)) * this.len), D = sg * (this.W + d + e); if (gone) { out[v] = F[f]; out[v + 1] = F[f + 2] - 3; out[v + 2] = -F[f + 1]; } else { out[v] = F[f] + F[f + 3] * D; out[v + 1] = F[f + 2] + z - e * 0.2; out[v + 2] = -(F[f + 1] + F[f + 4] * D); } nor[v] = F[f + 3] * sg * nd; nor[v + 1] = nz; nor[v + 2] = -F[f + 4] * sg * nd; v += 3; };
    for (const [a, b] of this.S) for (let j = 0; j < R; j++) for (const e of [a, b]) put(j, e[0], e[1], e[2], e[3]);
    for (let h = 0; h < 2; h++) { const j = h ? R - 1 : 0, f = (k * R + j) * 5, tx = F[f + 4], ty = -F[f + 3]; for (const z of [0.9, 1.44]) for (const [dt, dd, nd] of [[-0.035, 0, 0], [0.035, 0, 0], [0, -0.05, 1], [0, 0.06, 1]]) { const w = v; put(j, 0.31 + (z > 1 ? 0.04 : 0) + dd, z, nd, 0); if (!gone) { out[w] += tx * dt; out[w + 2] -= ty * dt; } if (!nd) { nor[w] = F[f + 3]; nor[w + 2] = -F[f + 4]; } else { nor[w] = tx; nor[w + 2] = -ty; } } }
  }
  _of(k) { return this.beams.find((b) => k >= b.k0 && k < b.k1); }
  apply(e) {
    if (!this.rails) return; const set = new Set();
    if (e.t === 'reset') { for (const b of this.beams) { for (const side of [0, 1]) for (let k = b.k0; k < b.k1; k++) this._panel(b, side, k); set.add(b); for (const n of ['position', 'normal']) b.g.attributes[n].clearUpdateRanges(); } for (const d of this.debris) { this.group.remove(d.m); d.m.geometry.dispose(); } this.debris.length = 0; }
    else { if (e.t === 'break') this._fly(e); for (let j = e.k - 2; j <= e.k + 2; j++) { const q = this.rails.wrap(j), b = this._of(q); if (b) { this._panel(b, e.side, q); set.add(b); for (const n of ['position', 'normal']) b.g.attributes[n].addUpdateRange((e.side * b.np + q - b.k0) * this.nv * 3, this.nv * 3); } } } // (바뀐 판 다섯 장만 다시 올림 — 예전엔 덩이째)
    for (const b of set) { b.g.attributes.position.needsUpdate = true; b.g.attributes.normal.needsUpdate = true; }
  }
  cull() { /* 덩어리는 화면 밖이면 저절로 안 그려짐 */ }
  // 카메라(세상 좌표)에서 60m 안쪽만 자세한 짜임으로. cam이 없으면 다 간단하게 (길 거울)
  lod(cam) { for (const b of this.beams) { const q = b.g.boundingSphere, k = cam ? q.center.distanceTo(cam) - q.radius : 99, on = k < (b.near ? 66 : 60); if (cam) b.near = on; b.mesh.geometry = on ? b.g : b.far; } }
  _fly(e) {
    const nv = this.nv, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3); this._panel(null, e.side, e.k, P, N, 0, true); const c = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) { c.x += P[i]; c.y += P[i + 1]; c.z += P[i + 2]; } c.multiplyScalar(3 / P.length);
    const sg = e.side ? -1 : 1, f = e.k * this.rows * 5, ox = this.F[f + 3] * sg, oz = -this.F[f + 4] * sg, U = new Float32Array(nv * 2), K = new Float32Array(this.part0); for (let v = 0; v < nv; v++) { const b = Math.sin(Math.PI * this.uv0[v][0]) * 0.5; P[v * 3] += ox * b - c.x; P[v * 3 + 1] -= c.y; P[v * 3 + 2] += oz * b - c.z; U[v * 2] = (e.k + this.uv0[v][0]) * this.len; U[v * 2 + 1] = this.uv0[v][1]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('part', new THREE.BufferAttribute(K, 1)); g.setIndex(this.ix);
    const m = new THREE.Mesh(g, this.mat); m.position.copy(c); this.group.add(m); const r = (a) => (Math.sin(e.k * 12.9898 + a * 78.233) * 43758.5453) % 1;
    this.debris.push({ m, rest: false, v: new THREE.Vector3((e.vx || 0) * 0.4 + ox * 2, 2.5 + Math.abs(r(1)) * 2, -(e.vy || 0) * 0.4 + oz * 2), w: new THREE.Vector3(r(2) * 5, r(3) * 7, r(4) * 5) });
  }
  update(dt, groundAt) {
    for (const d of this.debris) { if (d.rest) continue; const p = d.m.position; d.v.y -= 9.81 * dt; p.addScaledVector(d.v, dt); d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt; const g = groundAt ? groundAt(p.x, -p.z) : -1e9;
      if (p.y < g + 0.35) { p.y = g + 0.35; d.v.y = d.v.y < -2 ? d.v.y * -0.3 : 0; const f = Math.exp(-dt * 4); d.v.x *= f; d.v.z *= f; d.w.multiplyScalar(f); if (d.v.lengthSq() < 0.05 && d.w.lengthSq() < 0.05) d.rest = true; } }
  }
}

// 거울 카메라: 점 p·법선 n 평면에 비친 화면 (three Reflector와 같은 계산, 길 기울기에 맞게 평면을 매 장 받음)
//   번진 그림 둘 (v0.231): 거울 화면을 줄여 가며 세로로 고르게 번짐 — A 짧은 빛줄기(물이 얇은 데) · B 긴 빛줄기(젖은 아스팔트). 반 → 4분의 1 → 8분의 1 높이라 거의 공짜
const QV = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', CAP = 'min(textureLod(tIn, u, 0.), vec4(9., 9., 9., 1.))';
const HALVE = `uniform sampler2D tIn; uniform vec2 uS; varying vec2 vUv; vec4 f(vec2 u) { return ${CAP}; } void main() { gl_FragColor = .25 * (f(vUv + uS) + f(vUv - uS) + f(vUv + vec2(uS.x, -uS.y)) + f(vUv + vec2(-uS.x, uS.y))); }`;
const SMEAR = (n) => `uniform sampler2D tIn; uniform vec2 uS; varying vec2 vUv; void main() { vec4 c = vec4(0.); float W = 0.; for (int i = -${n}; i <= ${n}; i++) { float f = float(i) / ${n}., w = exp(-2.6 * f * f); vec2 u = vUv + vec2((i & 1) == 0 ? uS.x : -uS.x, uS.y * f); c += w * textureLod(tIn, u, 0.); W += w; } gl_FragColor = c / W; }`;
export class Mirror {
  constructor(U, far = 0.2) { this.U = U; this.cam = new THREE.PerspectiveCamera(); this.cam.zoom = far; // (zoom은 THREE.LOD가 거리를 1/zoom배로 치게 함: 흐리게 비치는 탈것은 간단한 모양으로)
    const rt = (depthBuffer) => new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer }), pass = (fragmentShader, src, x, y) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tIn: { value: src.texture }, uS: { value: new THREE.Vector2(x, y) } }, vertexShader: QV, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }));
    this.rt = rt(true); this.s = rt(false); this.h = rt(false); this.a = rt(false); this.b = rt(false); this.steps = [[pass(HALVE, this.rt, 0, 0), this.s], [pass(HALVE, this.s, 0, 0), this.h], [pass(SMEAR(4), this.h, 0.0012, 0.06), this.a], [pass(SMEAR(6), this.a, 0.003, 0.19), this.b]];
    U.uRefl.value = this.s.texture; U.uSm1.value = this.a.texture; U.uSm2.value = this.b.texture; }
  setSize(w, h) { const m = (x, k) => Math.max(4, Math.ceil(x / k)); this.rt.setSize(m(w, 1), m(h, 1)); this.s.setSize(m(w, 1), m(h, 1)); this.h.setSize(m(w, 2), m(h, 2)); this.a.setSize(m(w, 2), m(h, 4)); this.b.setSize(m(w, 4), m(h, 8)); for (const [i, k] of [[0, 0.5], [1, 1]]) this.steps[i][0].material.uniforms.uS.value.set(k / this.rt.width, k / this.rt.height); }
  smear(renderer) { for (const [q, to] of this.steps) { renderer.setRenderTarget(to); q.render(renderer); } }
  render(renderer, scene, camera, p, n) {
    const V = THREE.Vector3, cp = new V().setFromMatrixPosition(camera.matrixWorld), rot = new THREE.Matrix4().extractRotation(camera.matrixWorld), c = this.cam;
    const flip = (q) => q.clone().addScaledVector(n, -2 * (q.dot(n) - p.dot(n))), look = new V(0, 0, -1).applyMatrix4(rot).add(cp);
    c.position.copy(flip(cp)); c.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); c.lookAt(flip(look)); c.far = camera.far; c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    this.U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // 평면 밑은 잘라 냄
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p).applyMatrix4(c.matrixWorldInverse), k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); k.multiplyScalar(2 / k.dot(q));
    e[2] = k.x; e[6] = k.y; e[10] = k.z + 1 - 0.003; e[14] = k.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.U.uReflP.value.set(n.x, n.y, n.z, n.dot(p)); const was = renderer.getRenderTarget(); const al = renderer.getClearAlpha(); renderer.setClearAlpha(0); renderer.setRenderTarget(this.rt); renderer.clear(); const px = this.U.uPxH.value; this.U.uPxH.value = this.rt.height; renderer.render(scene, c); this.U.uPxH.value = px; this.smear(renderer); renderer.setRenderTarget(was); renderer.setClearAlpha(al);
  }
}
