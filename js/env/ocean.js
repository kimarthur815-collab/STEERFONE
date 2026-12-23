// 바다: 먼바다 너울 + 해변으로 밀려와 부서지는 파도 + 모래 위로 올라왔다 빠지는 물 + 거품 + 해 반사
// 높이장(height field) 방식: 정점·픽셀에서 같은 물 높이 함수를 씀. 카메라를 따라다니는 둥근 격자.
// 잔물결은 매 프레임 그리는 "물결 기울기 텍스처" 2장 (밉맵 평균으로 멀리 갈수록 반짝임이 넓게 퍼짐: LEAN 방식)
import * as THREE from 'three';
import { ATMO_GLSL } from './atmo.js';
import { NOISE_GLSL, SKYLUT_GLSL } from './sky.js';
import { COAST_GLSL } from './coast.js';

// 전부 임시값
export const OCEAN = {
  detail: [37, 8.3], // 잔물결 텍스처 두 장이 덮는 크기 (m)
  slopeVar: 0.026, // 잔물결 기울기 세기 (바람 약 4m/s 정도의 잔잔한 바다)
  wind: -72, // 잔물결 방향 (도, three x-z 평면)
  // 바다 반사 조절값: 지금은 처음 그대로 (v0.020에 줄여 봤다가 사용자 결정으로 되돌림). 미리보기에서 ?ocean= 으로 바꿔 볼 수 있음
  reflK: 1, reflMax: 1e6, // 하늘 반사 세기 배율 · 이 밝기(선형) 넘는 반사는 눌러 줌
  sunSpec: 1, sunSpecMax: 600, // 해 반사 세기 배율 · 자르는 밝기
};

// 미리보기에서 값 바꿔 보기용: ?ocean={"sunSpec":0.2}
if (typeof location !== 'undefined') {
  try {
    const q = new URLSearchParams(location.search).get('ocean');
    if (q) Object.assign(OCEAN, JSON.parse(q));
  } catch (e) { /* 무시 */ }
}

