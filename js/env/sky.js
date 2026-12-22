// 하늘: 대기 산란 표(투과율·다중 산란·하늘)를 구워 두고, 하늘 돔에서 해·구름과 함께 그림.
// 같은 하늘을 큐브맵으로도 찍어서 바다 반사·조명(IBL)에 씀
import * as THREE from 'three';
import { ATMO_GLSL, ATMO_LUT_GLSL, LUT } from './atmo.js';
import { PMREMGenerator } from '../../vendor/addons/extras/PMREMGenerator.js';
import { bake } from '../warm.js';

// 값 노이즈 (바다·모래 같은 데서 씀)
export const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0)), c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = m * p + vec2(3.1, 1.7); a *= 0.5; }
  return s;
}
`;

// 방향 → 하늘 표 좌표. 가로 = 해와의 방위 차이(해 근처 촘촘), 세로 = 고도(지평선 근처 촘촘)
// 쓰는 셰이더에 uniform vec3 uSunDir 이 먼저 있어야 함
export const SKYLUT_GLSL = /* glsl */ `
uniform sampler2D uSkyLut;
const float S_VW = ${LUT.vW.toFixed(1)}, S_VH = ${LUT.vH.toFixed(1)};
vec2 skyUv(vec3 d) {
  float ld = length(d.xz), ls = length(uSunDir.xz);
  float ca = (ld > 1e-5 && ls > 1e-5) ? dot(d.xz, uSunDir.xz) / (ld * ls) : 1.0;
  float u = sqrt(acos(clamp(ca, -1.0, 1.0)) / 3.14159265);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float v = 0.5 + 0.5 * sign(el) * sqrt(abs(el) / 1.5707963);
  return vec2(0.5 / S_VW + u * (1.0 - 1.0 / S_VW), 0.5 / S_VH + v * (1.0 - 1.0 / S_VH));
}
vec3 skyLut(vec3 d) { return texture2D(uSkyLut, skyUv(d)).rgb; }
`;

const FULL_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// 1) 투과율 표: (고도, 방향) → 대기 끝까지 남는 빛
const TRANS_FRAG = /* glsl */ `
${ATMO_GLSL}
varying vec2 vUv;
void main() {
  float xmu = (vUv.x - 0.5 / A_TW) / (1.0 - 1.0 / A_TW);
  float xr = (vUv.y - 0.5 / A_TH) / (1.0 - 1.0 / A_TH);
  float rho = A_H * xr;
  float r = sqrt(rho * rho + A_RE * A_RE);
  float dmin = A_RA - r, dmax = rho + A_H;
  float d = dmin + xmu * (dmax - dmin);
  float mu = d < 1.0 ? 1.0 : clamp((A_H * A_H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);
  vec3 od = vec3(0.0);
  const int N = 48;
  for (int i = 0; i < N; i++) {
    float t0 = d * pow(float(i) / float(N), 2.0), t1 = d * pow(float(i + 1) / float(N), 2.0), t = 0.5 * (t0 + t1);
    od += aExt(sqrt(t * t + 2.0 * r * mu * t + r * r) - A_RE) * (t1 - t0);
  }
  gl_FragColor = vec4(exp(-od), 1.0);
}`;

// 2) 다중 산란 표 (Hillaire 2020): (해 높이, 고도) → 여러 번 튄 빛
const MS_FRAG = /* glsl */ `
${ATMO_GLSL}
uniform sampler2D uTrans;
varying vec2 vUv;
vec3 aSunT(float r, float muS) {
  float muHor = -sqrt(max(0.0, (r - A_RE) * (r + A_RE))) / r;
  float vis = smoothstep(muHor - A_SUNR, muHor + A_SUNR, muS);
  if (vis <= 0.0) return vec3(0.0);
  return texture2D(uTrans, aTransUv(r, max(muS, muHor))).rgb * vis;
}
void main() {
  float x = (vUv.x - 0.5 / A_MSN) / (1.0 - 1.0 / A_MSN), y = (vUv.y - 0.5 / A_MSN) / (1.0 - 1.0 / A_MSN);
  float muS = x * 2.0 - 1.0;
  float r = A_RE + max(y * y * (A_RA - A_RE), 5.0);
  vec3 s = vec3(sqrt(max(0.0, 1.0 - muS * muS)), muS, 0.0);
  vec3 ro = vec3(0.0, r, 0.0);
  vec3 L2 = vec3(0.0), F = vec3(0.0);
  for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) {
    float ct = 1.0 - 2.0 * (float(j) + 0.5) / 8.0, st = sqrt(1.0 - ct * ct), ph = 6.2831853 * (float(i) + 0.5) / 8.0;
    vec3 rd = vec3(st * cos(ph), ct, st * sin(ph));
    vec2 gG = aRaySphere(r, ct, A_RE), gA = aRaySphere(r, ct, A_RA);
    bool hitG = gG.x > 0.0;
    float tmax = hitG ? gG.x : gA.y;
    vec3 T = vec3(1.0), L = vec3(0.0), f = vec3(0.0);
    float tPrev = 0.0;
    const int N = 24;
    for (int k = 0; k < N; k++) {
      float tNew = tmax * (float(k) + 1.0) / float(N), dt = tNew - tPrev, t = tPrev + 0.5 * dt;
      tPrev = tNew;
      vec3 p = ro + rd * t;
      float rp = length(p), hp = rp - A_RE;
      vec3 sca = A_BR * aDensR(hp) + vec3(A_BMS * aDensM(hp)), ext = aExt(hp);
      vec3 segT = exp(-ext * dt);
      vec3 sInt = sca * (1.0 - segT) / max(ext, vec3(1e-12));
      L += T * sInt * aSunT(rp, dot(p, s) / rp) / (4.0 * A_PI);
      f += T * sInt;
      T *= segT;
    }
    if (hitG) {
      vec3 n = normalize(ro + rd * tmax);
      float nl = max(dot(n, s), 0.0);
      L += T * aSunT(A_RE, dot(n, s)) * nl * A_GALB / A_PI;
    }
    L2 += L / 64.0;
    F += f / 64.0;
  }
  gl_FragColor = vec4(L2 / (1.0 - F), 1.0);
}`;

// 3) 하늘 표: 지금 해 위치·카메라 높이에서 모든 방향의 하늘빛 (steps: 걸음 수, 품질에 따라)
const viewFrag = (steps) => /* glsl */ `
${ATMO_GLSL}
${ATMO_LUT_GLSL}
uniform vec3 uSunDir;
uniform float uCamH;
varying vec2 vUv;
const float S_VW = ${LUT.vW.toFixed(1)}, S_VH = ${LUT.vH.toFixed(1)};
void main() {
  float u = (vUv.x - 0.5 / S_VW) / (1.0 - 1.0 / S_VW), v = (vUv.y - 0.5 / S_VH) / (1.0 - 1.0 / S_VH);
  float az = u * u * A_PI;
  float sv = v * 2.0 - 1.0, el = sign(sv) * sv * sv * 0.5 * A_PI;
  float a = atan(uSunDir.x, -uSunDir.z) + az;
  vec3 d = vec3(sin(a) * cos(el), sin(el), -cos(a) * cos(el));
  vec3 T;
  vec3 L = aMarch(vec3(0.0, A_RE + uCamH, 0.0), d, uSunDir, 1e9, ${steps}, T);
  gl_FragColor = vec4(L, 1.0);
}`;

// 4) 밝기 표: 해 높이별 바닥 조도 (하늘빛 + 직사광). 노출 맞추기용, 처음 한 번만
export const ILLUM = { n: 64, el0: -12, el1: 36 };
// 위 셈(ILLUM_FRAG)을 한 번 돌려 적어 둔 값: 켤 때마다 그래픽 카드에서 읽어 오느라 멈추지 않게 (하늘 셈을 바꾸면 measureIllum()으로 다시)
const ILLUM_E = [1.688e-6, 2.99e-6, 4.913e-6, 8.952e-6, 4.612e-5, 0.0001366, 0.0002786, 0.0005594, 0.001201, 0.003653, 0.008697, 0.01709, 0.03095, 0.05244, 0.08744, 0.134, 0.1893, 0.2655, 0.366, 0.4918, 0.6406, 0.8103, 0.998, 1.201, 1.415, 1.639, 1.873, 2.113, 2.36, 2.611, 2.866, 3.124, 3.385, 3.648, 3.913, 4.177, 4.443, 4.709, 4.976, 5.243, 5.509, 5.776, 6.042, 6.31, 6.576, 6.841, 7.103, 7.367, 7.627, 7.889, 8.149, 8.406, 8.665, 8.92, 9.173, 9.427, 9.678, 9.925, 10.17, 10.42, 10.66, 10.9, 11.14, 11.38];
const ILLUM_FRAG = /* glsl */ `
${ATMO_GLSL}
${ATMO_LUT_GLSL}
varying vec2 vUv;
void main() {
  float el = radians(mix(${ILLUM.el0.toFixed(1)}, ${ILLUM.el1.toFixed(1)}, (gl_FragCoord.x - 0.5) / ${(ILLUM.n - 1).toFixed(1)}));
  vec3 s = vec3(cos(el), sin(el), 0.0);
  vec3 ro = vec3(0.0, A_RE + 20.0, 0.0);
  vec3 E = vec3(0.0);
  for (int i = 0; i < 16; i++) for (int j = 0; j < 8; j++) {
    float ct = sqrt(1.0 - (float(j) + 0.5) / 8.0), st = sqrt(1.0 - ct * ct), ph = 6.2831853 * (float(i) + 0.5) / 16.0;
    vec3 T;
    E += aMarch(ro, vec3(st * cos(ph), ct, st * sin(ph)), s, 1e9, 20, T);
  }
  E *= A_PI / 128.0;
  E += A_SUN * aSunT(A_RE + 20.0, s.y) * max(s.y, 0.0);
  float y = dot(E, vec3(0.2126, 0.7152, 0.0722));
  float x = clamp((log2(max(y, 1e-9)) + 24.0) / 32.0, 0.0, 1.0) * 255.0;
  gl_FragColor = vec4(floor(x) / 255.0, fract(x), 0.0, 1.0);
}`;

// 5) 구름 무늬 (이어 붙여도 티 안 나는 512×512): R 큰 덩어리, G 중간, B 몽글몽글 세포, A 잔무늬
const NOISE_FRAG = /* glsl */ `
varying vec2 vUv;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 grad(vec2 i, float P, float seed) { float a = hash12(mod(i, P) + seed) * 6.2831853; return vec2(cos(a), sin(a)); }
float gnoise(vec2 p, float P, float seed) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(grad(i, P, seed), f), b = dot(grad(i + vec2(1.0, 0.0), P, seed), f - vec2(1.0, 0.0));
  float c = dot(grad(i + vec2(0.0, 1.0), P, seed), f - vec2(0.0, 1.0)), d = dot(grad(i + vec2(1.0, 1.0), P, seed), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbmP(vec2 uv, float P, int oct, float seed) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 7; i++) {
    if (i >= oct) break;
    s += a * gnoise(uv * P, P, seed + float(i) * 7.13); n += a; P *= 2.0; a *= 0.5;
  }
  return 0.5 + 0.75 * s / n;
}
float worleyP(vec2 p, float P, float seed) {
  vec2 i = floor(p), f = fract(p);
  float d = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, P);
    vec2 o = vec2(hash12(c + seed), hash12(c + seed + 17.7));
    d = min(d, length(g + o - f));
  }
  return d;
}
void main() {
  vec2 uv = vUv;
  float r = fbmP(uv, 4.0, 7, 0.0);
  float g = fbmP(uv, 8.0, 6, 31.0);
  float b = (1.0 - worleyP(uv * 10.0, 10.0, 5.0)) * 0.55 + (1.0 - worleyP(uv * 22.0, 22.0, 9.0)) * 0.3 + fbmP(uv, 32.0, 3, 50.0) * 0.15;
  float a = fbmP(uv, 24.0, 4, 77.0);
  gl_FragColor = vec4(clamp(vec4(r, g, b, a), 0.0, 1.0));
}`;

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const DOME_FRAG = /* glsl */ `
${ATMO_GLSL}
${ATMO_LUT_GLSL}
uniform vec3 uSunDir, uSunDisk, uCamPos, uGroundE, uGround;
${SKYLUT_GLSL}
uniform sampler2D uNoise;
uniform float uSunR, uTime, uLow, uHigh, uEnv, uLit;
uniform vec2 uWind;
varying vec3 vDir;
const float LOW_H = 2400.0, LOW_T = 500.0, HIGH_H = 8500.0;

