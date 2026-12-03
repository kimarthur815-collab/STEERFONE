// 땅 재질: 모래사장(마른 모래·젖은 모래 반사·물결무늬) + 그 뒤 땅(임시 색). 물리 기반(MeshStandardMaterial)에 셰이더를 덧붙임
import * as THREE from 'three';
import { NOISE_GLSL } from './sky.js';
import { COAST_GLSL } from './coast.js';
import { ATMO_GLSL } from './atmo.js';

// ocean.js의 파도 시간·물 끝 계산을 그대로 씀
import { WATER_GLSL_FOR_GROUND } from './ocean.js';

// bump: 3 = 옆을 두 번 더 재서 법선 (PC), 1 = 화면 미분으로 한 번만 (폰, 가벼움)
export function makeGroundMaterial(shared, { bump = 3 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.customProgramCacheKey = () => `steerfone-ground-${bump}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime;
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
float sandBump(vec2 p, float fw) {
  // 바람에 쓸린 낮은 둔덕 + 불규칙한 잔물결 + 모래 알갱이. 멀어서 픽셀보다 잘아지면 흐리게 (깜빡임 방지)
  float mound = vnoise(p * 0.33) * 0.03 + vnoise(p * 0.9 + 3.7) * 0.012;
  float w = vnoise(p * 0.7) * 6.0;
  float rip = (sin(dot(p, vec2(0.55, 0.83)) * 9.5 + w) * 0.5 + 0.5) * 0.0045 * (1.0 - smoothstep(0.05, 0.2, fw));
  float grain = vnoise(p * 24.0) * 0.0025 * (1.0 - smoothstep(0.01, 0.04, fw));
  return mound + rip + grain;
}
// 땅 잔굴곡 (덤불·돌 느낌)
float landBump(vec2 p, float fw) {
  return vnoise(p * 0.45) * 0.35 + vnoise(p * 1.7 + 5.1) * 0.12 * (1.0 - smoothstep(0.3, 1.2, fw));
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 xz = vWPos.xz;
  float c = landDist(xz);
  float n1 = vnoise(xz * 0.15), g1 = vnoise(xz * 3.1), g2 = vnoise(xz * 0.37);
  gSand = (1.0 - smoothstep(2.7, 3.7, vWPos.y + (n1 - 0.5) * 0.9)) * (1.0 - smoothstep(38.0, 62.0, c));
  vec3 sandCol = vec3(0.56, 0.46, 0.34) * (0.9 + 0.12 * g1 + 0.1 * g2);
  // 땅 (임시): 비탈은 바위, 나머지는 낮은 덤불·풀 빛. 나무·풀 종류는 나무 단계에서 정함
  float slope = 1.0 - normalize(vWNor).y;
  float n2 = vnoise(xz * 0.011), n3 = vnoise(xz * 0.043);
  gRock = smoothstep(0.3, 0.46, slope + (n1 - 0.5) * 0.14 + (n3 - 0.5) * 0.1) ;
  gRock = max(gRock, smoothstep(420.0, 700.0, vWPos.y + n2 * 120.0) * 0.7);
  vec3 scrub = mix(vec3(0.07, 0.09, 0.04), vec3(0.15, 0.14, 0.075), n2) * (0.75 + 0.35 * n3 + 0.15 * g1);
  vec3 rockCol = mix(vec3(0.2, 0.18, 0.16), vec3(0.3, 0.27, 0.23), n3) * (0.85 + 0.25 * g1);
  // 덤불 덩어리 (어두운 얼룩) · 마른 풀 자리 (밝은 얼룩): 가까울수록 또렷
  float fwL = length(fwidth(xz));
  float bush = 0.0;
  if (fwL < 6.0) bush = smoothstep(0.52, 0.72, vnoise(xz * 0.31) * 0.65 + vnoise(xz * 1.3 + 2.0) * 0.35) * (1.0 - smoothstep(1.0, 6.0, fwL));
  float dry = smoothstep(0.6, 0.85, vnoise(xz * 0.06 + 9.0)) * (1.0 - gRock);
  scrub = mix(scrub, vec3(0.2, 0.17, 0.1) * (0.85 + 0.3 * g1), dry * 0.7);
  scrub *= mix(1.0, 0.55, bush);
  vec3 landCol = mix(scrub, rockCol, gRock);
  // 젖은 모래: 파도가 닿는 곳 (물 끝 바로 뒤는 막 젖어 더 반짝임)
  float fresh;
  float tip = swashTip(xz, fresh);
  float band = 5.5 + (vnoise(vec2(alongShore(xz) * 0.05, 1.3)) - 0.5) * 3.5;
  gWet = 1.0 - smoothstep(band - 1.5, band + 1.5, c);
  gWet = max(gWet, 1.0 - smoothstep(0.0, 2.5, c - tip));
  gWet *= gSand;
  vec3 alb = mix(landCol, sandCol, gSand) * mix(1.0, 0.5, gWet);
  diffuseColor.rgb = alb;
}`)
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
  if (gSand < 0.99) {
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
  if (gSand < 0.99) b += landBump(xz, fw) * (1.0 - gSand) * (1.0 - smoothstep(2.0, 12.0, fw));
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