const WATER_GLSL = /* glsl */ `
uniform float uTime;
const float GRAV = 9.81;
const float SLOPE = 0.035; // 바닷속 기울기 (coast.js와 같음)
const float OMEGA = 0.88; // 해변으로 오는 파도 주기 약 7초 (임시값)
// 먼바다 파도: 방향(도, three 좌표 x-z 평면), 파장(m), 높이(m), 위상. 해변 쪽(-79°)으로 오는 너울이 중심
const int NW = 8;
const vec4 WAVES[NW] = vec4[NW](
  vec4(-80.0, 72.0, 0.30, 0.0),
  vec4(-63.0, 47.0, 0.19, 1.7),
  vec4(-97.0, 31.0, 0.12, 4.1),
  vec4(-48.0, 21.0, 0.075, 2.3),
  vec4(-114.0, 15.0, 0.05, 5.2),
  vec4(-70.0, 11.0, 0.036, 0.9),
  vec4(-28.0, 8.1, 0.024, 3.3),
  vec4(-128.0, 6.2, 0.017, 2.0)
);
// fp: 픽셀 하나가 덮는 크기(m). 너무 잘게 보이는 파도는 기울기 대신 거칠기(분산)로 넘김
#ifndef NW_USE
#define NW_USE NW
#endif
// 너무 잘게 보이는 파도의 높이를 얼마나 남길지 (정점: 0 = 다 없앰, 격자가 카메라 따라 움직일 때 깜빡이지 않게)
#ifndef SEA_KEEP
#define SEA_KEEP 0.35
#endif
float gShoreFade = 1.0; // 정점에서 멀리 있는 해변 파도 높이 줄이기
float seaWaves(vec2 p, float fp, out vec2 slope, out float var) {
  float h = 0.0;
  slope = vec2(0.0);
  var = 0.0;
  // 폰: 작은 파도 몇 개는 계산하지 않고 거칠기로만 넘김
  for (int i = NW_USE; i < NW; i++) { float ak = WAVES[i].z * 6.2831853 / WAVES[i].y; var += ak * ak * 0.9; }
  for (int i = 0; i < NW_USE; i++) {
    vec4 w = WAVES[i];
#ifdef OCEAN_VERT
    if (fp / w.y >= 0.22) continue;
#endif
    float a = radians(w.x), k = 6.2831853 / w.y;
    vec2 dir = vec2(cos(a), sin(a));
    float ph = dot(dir, p) * k - sqrt(GRAV * k) * uTime + w.w;
    float e = exp(sin(ph) - 1.0);
    float vis = 1.0 - smoothstep(0.06, 0.22, fp / w.y);
    h += w.z * (e - 0.466) * 2.0 * mix(SEA_KEEP, 1.0, vis);
    slope += dir * (2.0 * w.z * k * e * cos(ph)) * vis;
    float ak = w.z * k;
    var += (1.0 - vis) * ak * ak * 0.9;
  }
  return h;
}
// 파도가 s(m 앞바다)에서 물가까지 오는 데 걸리는 시간 (얕은 물 속도 sqrt(gD), D = SLOPE·s)
float shoreTau(float s) { return 2.0 * sqrt(max(s, 0.0) / (GRAV * SLOPE)); }
float shorePhase(vec2 xz, float s) {
  float a = alongShore(xz);
  return OMEGA * (uTime + shoreTau(s)) + 1.1 * sin(a * 0.011) + 0.7 * sin(a * 0.027 + 1.7);
}
float shoalAmp(float s) { return 0.32 * pow(4.0 / max(SLOPE * s, 0.25), 0.25); }
float breakAmt(float s) { return smoothstep(0.85, 1.15, shoalAmp(s) / (0.42 * max(SLOPE * s, 0.01))); }
float shoreWave(vec2 xz, float s) {
  float A = min(shoalAmp(s), 0.42 * max(SLOPE * s, 0.02)) * (1.0 - smoothstep(65.0, 115.0, s));
  float c = 0.5 + 0.5 * cos(shorePhase(xz, s));
  return A * (pow(c, 3.0) * 1.7 - 0.38);
}
// 모래 위로 올라온 물 끝 (해안에서 육지 쪽 거리, m)
float swashTip(vec2 xz, out float fresh) {
  float ph = shorePhase(xz, 0.0) - 0.6;
  float cyc = ph / 6.2831853;
  float u = fract(cyc);
  float up = smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.26, 0.97, u));
  float reach = 4.0 + 4.5 * vnoise(vec2(alongShore(xz) * 0.035, floor(cyc) * 3.7));
  fresh = 1.0 - smoothstep(0.0, 0.45, u - 0.18); // 막 밀려 올라온 직후
  return -1.0 + up * reach;
}
// 해변 근처 물 높이 (부서지는 파도 + 모래 위 얇은 물). 먼바다 파도 h는 따로 받아서 더함
float nearHeight(vec2 xz, float h) {
  float c = landDist(xz);
  float s = -c;
  float D = -beachHeight(c);
  h *= smoothstep(1.0, 9.0, D);
  if (s > -15.0 && s < 125.0) h += shoreWave(xz, max(s, 0.0)) * gShoreFade;
  float fresh;
  float tip = swashTip(xz, fresh);
  float film = beachHeight(c) + max(0.0, tip - c) * 0.014;
  return max(h, film - (c > tip ? 0.06 : 0.0));
}
float waterHeight(vec2 xz, float fp) {
  vec2 sl; float v;
  return nearHeight(xz, seaWaves(xz, fp, sl, v));
}
`;

const VERT = /* glsl */ `
#define SEA_KEEP 0.0
#define OCEAN_VERT
${ATMO_GLSL}
${NOISE_GLSL}
${COAST_GLSL}
${WATER_GLSL}
uniform vec3 uCenter;
varying vec3 vWorld;
void main() {
  vec2 xz = uCenter.xz + position.xz;
  float dist = length(position.xz);
  // 정점 간격(멀수록 넓음)보다 잘게 보이는 파도는 높이에서 빼고(빛 반사는 픽셀에서 따로 계산), 멀리 해변 파도도 낮춤
  gShoreFade = 1.0 - smoothstep(90.0, 260.0, dist);
  float hk = 1.0 - smoothstep(4000.0, 12000.0, dist), h = hk > 0.0 ? waterHeight(xz, dist * 0.05) * hk : 0.0;
  vWorld = vec3(xz.x, h, xz.y);
  // 지구가 둥근 만큼 멀리 갈수록 내려감 → 수평선이 하늘과 같은 자리에
  float dc = length(xz - cameraPosition.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, h - dc * dc / (2.0 * A_RE), xz.y, 1.0);
}`;