float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * A_PI * pow(1.0 + g2 - 2.0 * g * mu, 1.5)); }

// 낮은 구름 (높이 2.4km): 덩어리진 고적운·층적운. q는 km, x축 = 바람 방향
float lowDensity(vec2 q) {
  vec4 n1 = texture2D(uNoise, q * 0.022);
  vec2 w = (n1.ga - 0.5) * 0.5;
  vec4 n2 = texture2D(uNoise, q * 0.085 + w);
  vec4 n3 = texture2D(uNoise, q * 0.31 + w * 1.7);
  float cover = n1.r * 0.62 + n2.r * 0.38;
  float puffs = n2.b * 0.55 + n3.b * 0.45;
  float d = cover + (puffs - 0.55) * 0.32 + (n3.a - 0.5) * 0.06;
  return smoothstep(uLow, uLow + 0.16, d);
}
// 높은 새털구름 (8.5km): 바람 방향으로 길게
float highDensity(vec2 q) {
  vec2 p = vec2(q.x * 0.3, q.y);
  vec4 n1 = texture2D(uNoise, p * 0.012 + vec2(0.37, 0.61));
  vec4 n2 = texture2D(uNoise, p * 0.05 + (n1.gr - 0.5) * 0.25);
  float d = n1.r * 0.5 + n2.g * 0.5;
  return smoothstep(uHigh, uHigh + 0.22, d) * (0.35 + 0.65 * n2.a);
}

