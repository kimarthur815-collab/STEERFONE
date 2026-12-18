// 사막 바위 재질 (v0.117): 절벽(ground.js)과 똑같은 지층 색·깨진 바위 무늬를 따로 선 바위(아치·뷰트·기둥·돌덩이)에도 — 세계 좌표로 붙여서 어디 서 있든 절벽과 층이 이어짐
import * as THREE from 'three';
import { ROCK_GLSL, TEX } from './deserttex.js';

// tex: desertTextures().uni, noise: 하늘의 잡음 그림, fine: 두 방향 무늬(중간·높음), loose: 굴러떨어진 돌 — 놓인 자리마다 다른 층의 색
export function makeRockMaterial(tex, noise, { fine = true, loose = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.defines = {};
  if (fine) m.defines.ROCK2 = 1;
  if (loose) m.defines.LOOSE = 1;
  m.customProgramCacheKey = () => `desert-rock-${fine ? 1 : 0}-${loose ? 1 : 0}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, tex, { tN: { value: noise } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vRN;\nvarying float vOff;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
{
  vec4 rp = vec4(transformed, 1.0); vec3 rn = objectNormal; vec3 o = vec3(0.0);
#ifdef USE_INSTANCING
  rp = instanceMatrix * rp; rn = mat3(instanceMatrix) * rn; o = instanceMatrix[3].xyz;
#endif
  vWPos = (modelMatrix * rp).xyz; vRN = normalize(mat3(modelMatrix) * rn + vec3(0.0, 1e-5, 0.0));
  vOff = 0.0;
#ifdef LOOSE
  vOff = fract(sin(dot(o.xz, vec2(12.9898, 78.233))) * 43758.5453) * 44.0;
#endif
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos;
varying vec3 vRN;
varying float vOff;
uniform sampler2D tGnd, tN;
vec3 rBend; float rTop;
${ROCK_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 n = normalize(vRN + vec3(0.0, 1e-5, 0.0));
  vec4 nB = texture2D(tN, vWPos.xz / 86.0 + 0.37);
  float hw = vWPos.y + vOff + (nB.r - 0.5) * 2.4;
  vec3 rock = desertRock(vWPos, n, hw, rBend);
  // 위를 보는 면·완만한 비탈: 붉은 흙과 부서진 돌
  rTop = smoothstep(0.62, 0.86, n.y + (nB.a - 0.5) * 0.3);
#ifdef LOOSE
  rTop *= 0.25;
#endif
  vec3 g3 = texture2D(tGnd, vWPos.xz / ${TEX.ground.toFixed(1)}).rgb;
  vec3 dirt = mix(vec3(0.33, 0.125, 0.056), vec3(0.45, 0.21, 0.1), nB.a) * mix(1.0, g3.g / 0.492, 0.8);
  dirt = mix(dirt, rock, 0.35);
  diffuseColor.rgb *= mix(rock, dirt, rTop);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  wn = normalize(wn + rBend * (1.15 * (1.0 - rTop)));
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}`);
  };
  return m;
}