const frag = ({ waves = 8, lace = 2, nearDeriv = false } = {}) => /* glsl */ `
#define NW_USE ${waves}
#define LACE ${lace}
#define NEAR_DERIV ${nearDeriv ? 1 : 0}
${ATMO_GLSL}
${NOISE_GLSL}
${COAST_GLSL}
${WATER_GLSL}
uniform samplerCube uEnv;
uniform sampler2D uDet1, uDet2;
uniform vec2 uDetL;
uniform vec3 uSunDir, uSunColor;
uniform float uPixAng;
const float SUN_SPEC = ${OCEAN.sunSpec.toFixed(3)}, SUN_SPEC_MAX = ${OCEAN.sunSpecMax.toFixed(1)};
const float REFL_K = ${OCEAN.reflK.toFixed(3)}, REFL_MAX = ${OCEAN.reflMax.toFixed(1)};
${SKYLUT_GLSL}
// 잔물결 텍스처 풀기 (8비트에 담음: 기울기 ±DSR, 제곱 0~DSR²)
const float DSR = 0.8;
vec4 det(vec4 c) { return vec4((c.xy - 0.5) * (2.0 * DSR), c.zw * (DSR * DSR)); }
varying vec3 vWorld;

vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
// 거품 무늬: 세포 모양 노이즈 (거품 레이스)
float worley(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = hash22(i + g);
    o = 0.5 + 0.45 * sin(uTime * 0.6 + 6.2831 * o);
    d = min(d, length(g + o - f));
  }
  return d;
}
#if LACE >= 2
float lace(vec2 p) { return smoothstep(0.08, 0.42, worley(p)) * 0.65 + smoothstep(0.1, 0.45, worley(p * 2.3 + 7.1)) * 0.35; }
#else
// 폰: 세포 노이즈 대신 값 노이즈 두 겹 (가벼움)
float lace(vec2 p) { float n = vnoise(p * 1.6 + uTime * 0.15) * 0.6 + vnoise(p * 3.7 - uTime * 0.1) * 0.4; return smoothstep(0.32, 0.62, n); }
#endif

void main() {
  vec2 xz = vWorld.xz;
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  // 픽셀 하나가 물 위에서 덮는 길이 (비스듬히 볼수록 길어짐)
  float fp = dist * uPixAng / max(V.y, 0.012); // 수평선 쪽은 비스듬해서 한 픽셀이 길게 덮음 → 잔물결을 거칠기로
  float c = landDist(xz);
  float s = -c;
  float bed = beachHeight(c);
  vec2 slSea; float varSea;
  float hs = seaWaves(xz, fp, slSea, varSea);
  float h = nearHeight(xz, hs);
  float thick = h - bed; // 물 두께
  // 가까운 곳은 물·모래 경계를 계산으로 정확히 자름. 먼 곳(2.5km~)은 땅 모양이 거칠어서 계산 대신 깊이로 가림
  // (계산으로 자르면 먼 해안선에 구멍이 나서 하늘이 비침)
  bool nearZone = dist < 2500.0;
  if (nearZone && thick < 0.002) discard;
  float depth = max(0.0, -bed + h);
  float deep = smoothstep(1.0, 9.0, -bed);
  // 기울기: 먼바다 파도(식으로 바로) + 해변 파도(옆을 한 번 더 재서) + 잔물결 텍스처
  vec2 slope = slSea * deep;
  float var = varSea * deep * deep;
#if NEAR_DERIV
  // 폰: 해변 파도 기울기를 옆 픽셀과의 높이 차이로 (한 번만 계산)
  {
    vec2 dx = dFdx(xz), dy = dFdy(xz);
    float dhx = dFdx(h), dhy = dFdy(h);
    float det = dx.x * dy.y - dx.y * dy.x;
    if (s < 130.0 && abs(det) > 1e-8) slope = vec2(dy.y * dhx - dx.y * dhy, -dy.x * dhx + dx.x * dhy) / det;
  }
#else
  if (s < 130.0) {
    float e = max(0.12, fp);
    float hx = nearHeight(xz + vec2(e, 0.0), hs + slSea.x * e), hz = nearHeight(xz + vec2(0.0, e), hs + slSea.y * e);
    slope = (vec2(hx, hz) - h) / e;
  }
#endif
  vec4 d1 = det(texture2D(uDet1, xz / uDetL.x)), d2 = det(texture2D(uDet2, xz / uDetL.y));
  float calm = smoothstep(0.05, 1.5, depth); // 아주 얕은 물은 잔잔
  slope += (d1.xy + d2.xy) * calm;
  var += (max(d1.zw - d1.xy * d1.xy, 0.0).x + max(d1.zw - d1.xy * d1.xy, 0.0).y + max(d2.zw - d2.xy * d2.xy, 0.0).x + max(d2.zw - d2.xy * d2.xy, 0.0).y) * calm * calm;
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));

  vec3 L = uSunDir;
  float NdV = max(dot(N, V), 0.001);
  float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
  // 거칠기: 기본 + 안 보이게 작은 물결의 분산 (멀수록 커짐) + 해 크기
  float a2 = 0.0004 + var + 0.00008 + 0.006 * (1.0 - deep); // 얕은 물가는 잔물결로 덜 매끈

  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.005;
  vec3 refl = textureLod(uEnv, normalize(R), 0.0).rgb; // 멀리서 흐려지는 건 잔물결 분산(거칠기)이 맡음
  // 하늘 반사 세기 조절 (기본값은 처음 그대로)
  { float rl = dot(refl, vec3(0.2126, 0.7152, 0.0722)); refl *= REFL_K * min(1.0, REFL_MAX / max(rl, 1e-4)); }
  // 해 반사 (반짝이는 해길): GGX
  vec3 Hh = normalize(V + L);
  float NdH = max(dot(N, Hh), 0.0), NdL = max(dot(N, L), 0.0);
  float dd = NdH * NdH * (a2 - 1.0) + 1.0;
  float D = a2 / (A_PI * dd * dd);
  float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(Hh, V), 0.0), 5.0);
  float k = sqrt(a2) * 0.5;
  float G = NdL / (NdL * (1.0 - k) + k) * NdV / (NdV * (1.0 - k) + k);
  vec3 spec = uSunColor * D * Fs * G / (4.0 * NdV) * step(0.0, L.y + 0.01);
  spec = min(spec * SUN_SPEC, vec3(SUN_SPEC_MAX));
  // 물 속 색: 깊으면 짙은 청록, 얕으면 모래가 비침
  // 하늘에서 오는 빛 (주변광): 하늘 표에서 위쪽·옆쪽을 섞어서
  vec3 amb = (skyLut(vec3(0.0, 1.0, 0.0)) * 0.5 + skyLut(normalize(vec3(uSunDir.x, 0.3, uSunDir.z))) * 0.25 + skyLut(normalize(vec3(-uSunDir.x, 0.3, -uSunDir.z))) * 0.25) * A_PI;
  vec3 light = uSunColor * max(L.y, 0.0) + amb;
  vec3 body = light * vec3(0.0035, 0.022, 0.03);
  vec3 sand = vec3(0.5, 0.42, 0.31) * light / A_PI;
  body = mix(body, sand * exp(-depth * vec3(0.9, 0.35, 0.25)), exp(-depth * 0.55));
  // 파도 마루가 해를 등지면 비치는 청록빛
  float sss = pow(max(dot(V, -L), 0.0), 3.0) * smoothstep(-0.05, 0.4, h) * (1.0 - smoothstep(60.0, 400.0, dist));
  body += uSunColor * vec3(0.03, 0.14, 0.12) * sss * max(L.y + 0.1, 0.0);
  vec3 col = body * (1.0 - F) + refl * F + spec;

  // 거품: 부서지는 파도 + 밀려 올라온 물 끝
  float foam = 0.0;
  if (s < 125.0) {
    float sp = max(s, 0.0);
    float ph = shorePhase(xz, sp);
    float u = fract(ph / 6.2831853);
    float br = breakAmt(sp);
    foam += br * (exp(-u * 5.0) + smoothstep(0.9, 1.0, u)) * 0.95;
    foam += br * 0.22; // 부서진 뒤 남은 거품
  }
  float fresh;
  float tip = swashTip(xz, fresh);
  foam += (1.0 - smoothstep(0.0, 1.8, tip - c)) * 0.9 + (1.0 - smoothstep(0.0, 0.03, thick)) * 0.6;
  foam = clamp(foam, 0.0, 1.0);
  float near = 1.0 - smoothstep(30.0, 400.0, dist);
  vec2 flow = xz * 0.42 + vec2(sin(uTime * 0.3), cos(uTime * 0.27)) * 0.4;
  float pat = near > 0.0 ? lace(flow) : 0.5;
  float fm = foam * mix(1.0, pat, 0.75 * near) * (1.0 - 0.6 * smoothstep(150.0, 2500.0, dist));
  vec3 foamCol = vec3(0.92, 0.93, 0.95) * (uSunColor * max(dot(N, L), 0.0) * 0.85 + amb) / A_PI;
  col = mix(col, foamCol, fm);
  // 물가: 아주 얇은 물은 투명하게
  float alpha = nearZone ? smoothstep(0.0, 0.03, thick) : 1.0;
  gl_FragColor = vec4(col, alpha);
}`;