// 카메라에서 거리 t까지 공기 투과율 (높이에 따라 옅어짐을 반영해서 적분)
vec3 apTrans(float h0, float h1, float t) {
  float dh = h1 - h0;
  float fR = abs(dh) > 1.0 ? A_HR * (exp(-h0 / A_HR) - exp(-h1 / A_HR)) / dh : exp(-h0 / A_HR);
  float fM = abs(dh) > 1.0 ? A_HM * (exp(-h0 / A_HM) - exp(-h1 / A_HM)) / dh : exp(-h0 / A_HM);
  return exp(-(A_BR * fR + vec3(A_BME * fM)) * t);
}

// 구름 한 층: 색과 불투명도. sky = 그 방향 하늘빛
vec4 layer(vec3 d, float H, bool high, vec3 sky, vec3 amb) {
  float r0 = A_RE + uCamPos.y;
  float t = aRaySphere(r0, d.y, A_RE + H).y;
  if (t <= 0.0) return vec4(0.0);
  vec3 P = vec3(0.0, r0, 0.0) + d * t;
  vec2 xz = uCamPos.xz + d.xz * t;
  vec2 wd = normalize(uWind);
  mat2 toWind = mat2(wd.x, -wd.y, wd.y, wd.x);
  vec2 q = toWind * xz * 0.001 + vec2(uTime * (high ? 0.004 : 0.008), 0.0);
  float den = high ? highDensity(q) : lowDensity(q);
  if (den < 0.004) return vec4(0.0);
  // 햇빛: 구름 자리에서 본 해 (멀리 해 쪽 구름은 해 진 뒤에도 더 오래 빛을 받음)
  float rp = length(P);
  vec3 sunT = aSunT(rp, dot(P, uSunDir) / rp);
  float nu = dot(d, uSunDir);
  // 해 쪽으로 몇 걸음 가며 두께를 재서 그늘 (해가 낮을수록 빛이 구름 속을 길게 지남)
  vec2 sd = toWind * uSunDir.xz;
  sd = sd / max(length(sd), 1e-4);
  float shadow = 1.0;
  if (!high) {
    float run = clamp(LOW_T * 0.001 / max(uSunDir.y + 0.08, 0.05), 0.4, 5.0);
#if CLOUD_SHADOW >= 3
    float acc = lowDensity(q + sd * run * 0.15) * 0.5 + lowDensity(q + sd * run * 0.4) * 0.8 + lowDensity(q + sd * run) * 0.7;
#elif CLOUD_SHADOW == 2
    float acc = lowDensity(q + sd * run * 0.25) * 0.9 + lowDensity(q + sd * run * 0.8) * 1.1;
#else
    float acc = lowDensity(q + sd * run * 0.5) * 2.0;
#endif
    shadow = exp(-acc * 1.6);
  }
  float phase = mix(hg(nu, 0.75), hg(nu, -0.15), 0.35) * 4.0 * A_PI;
  float powder = 1.0 - exp(-den * 4.0);
  vec3 col;
  float alpha;
  if (high) {
    col = A_SUN * sunT * (phase * 0.035 * (0.6 + 0.4 * powder) + uLit * smoothstep(0.3, 0.9, uSunDir.y) * 0.1) + amb * 0.9;
    alpha = den * 0.55;
  } else {
    float thin = 1.0 - den;
    col = A_SUN * sunT * phase * (0.05 + 0.08 * thin) * mix(shadow, 1.0, 0.25 * thin) * powder + amb * mix(0.45, 0.95, thin);
    col += A_SUN * sunT * uLit * smoothstep(0.3, 0.9, uSunDir.y) * (0.13 + 0.1 * thin) * mix(shadow, 1.0, 0.6); // (v0.117 사막 한낮) 높은 해에 구름 속에서 여러 번 튄 빛 = 흰 구름 (없으면 파란 얼룩처럼 어두움)
    alpha = smoothstep(0.0, 0.55, den);
  }
  // 멀리 있는 구름은 공기에 묻힘
  vec3 T = apTrans(uCamPos.y, H, t);
  col = col * T + sky * (1.0 - T);
  // (수평선에서 구름을 0으로 지우지 않음: 지우면 그 틈으로 밝은 하늘이 가는 선처럼 보임 — 먼 구름은 공기가 흐리게 함)
  return vec4(col, alpha);
}

