// 땅 재질: 모래사장(마른 모래·젖은 모래 반사·물결무늬) + 그 뒤 땅(임시 색). 물리 기반(MeshStandardMaterial)에 셰이더를 덧붙임
import * as THREE from 'three';
import { NOISE_GLSL } from './sky.js';
import { COAST_GLSL } from './coast.js';
import { ATMO_GLSL } from './atmo.js';

// ocean.js의 파도 시간·물 끝 계산을 그대로 씀
import { WATER_GLSL_FOR_GROUND } from './ocean.js';

// 땅 덮개: 마른 풀(금빛) / 초록 풀 / 덤불 / 흙 / 바위 (선형 albedo). xz = 세계 (x, z), slope 0 평평 ~ 1, nrm 세계 법선,
// fd 숲 덮임, h 높이, fw 픽셀 크기(m). rock·bush도 돌려줌
export const LANDCOVER_GLSL = /* glsl */ `
vec3 landCover(vec2 xz, float slope, vec3 nrm, float fd, float h, float fw, out float rock, out float bush) {
  float n1 = vnoise(xz * 0.15), n2 = vnoise(xz * 0.011), n3 = vnoise(xz * 0.043), g1 = vnoise(xz * 3.1);
  rock = smoothstep(0.42, 0.62, slope + (n1 - 0.5) * 0.16 + (n3 - 0.5) * 0.12);
  rock = max(rock, smoothstep(480.0, 760.0, h + n2 * 140.0) * 0.75);
  // 초록 정도: 숲 그늘 · 북쪽(-z)·동쪽 비탈(저녁 해 반대) · 낮은 곳 · 얼룩
  float shadeSide = clamp(-nrm.z * 0.9 + nrm.x * 0.45, 0.0, 1.0) * smoothstep(0.03, 0.15, slope);
  float green = 0.12 + fd * 0.55 + shadeSide * 0.5 + (n3 - 0.5) * 0.7 + (n1 - 0.5) * 0.45 + (1.0 - smoothstep(4.0, 16.0, h)) * 0.15;
  green = smoothstep(0.3, 0.75, green);
  vec3 dry = mix(vec3(0.27, 0.2, 0.09), vec3(0.4, 0.32, 0.17), n2 * 0.5 + n3 * 0.5) * (0.85 + 0.25 * g1);
  vec3 grn = mix(vec3(0.06, 0.085, 0.035), vec3(0.12, 0.15, 0.06), n3) * (0.85 + 0.25 * g1);
  vec3 col = mix(dry, grn, green);
  // 덤불 (짙은 올리브 무리)
  float b2 = 0.5; if (fw < 2.0) b2 = vnoise(xz * 0.8 + 2.0); // 멀면 잔무늬 생략 (가벼움)
  bush = smoothstep(0.56, 0.76, vnoise(xz * 0.19) * 0.65 + b2 * 0.35) * (1.0 - rock);
  col = mix(col, vec3(0.03, 0.045, 0.022) * (0.8 + 0.4 * g1), bush * 0.85);
  // 흙 (바위 둘레·드문드문)
  float dirt = clamp(smoothstep(0.66, 0.82, vnoise(xz * 0.13 + 5.0)) * 0.55 + rock * 0.5, 0.0, 1.0);
  col = mix(col, vec3(0.19, 0.14, 0.095) * (0.85 + 0.3 * g1), dirt * (1.0 - bush));
  vec3 rockCol = mix(vec3(0.2, 0.185, 0.17), vec3(0.33, 0.3, 0.26), n3) * (0.8 + 0.3 * g1);
  col = mix(col, rockCol, rock);
  // 가까이: 풀잎 결 (가늘고 긴 밝고 어두운 줄), 멀면 평균색
  float nearK = 1.0 - smoothstep(0.12, 0.5, fw);
  if (nearK > 0.0) {
    float streak = vnoise(xz * vec2(9.0, 2.2) + b2 * 3.0);
    col *= mix(1.0, 0.72 + 0.56 * streak, nearK * (1.0 - rock) * (1.0 - bush) * 0.8);
  }
  return col;
}
`;