// 잔물결 기울기 텍스처: 타일 안에서 이어지는(정수 파수) 물결 n개를 더해 (기울기x, 기울기z, 제곱x, 제곱z)
const detailFrag = (n) => /* glsl */ `
uniform float uTime, uL, uSeed, uAmp, uWind;
varying vec2 vUv;
float h11(float n) { return fract(sin(n * 12.9898 + uSeed * 78.233) * 43758.5453); }
void main() {
  vec2 p = vUv * uL;
  vec2 s = vec2(0.0);
  const int N = ${n};
  for (int i = 0; i < N; i++) {
    float fi = float(i);
    float r1 = h11(fi * 1.13 + 0.7), r2 = h11(fi * 2.71 + 3.1), r3 = h11(fi * 3.37 + 7.7);
    float lam = uL / mix(1.0, 24.0, pow(r1, 1.6));
    float ang = radians(uWind) + (r2 - 0.5) * 2.6;
    vec2 n = floor(vec2(cos(ang), sin(ang)) * uL / lam + 0.5);
    if (dot(n, n) < 0.5) n = vec2(1.0, 0.0);
    vec2 k = n * 6.2831853 / uL;
    float kl = length(k);
    float ph = dot(k, p) - sqrt(9.81 * kl) * uTime + r3 * 6.2831853;
    s += (k / kl) * cos(ph) * uAmp * (0.6 + 0.8 * h11(fi * 5.1 + 1.9));
  }
  // 8비트에 담기 (밉맵 평균이 그대로 평균 기울기·평균 제곱이 되게 1차식으로)
  const float DSR = 0.8;
  s = clamp(s, -DSR, DSR);
  gl_FragColor = vec4(s / (2.0 * DSR) + 0.5, s * s / (DSR * DSR));
}`;