#ifdef NIGHT
// (v0.143 겨울 산장) 밝은 밤: 짙은 파랑 + 별 + 큰 보름달과 달무리 + 오로라 + 얇은 구름
uniform vec3 uHor, uZen;
float nh(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.23, 0.37)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 aurora(vec3 d) {
  vec3 c = vec3(0.0); if (d.y < 0.04) return c;
  float north = 0.35 + 0.65 * smoothstep(-0.5, 0.5, -d.z * 0.86 - d.x * 0.3);
  north *= 1.0 - smoothstep(0.55, 0.95, dot(d, uSunDir));
  if (north <= 0.0) return c;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < AUR; i++) {
    float k = (float(i) + j) / float(AUR); vec2 p = d.xz / (d.y + 0.09) * (1.0 + 0.42 * k);
    float w = texture2D(uNoise, p * 0.021 + vec2(uTime * 0.0011, uTime * 0.0004)).r, f = texture2D(uNoise, vec2(p.x * 0.16 + w * 0.6 + uTime * 0.004, p.y * 0.025)).g;
    float band = exp(-pow((w - 0.5) / 0.022, 2.0)) + 0.65 * exp(-pow((w - 0.62) / 0.016, 2.0));
    c += mix(vec3(0.05, 0.95, 0.42), vec3(0.42, 0.16, 0.95), smoothstep(0.1, 0.95, k)) * band * (0.35 + 1.5 * smoothstep(0.35, 0.75, f)) * exp(-k * 2.1);
  }
  return c * (2.0 / float(AUR)) * north * smoothstep(0.04, 0.14, d.y) * (1.0 - smoothstep(0.75, 0.98, d.y)) * 0.5;
}
void main() {
  vec3 d = normalize(vDir); bool below = d.y < 0.0; vec3 q = below ? vec3(d.x, -d.y, d.z) : d;
  float mu = dot(q, uSunDir), h = pow(1.0 - clamp(q.y, 0.0, 1.0), 3.2);
  vec3 col = mix(uZen, uHor, h) + vec3(0.10, 0.15, 0.24) * pow(max(mu, 0.0), 6.0) * 0.16 + vec3(0.42, 0.55, 0.8) * pow(max(mu, 0.0), 90.0) * 0.15 + vec3(0.8, 0.95, 1.2) * pow(max(mu, 0.0), 1400.0) * 0.28;
  col += aurora(q) * (uEnv > 0.5 ? 0.22 : 0.62);
  if (uEnv < 0.5 && !below) {
    vec3 s = q * 130.0, c = floor(s); float r = nh(c);
    if (r > 0.9885) { vec3 o = fract(s) - 0.5 - 0.3 * (vec3(nh(c + 7.1), nh(c + 3.7), nh(c + 9.2)) - 0.5); float b = (r - 0.9885) / 0.0115; col += mix(vec3(0.7, 0.85, 1.25), vec3(1.2, 1.0, 0.75), nh(c + 1.3)) * exp(-dot(o, o) * 46.0) * (0.35 + 3.6 * b * b * b) * (0.75 + 0.25 * sin(uTime * (2.0 + 5.0 * nh(c + 5.0)) + r * 900.0)) * smoothstep(0.02, 0.22, q.y); }
    vec3 sd = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir)), up = cross(uSunDir, sd); vec2 m = vec2(dot(q, sd), dot(q, up)) / uSunR; float rr = length(m);
    if (rr < 1.06 && mu > 0.0) { // 보름달: 바다 얼룩·가장자리 어둑
      vec4 a = texture2D(uNoise, m * 0.13 + 0.21), e = texture2D(uNoise, m * 0.42 + 0.6); float sea = smoothstep(0.46, 0.62, a.r * 0.7 + a.g * 0.3), disc = 1.0 - smoothstep(0.985, 1.03, rr);
      col = mix(col, vec3(1.0, 0.98, 0.9) * 1.45 * mix(1.0, 0.56, sea) * (0.86 + 0.28 * e.b) * (1.0 - 0.28 * pow(min(rr, 1.0), 4.0)), disc);
    }
  }
  float cl = texture2D(uNoise, q.xz / (q.y + 0.16) * 0.055 + vec2(uTime * 0.0006, 0.0)).r * 0.6 + texture2D(uNoise, q.xz / (q.y + 0.16) * 0.2 + vec2(uTime * 0.0012, 0.3)).g * 0.4;
  cl = smoothstep(0.56, 0.78, cl) * smoothstep(0.0, 0.16, q.y) * 0.45 * (1.0 - 0.8 * smoothstep(0.97, 0.999, mu)); col = mix(col, uHor * 0.95 + vec3(0.5, 0.62, 0.85) * (0.02 + 0.28 * pow(max(mu, 0.0), 14.0)), cl);
  if (below) col = uEnv > 0.5 ? mix(col, uGround, smoothstep(0.0, 0.12, -d.y)) : uHor * 0.9;
  gl_FragColor = vec4(col, 1.0);
}
#else
void main() {
  vec3 d = normalize(vDir);
  bool below = d.y < 0.0;
  // 아래쪽은 바다에 비친 하늘처럼 (조명·반사용)
  vec3 dv = below ? vec3(d.x, -d.y, d.z) : d;
  vec3 col = skyLut(dv);
  if (uEnv < 0.5 && !below) {
    // 해 원반: 지평선 근처에서는 굴절로 위아래가 눌려 보임
    float squash = mix(0.78, 1.0, smoothstep(0.0, 0.07, uSunDir.y));
    vec3 sh = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), sh));
    vec3 up = cross(sh, side);
    vec3 rel = d - uSunDir;
    float dx = dot(rel, side), dy = dot(rel, up) / squash;
    float r = sqrt(dx * dx + dy * dy) / uSunR;
    if (r < 1.2 && dot(d, uSunDir) > 0.0) {
      float limb = 1.0 - 0.5 * (1.0 - sqrt(max(0.0, 1.0 - min(r, 1.0) * min(r, 1.0))));
      col += uSunDisk * limb * (1.0 - smoothstep(0.92, 1.04, r));
    }
  }
  // 화면용: 수학상 수평선과 바다 수평선 사이(아주 얇은 띠)는 먼 바다처럼 수평선 하늘빛 그대로 (구름 반사 없이, 이음매 없게)
  if (below && uEnv < 0.5) {
    gl_FragColor = vec4(skyLut(normalize(vec3(d.x, 0.0005, d.z))), 1.0);
    return;
  }
  vec3 sky = col;
  // 구름이 받는 주변(하늘)빛: 위쪽 하늘과 지평선 하늘을 섞음 (한 번만 계산)
  vec3 amb = skyLut(vec3(0.0, 1.0, 0.0)) * 0.55 + skyLut(normalize(vec3(-uSunDir.x, 0.25, -uSunDir.z))) * 0.25 + skyLut(normalize(vec3(uSunDir.x, 0.15, uSunDir.z))) * 0.2;
  vec4 hi = layer(dv, HIGH_H, true, sky, amb);
  col = mix(col, hi.rgb, hi.a);
  vec4 lo = layer(dv, LOW_H, false, sky, amb);
  col = mix(col, lo.rgb, lo.a);
  if (below) {
    // 조명용 아래쪽 = 햇빛·하늘빛을 받은 땅(마른 풀빛) — 줄기·바위·차 옆면이 땅에서 튀는 따뜻한 빛을 받게
    // (바다 반사는 위쪽만 씀)
    vec3 Esky = skyLut(vec3(0.0, 1.0, 0.0)) * 2.8;
    vec3 grd = uGround * (uGroundE + Esky) / 3.14159;
    col = mix(col, grd, smoothstep(0.0, 0.06, -d.y));
  }
  gl_FragColor = vec4(col, 1.0);
}
#endif`;

