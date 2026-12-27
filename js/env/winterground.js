// 겨울 산장 땅 (v0.143): 달빛 받은 눈밭(잔물결·반짝임) · 가파른 곳은 바위 · 언 호수(짙은 얼음 + 금 + 쌓인 눈, 달과 오로라가 비침) · 먼 숲·산은 푸른 밤안개
import * as THREE from 'three';

export const NIGHT = { hor: [0.012, 0.026, 0.068], zen: [0.0022, 0.0062, 0.025], moon: [0.6, 0.77, 1.0], sun: 0.56, exposure: 1.05, fog: 5200, fill: { body: [0.32, 0.335, 0.385], rim: [0.048, 0.08, 0.128] } }; // 하늘 아래·위 색, 달빛 색·세기, 노출, 안개 거리(m)

// 달이 얼음에 비친 빛: 하얗게 날아가지 않게 눌러 줌
export const SOFT_GLSL = 'vec3 softSpec(vec3 c) { return c * 0.55 / (1.0 + dot(c, vec3(0.33)) * 1.5); }';
const GLSL = /* glsl */ `
varying vec3 vWPos; varying vec3 vWNor; varying float vIce;
uniform sampler2D tN; uniform float uTime;
${SOFT_GLSL}
float gWet; float gSnow; float gB;
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;
export const FOG_GLSL = (col) => `{ float fd = length(vWPos - cameraPosition); float fk = 1.0 - exp(-pow(fd / ${NIGHT.fog.toFixed(1)}, 1.25)); ${col} = mix(${col}, vec3(${NIGHT.hor.join(',')}) * 0.9, fk); }`;

export function makeSnowGround(shared, noise, { fine = true } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.defines = fine ? { FINE: 1 } : {};
  m.customProgramCacheKey = () => `snow-ground-${fine ? 1 : 0}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.tN = { value: noise }; s.uniforms.uTime = shared.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor; varying float vIce; attribute float aIce;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNor = normalize(mat3(modelMatrix) * objectNormal); vIce = aIce;')
      .replace('#include <project_vertex>', 'vec3 wpc = (modelMatrix * vec4(transformed, 1.0)).xyz;\nfloat dcv = length(wpc.xz - cameraPosition.xz);\ntransformed.y -= dcv * dcv / 12720000.0;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <map_fragment>', `
  vec2 xz = vWPos.xz; float slope = 1.0 - normalize(vWNor).y, fw = length(fwidth(xz));
  vec4 nA = texture2D(tN, xz / 900.0), nB = texture2D(tN, xz / 64.0 + 0.37);
  vec3 alb = mix(vec3(0.66, 0.73, 0.84), vec3(0.83, 0.88, 0.95), clamp(nB.r * 0.7 + nB.a * 0.5 - 0.1, 0.0, 1.0));
  float rock = smoothstep(0.34, 0.5, slope + (nB.g - 0.5) * 0.34);
  alb = mix(alb, mix(vec3(0.055, 0.065, 0.085), vec3(0.13, 0.14, 0.17), nB.b), rock);
  // 멀리 있는 숲: 짙은 얼룩 (가까이는 진짜 전나무)
  float far = smoothstep(520.0, 900.0, length(xz - cameraPosition.xz)), wood = smoothstep(0.44, 0.56, nA.g + (nB.r - 0.5) * 0.16) * (1.0 - smoothstep(150.0, 330.0, vWPos.y)) * far * (1.0 - rock * 0.7);
  alb = mix(alb, mix(vec3(0.035, 0.055, 0.06), vec3(0.16, 0.2, 0.24), smoothstep(0.45, 0.75, nB.b)), wood * 0.85);
  gB = (nB.a * 0.55 + texture2D(tN, xz / 13.0).a * 0.22) * (1.0 - smoothstep(0.25, 1.6, fw));
  // 언 호수: 쌓인 눈 얼룩 사이로 짙은 얼음
  gWet = 0.0;
  if (vIce > 0.002) {
    float ice = smoothstep(0.35, 0.62, vIce), drift = smoothstep(0.47, 0.6, texture2D(tN, xz / 170.0 + 0.11).r * 0.62 + nB.r * 0.38);
    vec2 q = xz / 27.0 + (nB.ga - 0.5) * 0.25; float c1 = abs(texture2D(tN, q * 0.5).r - 0.5), c2 = abs(texture2D(tN, q * 1.15 + 0.4).g - 0.5);
    float crack = (1.0 - smoothstep(0.0, 0.010 + fw * 0.01, c1)) * 0.9 + (1.0 - smoothstep(0.0, 0.007 + fw * 0.01, c2)) * 0.5;
    vec3 ic = mix(vec3(0.018, 0.052, 0.085), vec3(0.05, 0.12, 0.17), nB.g) + vec3(0.2, 0.27, 0.33) * crack * (1.0 - smoothstep(0.12, 0.9, fw));
    gWet = ice * (1.0 - drift); alb = mix(alb, ic, gWet); gB *= 1.0 - gWet;
  }
  diffuseColor.rgb = alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.86, 0.3, gWet);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz), dpx = dFdx(vWPos), dpy = dFdy(vWPos); float b = gB * 0.42, dbx = dFdx(b), dby = dFdy(b);
    vec3 r1 = cross(dpy, wn), r2 = cross(wn, dpx); float det = dot(dpx, r1); wn = normalize(abs(det) * wn - sign(det) * (dbx * r1 + dby * r2)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = softSpec(reflectedLight.directSpecular);')
      .replace('#include <opaque_fragment>', `
#ifdef FINE
  { vec2 g = floor(vWPos.xz * 26.0); float gl = h12(g), d = length(vWPos - cameraPosition); // 눈 반짝임: 보는 자리가 바뀌면 다른 알갱이가 빛남
    gl = step(0.9965, fract(gl + dot(cameraPosition.xz, vec2(0.13, 0.17)) * (0.4 + gl))) * (1.0 - smoothstep(6.0, 26.0, d)) * (1.0 - gWet); outgoingLight += vec3(1.3, 1.5, 1.9) * gl; }
#endif
  ${FOG_GLSL('outgoingLight')}
#include <opaque_fragment>`);
  };
  return m;
}