// 모래 재질도 물 끝(젖은 모래) 계산에 씀
export const WATER_GLSL_FOR_GROUND = WATER_GLSL;

export class Ocean {
  constructor(renderer, { segments = 256, inner = 0.3, grow = 1.04, radius = 30000, detailSize = 256, detailWaves = 48, every = 1, lace = 2, fragWaves = 8, nearDeriv = false } = {}) {
    this.renderer = renderer;
    this.every = every; // 잔물결 텍스처를 몇 프레임마다 다시 그릴지 (폰은 2)
    this._frame = 0;
    const rings = [0];
    for (let r = inner; r < radius; r *= grow) rings.push(r);
    const pos = [0, 0, 0];
    for (let i = 1; i < rings.length; i++) {
      for (let k = 0; k < segments; k++) {
        const a = (k / segments) * Math.PI * 2;
        pos.push(Math.cos(a) * rings[i], 0, Math.sin(a) * rings[i]);
      }
    }
    // (v0.101 빠르게) 방향별 조각(SEC개)으로 나눠 담음: 그릴 때 화면에 보이는 방향만 (모습 그대로). 어느 방향에서 시작해도 이어지게 두 바퀴
    const SEC = 32, per = segments / SEC, idx = [];
    for (let s = 0; s < SEC; s++) {
      for (let k = s * per; k < (s + 1) * per; k++) idx.push(0, 1 + ((k + 1) % segments), 1 + k);
      for (let i = 1; i < rings.length - 1; i++) {
        const a0 = 1 + (i - 1) * segments, a1 = 1 + i * segments;
        for (let k = s * per; k < (s + 1) * per; k++) {
          const k1 = (k + 1) % segments;
          idx.push(a0 + k, a0 + k1, a1 + k, a0 + k1, a1 + k1, a1 + k);
        }
      }
    }
    this.sec = { n: SEC, len: idx.length / SEC };
    const twice = new Uint32Array(idx.length * 2); twice.set(idx); twice.set(idx, idx.length);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(twice, 1));
    g.setDrawRange(0, idx.length);