// bump: 3 = 옆을 두 번 더 재서 법선 (PC), 1 = 화면 미분으로 한 번만 (폰, 가벼움)
// forest(옵션): { tex: 숲 덮임 지도, cx, cy: 지도 가운데(물리 좌표), span: 지도 한 변(m), fade: [시작, 끝] 이보다 멀면 숲 색 }
// circuit(옵션, v0.044 서킷): { cx, cy, r } — 깎은 잔디(줄무늬) + 반지름 r 밖은 밭 조각 (모래·바다 없음)
// desert(옵션, v0.116 사막 협곡): { floor, wash: { a: [x, y], b: [x, y], half } } — 붉은 모래 바닥 + 높이 따라 줄무늬 진 절벽 + 마른 강바닥 (바다 없음)
export function makeGroundMaterial(shared, { bump = 3, forest = null, circuit = null, desert = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.customProgramCacheKey = () => `steerfone-ground-${bump}-${forest ? 1 : 0}-${circuit ? 1 : 0}-${desert ? 1 : 0}`;
  m.defines = {};
  if (forest) m.defines.FOREST = 1;
  if (circuit) m.defines.CIRCUIT = 1;
  if (desert) m.defines.DESERT = 1;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime;
    if (circuit) sh.uniforms.uCirc = { value: new THREE.Vector3(circuit.cx, -circuit.cy, circuit.r) };
    if (desert) {
      const w = desert.wash;
      sh.uniforms.uWash = { value: new THREE.Vector4(w.a[0], -w.a[1], w.b[0], -w.b[1]) }; // (셰이더 xz: z = -y)
      sh.uniforms.uWashW = { value: new THREE.Vector2(w.half, desert.floor) };
    }
    if (forest) {
      sh.uniforms.tForest = { value: forest.tex };
      sh.uniforms.uForest = { value: new THREE.Vector4(forest.cx, forest.cy, forest.span, 0) };
      sh.uniforms.uForestFade = { value: new THREE.Vector2(...forest.fade) };
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWNor = normalize(mat3(modelMatrix) * objectNormal);`)
      // 멀리 있는 땅은 지구가 둥근 만큼 내려감 (바다 수평선과 맞춤)
      .replace('#include <project_vertex>', `vec3 wpc = (modelMatrix * vec4(transformed, 1.0)).xyz;
float dcv = length(wpc.xz - cameraPosition.xz);
transformed.y -= dcv * dcv / 12720000.0;
#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos;
varying vec3 vWNor;
${ATMO_GLSL}
${NOISE_GLSL}
${COAST_GLSL}
${WATER_GLSL_FOR_GROUND}
float gWet; float gSand; float gRock;
#ifdef FOREST
uniform sampler2D tForest;
uniform vec4 uForest;
uniform vec2 uForestFade;
#endif
#ifdef CIRCUIT
uniform vec3 uCirc;
#endif
#ifdef DESERT
uniform vec4 uWash;
uniform vec2 uWashW;
#endif
float sandBump(vec2 p, float fw) {
  // 바람에 쓸린 낮은 둔덕 + 불규칙한 잔물결 + 모래 알갱이. 멀어서 픽셀보다 잘아지면 흐리게 (깜빡임 방지)
  float mound = vnoise(p * 0.33) * 0.03 + vnoise(p * 0.9 + 3.7) * 0.012;
  if (fw < 0.2) mound += (sin(dot(p, vec2(0.55, 0.83)) * 9.5 + vnoise(p * 0.7) * 6.0) * 0.5 + 0.5) * 0.0045 * (1.0 - smoothstep(0.05, 0.2, fw));
  if (fw < 0.04) mound += vnoise(p * 24.0) * 0.0025 * (1.0 - smoothstep(0.01, 0.04, fw));
  return mound;
}
// 땅 덮개 색 (풀 grass.js도 같은 식으로 색을 맞춤)
${LANDCOVER_GLSL}
// 땅 잔굴곡 (덤불·돌 느낌)
float landBump(vec2 p, float fw) {
  // 풀밭은 잔잔한 둔덕 + 풀포기 (낮은 해에 얼룩지지 않게 작게)
  float b = vnoise(p * 0.45) * 0.08;
  if (fw < 1.2) b += vnoise(p * 1.7 + 5.1) * 0.045 * (1.0 - smoothstep(0.3, 1.2, fw));
  if (fw < 0.3) b += vnoise(p * 6.0) * 0.015 * (1.0 - smoothstep(0.05, 0.3, fw));
  return b;
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef DESERT
{
  // 사막 협곡 (v0.116): 바닥 = 붉은 모래 (바람 물결), 비탈 = 높이 따라 층층이 진 사암 (진홍·주황·크림·밤색 줄), 평평한 꼭대기 = 붉은 흙 + 덤불 점,
  //   마른 강바닥 = 희끄무레한 자갈 (지름길). 색은 선형 albedo
  vec2 xz = vWPos.xz;
  float h = vWPos.y, slope = 1.0 - normalize(vWNor).y, fwL = length(fwidth(xz));
  float n1 = vnoise(xz * 0.15), n2 = vnoise(xz * 0.011), n3 = vnoise(xz * 0.043), g1 = vnoise(xz * 3.1);
  // 층: 높이를 살짝 흔들어 (지층이 기운 듯) 7m 남짓 주기로 네 색을 돎
  float hw = h + (n2 - 0.5) * 9.0 + (n3 - 0.5) * 2.5 + xz.x * 0.006;
  float L = hw / 7.3, f = fract(L), id = floor(L);
  float hs = fract(sin(id * 91.7) * 43758.5453);
  vec3 sA = hs < 0.3 ? vec3(0.36, 0.11, 0.045) : hs < 0.55 ? vec3(0.46, 0.2, 0.085) : hs < 0.8 ? vec3(0.29, 0.13, 0.07) : vec3(0.58, 0.43, 0.29);
  float hs2 = fract(sin((id + 1.0) * 91.7) * 43758.5453);
  vec3 sB = hs2 < 0.3 ? vec3(0.36, 0.11, 0.045) : hs2 < 0.55 ? vec3(0.46, 0.2, 0.085) : hs2 < 0.8 ? vec3(0.29, 0.13, 0.07) : vec3(0.58, 0.43, 0.29);
  vec3 strata = mix(sA, sB, smoothstep(0.82, 0.98, f));
  float fine = fwL < 3.0 ? vnoise(vec2(xz.x * 0.4, hw * 3.0)) : 0.5; // 가는 결 (가까이만)
  strata *= (0.82 + 0.3 * fine) * (0.88 + 0.2 * g1);
  // 붉은 모래 (바닥·완만한 곳)
  vec3 sand = mix(vec3(0.5, 0.27, 0.13), vec3(0.6, 0.36, 0.19), n3 * 0.6 + n1 * 0.4) * (0.92 + 0.12 * g1);
  // 꼭대기 흙 (붉은 흙 + 덤불 점)
  vec3 top = mix(vec3(0.38, 0.17, 0.08), vec3(0.47, 0.25, 0.12), n1) * (0.88 + 0.2 * g1);
  float scrub = smoothstep(0.66, 0.8, vnoise(xz * 0.31) * 0.6 + (fwL < 2.0 ? vnoise(xz * 1.3) : 0.5) * 0.4);
  top = mix(top, vec3(0.08, 0.08, 0.035), scrub * 0.7);
  float cliff = smoothstep(0.22, 0.45, slope + (n1 - 0.5) * 0.12);
  float low = 1.0 - smoothstep(uWashW.y + 4.0, uWashW.y + 12.0, h + (n3 - 0.5) * 4.0); // 협곡 바닥 높이 근처 = 모래
  vec3 flatC = mix(top, sand, max(low, smoothstep(0.55, 0.8, n2) * 0.6));
  vec3 col = mix(flatC, strata, cliff);
  // 마른 강바닥: 선분까지 거리 (끝으로 갈수록 가늘게)
  vec2 ab = uWash.zw - uWash.xy, ap = xz - uWash.xy;
  float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
  float dw = length(ap - ab * t) + (vnoise(xz * 0.08) - 0.5) * 3.0;
  float wash = (1.0 - smoothstep(uWashW.x - 2.0, uWashW.x + 2.5, dw)) * (1.0 - cliff);
  vec3 grav = mix(vec3(0.42, 0.33, 0.24), vec3(0.52, 0.44, 0.34), n1) * (0.85 + 0.25 * g1);
  if (fwL < 1.5) grav *= 0.82 + 0.3 * smoothstep(0.55, 0.75, vnoise(xz * 2.3)); // 자갈 알
  col = mix(col, grav, wash);
  gRock = max(cliff, wash * 0.6);
  gSand = (1.0 - cliff) * (1.0 - wash) * low;
  gWet = 0.0;
  diffuseColor.rgb = col;
}
#elif defined(CIRCUIT)
{
  // 서킷 (v0.044): 깎은 잔디 (짙은 초록 + 얼룩 + 깎은 줄무늬, 가까이만) → 서킷에서 멀면 밭 조각 (초록·누런 초록·밀·갈아엎은 흙) + 울타리 나무 줄
  vec2 xz = vWPos.xz;
  float n1 = vnoise(xz * 0.15), n3 = vnoise(xz * 0.043), g1 = vnoise(xz * 3.1);
  float fwL = length(fwidth(xz)), slope = 1.0 - normalize(vWNor).y;
  vec3 lawn = mix(vec3(0.045, 0.1, 0.028), vec3(0.085, 0.16, 0.045), n3 * 0.6 + n1 * 0.4) * (0.9 + 0.16 * g1);
  float st = smoothstep(-0.3, 0.3, sin((xz.x * 0.82 + xz.y * 0.57) * 0.196));
  lawn *= 1.0 + (st - 0.5) * 0.18 * (1.0 - smoothstep(0.6, 4.0, fwL));
  float farF = smoothstep(uCirc.z, uCirc.z + 260.0, length(xz - uCirc.xy));
  vec3 col = lawn;
  if (farF > 0.0) { // (v0.101: 서킷 둘레에선 안 보이는 밭 무늬를 안 셈)
    vec2 fq = xz / 190.0 + vec2(vnoise(xz * 0.004) * 0.6, vnoise(xz * 0.0037 + 7.0) * 0.6);
    vec2 cell = floor(fq);
    float hs = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
    vec3 field = hs < 0.4 ? vec3(0.06, 0.12, 0.032) : hs < 0.65 ? vec3(0.12, 0.15, 0.048) : hs < 0.85 ? vec3(0.27, 0.22, 0.09) : vec3(0.15, 0.11, 0.065);
    field *= 0.85 + 0.25 * n1;
    vec2 fe = abs(fract(fq) - 0.5);
    field = mix(field, vec3(0.022, 0.04, 0.016), smoothstep(0.465, 0.495, max(fe.x, fe.y)) * (1.0 - smoothstep(4.0, 14.0, fwL)));
    col = mix(lawn, field, farF);
  }
  gRock = smoothstep(0.42, 0.62, slope + (n1 - 0.5) * 0.16);
  col = mix(col, vec3(0.2, 0.18, 0.15) * (0.8 + 0.3 * g1), gRock);
#ifdef FOREST
  {
    vec2 fuv = vec2(xz.x - uForest.x, -xz.y - uForest.y) / uForest.z + 0.5;
    float fd = texture2D(tForest, fuv).r, farK = smoothstep(uForestFade.x, uForestFade.y, length(xz - cameraPosition.xz));
    if (fd * farK > 0.0) {
      float mott = vnoise(xz * 0.07) * 0.55 + vnoise(xz * 0.21 + 3.0) * 0.45;
      col = mix(col, mix(vec3(0.016, 0.03, 0.012), vec3(0.045, 0.07, 0.028), mott), fd * farK * 0.95 * (1.0 - gRock * 0.6));
    }
    col *= 1.0 - 0.15 * fd * (1.0 - farK);
  }
#endif
  gSand = 0.0; gWet = 0.0;
  diffuseColor.rgb = col;
}
#else
{
  vec2 xz = vWPos.xz;
  // (v0.101 빠르게, 모습 그대로) 모래는 낮은 바닷가에만: 높은 땅은 모래·파도 셈을, 모래만 있는 곳은 풀·흙 셈을 건너뜀
  float c = landDist(xz);
  gSand = 0.0; gWet = 0.0; gRock = 0.0;
  if (vWPos.y < 4.16 && c < 62.0) gSand = (1.0 - smoothstep(2.7, 3.7, vWPos.y + (vnoise(xz * 0.15) - 0.5) * 0.9)) * (1.0 - smoothstep(38.0, 62.0, c));
  // 땅 덮개 (한여름 해안 언덕): 햇볕 드는 비탈은 금빛 마른 풀, 숲 그늘·북쪽 비탈은 초록이 섞임, 덤불·흙·바위
  float slope = 1.0 - normalize(vWNor).y;
  float fd = 0.0, farK = 0.0;
#ifdef FOREST
  vec2 fuv = vec2(xz.x - uForest.x, -xz.y - uForest.y) / uForest.z + 0.5;
  fd = texture2D(tForest, fuv).r;
  farK = smoothstep(uForestFade.x, uForestFade.y, length(xz - cameraPosition.xz));
#endif
  float fwL = length(fwidth(xz));
  vec3 alb = vec3(0.0);
  if (gSand < 1.0) {
    float bushK;
    alb = landCover(xz, slope, normalize(vWNor), fd, vWPos.y, fwL, gRock, bushK);
#ifdef FOREST
    // 멀리 있는 숲: 나무 그림이 끝나는 거리부터 땅을 숲 색(짙은 초록 얼룩)으로, 가까이는 숲 무리 아래가 살짝 그늘
    if (fd * farK > 0.0) {
      float mott = vnoise(xz * 0.07) * 0.55 + vnoise(xz * 0.21 + 3.0) * 0.45;
      alb = mix(alb, mix(vec3(0.018, 0.03, 0.014), vec3(0.05, 0.07, 0.03), mott), fd * farK * 0.95 * (1.0 - gRock * 0.6));
    }
    alb *= 1.0 - 0.15 * fd * (1.0 - farK);
#endif
  }
  if (gSand > 0.0) {
    vec3 sandCol = vec3(0.56, 0.46, 0.34) * (0.9 + 0.12 * vnoise(xz * 3.1) + 0.1 * vnoise(xz * 0.37));
    // 젖은 모래: 파도가 닿는 곳 (물 끝 바로 뒤는 막 젖어 더 반짝임)
    float fresh;
    float tip = swashTip(xz, fresh);
    float band = 5.5 + (vnoise(vec2(alongShore(xz) * 0.05, 1.3)) - 0.5) * 3.5;
    gWet = 1.0 - smoothstep(band - 1.5, band + 1.5, c);
    gWet = max(gWet, 1.0 - smoothstep(0.0, 2.5, c - tip));
    gWet *= gSand;
    alb = mix(alb, sandCol, gSand) * mix(1.0, 0.5, gWet);
  }
  diffuseColor.rgb = alb;
}
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(0.95, 0.82, gRock), mix(0.9, 0.1, gWet), gSand);`)
      .replace('#include <normal_fragment_maps>', bump >= 3 ? `#include <normal_fragment_maps>
{
  vec2 xz = vWPos.xz;
  float fw = length(fwidth(xz));
  float e = max(0.03, fw * 0.5);
  vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  if (gSand > 0.01) {
    float b0 = sandBump(xz, fw), bx = sandBump(xz + vec2(e, 0.0), fw), bz = sandBump(xz + vec2(0.0, e), fw);
    wn = normalize(wn + vec3(b0 - bx, 0.0, b0 - bz) / e * gSand * (1.0 - 0.8 * gWet));
  }
  if (gSand < 0.99 && fw < 12.0) {
    float e2 = max(0.15, fw * 0.5);
    float b0 = landBump(xz, fw), bx = landBump(xz + vec2(e2, 0.0), fw), bz = landBump(xz + vec2(0.0, e2), fw);
    wn = normalize(wn + vec3(b0 - bx, 0.0, b0 - bz) / e2 * (1.0 - gSand) * (1.0 - smoothstep(2.0, 12.0, fw)));
  }
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}` : `#include <normal_fragment_maps>
{
  // 굴곡 높이 b를 한 번만 재고, 화면에서 옆 픽셀과의 차이로 법선을 기울임 (Mikkelsen 2010)
  vec2 xz = vWPos.xz;
  float fw = length(fwidth(xz));
  float b = 0.0;
  if (gSand > 0.01) b += sandBump(xz, fw) * gSand * (1.0 - 0.8 * gWet);
  if (gSand < 0.99 && fw < 12.0) b += landBump(xz, fw) * (1.0 - gSand) * (1.0 - smoothstep(2.0, 12.0, fw));
  vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 dpx = dFdx(vWPos), dpy = dFdy(vWPos);
  float dbx = dFdx(b), dby = dFdy(b);
  vec3 r1 = cross(dpy, wn), r2 = cross(wn, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dbx * r1 + dby * r2);
  wn = normalize(abs(det) * wn - g);
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}`);
  };
  return m;
}