function fullscreen(frag, uniforms) {
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { scene, mat };
}
const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, {
  type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, ...o,
});

export class Sky {
  // share: 앞 맵의 하늘 (맵이 바뀌어도 같은 표들은 다시 안 구움)
  constructor(renderer, { envSize = 128, skySteps = 40, cloudShadow = 3, envStep = 0.12, pmremSize = 128, night = null, share = null } = {}) {
    this.night = night;
    this.renderer = renderer;
    this.envStep = envStep;
    const cam = (this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    const run = (pass, rt) => {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.render(pass.scene, cam);
      renderer.setRenderTarget(prev);
    };
    this._run = run;
    // 한 번만 굽는 표들
    if (share) { this.trans = share.trans; this.ms = share.ms; this.noise = share.noise; } else {
      this.trans = target(LUT.tW, LUT.tH);
      this.ms = target(LUT.msN, LUT.msN);
      this.noise = new THREE.WebGLRenderTarget(512, 512, {
        type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
      });
      const L = [[fullscreen(TRANS_FRAG, {}), this.trans], [fullscreen(MS_FRAG, { uTrans: { value: this.trans.texture } }), this.ms], [fullscreen(NOISE_FRAG, {}), this.noise]];
      bake(() => { for (const [pass, rt] of L) run(pass, rt); }, true);
      for (const rt of [this.trans, this.ms, this.noise]) rt._keep = rt.texture._keep = true; // (맵이 바뀌어도 안 버림)
    }
    this.illum = ILLUM_E;

    // 매번 굽는 하늘 표
    this.lut = target(LUT.vW, LUT.vH);
    this.viewPass = fullscreen(viewFrag(skySteps), {
      uTrans: { value: this.trans.texture }, uMs: { value: this.ms.texture },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uCamH: { value: 20 },
    });

    // 하늘 돔 (화면용·큐브맵용이 같은 uniforms, uEnv만 다름)
    this.uniforms = {
      uTrans: { value: this.trans.texture }, uMs: { value: this.ms.texture },
      uSkyLut: { value: this.lut.texture }, uNoise: { value: this.noise.texture },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunDisk: { value: new THREE.Vector3() },
      uGroundE: { value: new THREE.Vector3() },
      uGround: { value: new THREE.Vector3(0.2, 0.155, 0.085) }, // 둘레 땅 색 (해안: 마른 풀빛, 서킷은 scene.js가 잔디·아스팔트로)
      uSunR: { value: (0.5 * Math.PI) / 180 }, // 해 반지름 0.5° (실제의 약 2배, 임시값)
      uCamPos: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uLow: { value: 0.6 }, uHigh: { value: 0.55 }, // 구름 양 (setClouds로 바꿈)
      uWind: { value: new THREE.Vector2(0.94, 0.34) },
      uHor: { value: new THREE.Vector3(...(night ? night.hor : [0, 0, 0])) }, uZen: { value: new THREE.Vector3(...(night ? night.zen : [0, 0, 0])) }, // (v0.143 밤)
      uLit: { value: 0 }, // (v0.117) 한낮에 구름을 희게 (사막만 1)
    };
    const mat = (env) => new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uEnv: { value: env } }, defines: { CLOUD_SHADOW: cloudShadow, ...(night ? { NIGHT: 1, AUR: env ? 5 : night.aur || 9 } : {}) },
      vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 96, 48), mat(0));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 1000; // (v0.101 빠르게: 불투명한 것들 다음에, 아무것도 없는 픽셀만 — 정점 깊이는 맨 뒤)
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), mat(1)));
    // 밉맵 없이 (폰 GPU 중에 반정밀 실수 텍스처 밉맵을 제대로 못 만드는 것이 있음). 흐린 반사는 PMREM이 맡음.
    // 두 장을 번갈아: 뒤 장에 몇 프레임에 나눠 그린 뒤 바꿔 끼움 (한 프레임에 몰아서 그리면 화면이 뚝 끊김)
    const cube = () => new THREE.WebGLCubeRenderTarget(envSize, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter });
    this.cubeRT = cube(); // 앞 장 (바다 반사가 씀)
    this.cubeBack = cube();
    this.cubeCam = new THREE.CubeCamera(0.1, 100, this.cubeRT);
    this.cubeCam.coordinateSystem = renderer.coordinateSystem;
    this.cubeCam.updateCoordinateSystem();
    this.cubeCam.updateMatrixWorld();
    this.pmrem = new PMREMGenerator(renderer, pmremSize); // three 기본(256)보다 작게: 해가 움직일 때 다시 만드는 비용이 확 줄어듦
    this.envRT = null; // 조명용 (같은 것을 계속 다시 씀: 새로 만들면 멈칫함)
    this.envMap = null;
    this._env = { el: -999, time: -999, stage: -1 };
    this._view = { x: 9, y: 9, z: 9, h: -1 }; // 하늘 표를 마지막으로 구운 해 방향·카메라 높이
    this.setClouds(0.45);
  }

  // 해 높이별 바닥 조도 표를 GPU로 재서 읽어 옴 (개발용: ILLUM_E에 적어 둔 값을 새로 만들 때)
  measureIllum() {
    const n = ILLUM.n;
    const rt = new THREE.WebGLRenderTarget(n, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
    this._run(fullscreen(ILLUM_FRAG, { uTrans: { value: this.trans.texture }, uMs: { value: this.ms.texture } }), rt);
    const px = new Uint8Array(n * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, n, 1, px);
    rt.dispose();
    const E = [];
    for (let i = 0; i < n; i++) E.push(2 ** (((px[i * 4] + px[i * 4 + 1] / 255) / 255) * 32 - 24));
    return E;
  }

  // 해 높이(도) → 바닥 조도
  illuminance(el) {
    const n = ILLUM.n, x = ((el - ILLUM.el0) / (ILLUM.el1 - ILLUM.el0)) * (n - 1);
    const i = Math.max(0, Math.min(n - 2, Math.floor(x))), k = Math.max(0, Math.min(1, x - i));
    return Math.exp(Math.log(this.illum[i]) * (1 - k) + Math.log(this.illum[i + 1]) * k);
  }

  // 구름 양 0~1 (0 = 맑음)
  setClouds(a) {
    this.clouds = a;
    this.uniforms.uLow.value = 0.68 - 0.32 * a;
    this.uniforms.uHigh.value = 0.66 - 0.3 * a;
    this._env.el = -999;
  }

  // light: daytime.lightAt() 결과, camPos: 카메라 위치, time: 초
  update(light, camPos, time, forceEnv = false) {
    const u = this.uniforms;
    const [x, y, z] = light.dir;
    u.uSunDir.value.set(x, y, z);
    const vu = this.viewPass.mat.uniforms;
    const camH = Math.max(2, camPos.y), v = this._view;
    const viewDirty = forceEnv || Math.abs(x - v.x) + Math.abs(y - v.y) + Math.abs(z - v.z) > 2e-5 || Math.abs(camH - v.h) > 0.5;
    vu.uSunDir.value.set(x, y, z);
    vu.uCamH.value = camH;
    const g = light.ground;
    u.uSunDisk.value.set(g[0], g[1], g[2]).multiplyScalar(2600); // 해 원반 밝기 (번짐 효과가 받쳐 줌)
    u.uGroundE.value.set(g[0], g[1], g[2]).multiplyScalar(light.sun * Math.max(0, y)); // 땅이 받는 햇빛
    u.uCamPos.value.copy(camPos);
    u.uTime.value = time;
    this.dome.position.copy(camPos);
    // 하늘 표는 해나 카메라 높이가 바뀌었을 때만 다시 굽기
    if (viewDirty && !this.night) {
      Object.assign(v, { x, y, z, h: camH });
      this._run(this.viewPass, this.lut);
    }
    // 조명용 큐브맵은 해가 움직였을 때만(+ 구름이 흘러가니 가끔) 다시. 여러 프레임에 나눠서
    const e = this._env;
    const want = Math.abs(light.el - e.el) > this.envStep || Math.abs(time - e.time) > 30;
    if (forceEnv || !this.envRT) {
      e.el = light.el;
      e.time = time;
      for (let f = 0; f < 6; f++) this._face(f);
      this._finishEnv();
    } else if (e.stage >= 0) {
      if (e.stage < 3) {
        this._face(e.stage * 2);
        this._face(e.stage * 2 + 1);
        e.stage++;
      } else this._finishEnv();
    } else if (want) {
      e.el = light.el;
      e.time = time;
      e.stage = 0;
    }
  }

  // 뒤 장 큐브맵의 면 하나 그리기
  _face(f) {
    const r = this.renderer, prev = r.getRenderTarget();
    r.setRenderTarget(this.cubeBack, f);
    r.render(this.envScene, this.cubeCam.children[f]);
    r.setRenderTarget(prev);
  }

  // 다 그린 뒤 장을 앞으로 + 조명(PMREM) 갱신 (같은 렌더 타깃을 다시 씀)
  _finishEnv() {
    [this.cubeRT, this.cubeBack] = [this.cubeBack, this.cubeRT];
    this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture, this.envRT);
    this.envMap = this.envRT.texture;
    this._env.stage = -1;
  }
}