    // 잔물결 텍스처 두 장
    this.det = OCEAN.detail.map((L, i) => {
      const rt = new THREE.WebGLRenderTarget(detailSize, detailSize, {
        type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
      });
      // 물결 n개의 기울기 분산 합이 slopeVar의 절반씩이 되게
      const amp = Math.sqrt(OCEAN.slopeVar / 2 / (detailWaves * 0.5 * (0.6 * 0.6 + 0.6 * 0.8 + 0.8 * 0.8 / 3)));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uL: { value: L }, uSeed: { value: 1.7 + i * 5.3 }, uAmp: { value: amp }, uWind: { value: OCEAN.wind } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: detailFrag(detailWaves), depthTest: false, depthWrite: false,
      });
      const scene = new THREE.Scene();
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      quad.frustumCulled = false;
      scene.add(quad);
      return { rt, mat, scene };
    });
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.uniforms = {
      uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() },
      uEnv: { value: null }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Vector3(1, 1, 1) },
      uDet1: { value: this.det[0].rt.texture }, uDet2: { value: this.det[1].rt.texture },
      uDetL: { value: new THREE.Vector2(...OCEAN.detail) },
      uSkyLut: { value: null },
      uPixAng: { value: 0.0012 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERT, fragmentShader: frag({ waves: fragWaves, lace, nearDeriv }), transparent: true,
      // 물가의 아주 얇은 물이 모래와 깊이가 거의 같아 깜빡이지 않게 물을 살짝 앞으로 (보일지 말지는 위에서 계산으로 정함)
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  // 화면 네 귀퉁이 방향 → 보이는 방향 범위 (거의 똑바로 내려다보거나 올려다보면 다 그림)
  _cull(camera) {
    const S = this.sec, g = this.mesh.geometry, M = camera.matrixWorld, v = this._cv || (this._cv = new THREE.Vector3()), e = M.elements, f0 = Math.atan2(-e[10], -e[8]);
    let lo = 0, hi = 0;
    for (let i = 0; i < 4; i++) {
      v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).applyMatrix4(camera.projectionMatrixInverse).transformDirection(M);
      let d = Math.atan2(v.z, v.x) - f0; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
      if (Math.abs(d) > 1.45 || v.x * v.x + v.z * v.z < 0.03) { g.setDrawRange(0, S.n * S.len); return; }
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    const st = (2 * Math.PI) / S.n, a = Math.floor((f0 + lo) / st) - 1, n = Math.min(S.n, Math.floor((f0 + hi) / st) + 2 - a);
    g.setDrawRange((((a % S.n) + S.n) % S.n) * S.len, n * S.len);
  }

  update(time, camera, sky, light) {
    const u = this.uniforms;
    u.uTime.value = time;
    const cp = camera.getWorldPosition(this._cp || (this._cp = new THREE.Vector3()));
    u.uCenter.value.set(cp.x, 0, cp.z); // 카메라가 차에 붙어 있어도 세상 기준 위치로
    this._cull(camera);
    u.uEnv.value = sky.cubeRT.texture;
    u.uSkyLut.value = sky.lut.texture;
    u.uSunDir.value.set(...light.dir);
    const g = light.ground;
    u.uSunColor.value.set(g[0], g[1], g[2]).multiplyScalar(light.sun);
    // 픽셀 하나의 각도 (화면 높이·시야각에서)
    const h = this.renderer.viewH || this.renderer.getDrawingBufferSize(this._buf || (this._buf = new THREE.Vector2())).y;
    u.uPixAng.value = ((camera.fov * Math.PI) / 180) / Math.max(h, 1);
    // 잔물결: 폰은 두 장을 번갈아 (한 프레임에 한 장)
    const r = this.renderer, prev = r.getRenderTarget();
    this._frame++;
    this.det.forEach((d, i) => {
      if (this.every > 1 && (this._frame + i) % this.every !== 0) return;
      d.mat.uniforms.uTime.value = time;
      r.setRenderTarget(d.rt);
      r.render(d.scene, this.quadCam);
    });
    r.setRenderTarget(prev);
  }
}
