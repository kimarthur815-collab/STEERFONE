// 헤드라이트 빛 웅덩이: 차 앞 길·땅을 고르게 밝히는 게임식 빛 (실제 스포트라이트는 가까운 곳만 하얗게 날리고
// 비스듬한 길은 거의 못 밝혀서). 내 차 + AI 차 최대 4대. 도로·땅 재질에 끼워 넣음
import * as THREE from 'three';

export const MAX_LAMPS = 4; // (셰이더가 네 대를 vec4 하나로 셈 — 늘리려면 lampRel도)

// (v0.101 빠르게, 모습 그대로) 내 차 스포트라이트: 빛이 안 닿는 픽셀(낮엔 전부)은 재질 셈을 건너뜀 — three 기본은 꺼진 등도 다 셈함
{
  const C = THREE.ShaderChunk, key = 'lights_fragment_begin', s = C[key], at = s.indexOf('NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )'), call = 'RE_Direct( directLight, geometryPosition';
  const k = at < 0 ? -1 : s.indexOf(call, at);
  if (k > 0 && !s.includes('if ( directLight.visible ) RE_Direct')) C[key] = s.slice(0, k) + 'if ( directLight.visible ) ' + s.slice(k);
}

// 재질들이 같이 쓰는 uniforms
export function makeLampUniforms() {
  return {
    uLampP: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, 0, 0, 0)) }, // xyz 등 위치, w 켜진 정도
    uLampD: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, 0, -1, 0)) }, // xz 앞 방향
    uLampCol: { value: new THREE.Color(1.0, 0.82, 0.6).multiplyScalar(0.3) }, // 빛 색·세기: 푸른 저녁 색감 속에서도 따뜻한 흰빛으로 보이게 (임시값)
  };
}

// (v0.143 겨울 산장) 등불·창문 빛: 세상 좌표로 구워 둔 그림을 길·땅·나무·집이 같이 씀 — setGlow를 재질을 만들기 전에 부름
let GLOW = null;
export function setGlow(g) { GLOW = g; } // { tex, x0, y0, size } (게임 좌표) | null
const glowGLSL = () => (GLOW ? `
uniform sampler2D tGlow; uniform vec3 uGlow;
vec3 glowAt(vec3 wp) { vec2 u = (vec2(wp.x, -wp.z) - uGlow.xy) * uGlow.z; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) return vec3(0.0); vec4 g = texture2D(tGlow, u); return g.rgb * 0.52 * exp(-max(wp.y - g.a - 3.0, 0.0) * 0.22); }
` : 'vec3 glowAt(vec3 wp) { return vec3(0.0); }\n');
export const LAMP_GLSL = /* glsl */ `
uniform vec4 uLampP[${MAX_LAMPS}];
uniform vec4 uLampD[${MAX_LAMPS}];
uniform vec3 uLampCol;
// (v0.203 빠르게, 같은 셈) 네 대를 벡터 하나로 한꺼번에: along 앞으로 m · side 옆으로 m · up 등보다 높은 m
void lampRel(vec3 wp, out vec4 along, out vec4 side, out vec4 up) {
  vec4 X = wp.x - vec4(uLampP[0].x, uLampP[1].x, uLampP[2].x, uLampP[3].x), Z = wp.z - vec4(uLampP[0].z, uLampP[1].z, uLampP[2].z, uLampP[3].z);
  vec4 dx = vec4(uLampD[0].x, uLampD[1].x, uLampD[2].x, uLampD[3].x), dz = vec4(uLampD[0].z, uLampD[1].z, uLampD[2].z, uLampD[3].z);
  along = X * dx + Z * dz; side = X * dz - Z * dx; up = wp.y - vec4(uLampP[0].y, uLampP[1].y, uLampP[2].y, uLampP[3].y);
}
vec3 lampPools(vec3 wp) {
  vec3 E = glowAt(wp);
  vec4 on = vec4(uLampP[0].w, uLampP[1].w, uLampP[2].w, uLampP[3].w);
  if (on.x + on.y + on.z + on.w > 0.0) {
    vec4 along, side, up; lampRel(wp, along, side, up);
    vec4 w = 1.6 + 0.3 * max(along, 0.0); // 멀수록 넓게 퍼짐
    vec4 fade = exp(-side * side / (w * w) - max(vec4(0.0), along - 10.0) / 26.0);
    E += uLampCol * dot(on * fade, smoothstep(1.0, 6.0, along) * (1.0 - smoothstep(1.0, 3.5, up))); // (등보다 많이 높은 곳은 안 비춤)
  }
  return E;
}
`;

// (v0.102 아주 낮음) 간단한 빛: 해·스포트라이트·하늘빛의 퍼지는 빛만 (번들거림 셈 없음). 길·땅·나무처럼 거친 것에만 — 차는 그대로
// (v0.139) 낮음: 땅·풀·나무·덤불만 ('nature'), 길·가드레일은 그대로. 젖은 모래의 반짝임은 남김
const CHEAP = { on: false, nature: false };
export function setCheapLight(on, nature = false) { CHEAP.on = on; CHEAP.nature = nature; }
const SUN_GLSL = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
if ( dot( normal, directionalLights[ 0 ].direction ) > 0.0 ) // 햇빛의 번들거림은 남김 (해 질 녘 나무·비탈의 노을빛)
  reflectedLight.directSpecular += dot( normal, directionalLights[ 0 ].direction ) * directionalLights[ 0 ].color * BRDF_GGX( directionalLights[ 0 ].direction, geometryViewDir, normal, material );
#endif
`;
const WET_GLSL = /* glsl */ `
#ifdef USE_ENVMAP
if ( gWet > 0.01 ) reflectedLight.indirectSpecular += getIBLRadiance( geometryViewDir, normal, material.roughness ) * ( 0.04 + 0.9 * pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 5.0 ) ) * gWet;
#endif
`;
const CHEAP_GLSL = /* glsl */ `
vec3 geometryPosition = - vViewPosition, geometryNormal = normal, geometryViewDir = normalize( vViewPosition ), geometryClearcoatNormal = normal;
#if NUM_DIR_LIGHTS > 0
reflectedLight.directDiffuse += saturate( dot( normal, directionalLights[ 0 ].direction ) ) * directionalLights[ 0 ].color * RECIPROCAL_PI * ( material.diffuseColor + 0.013 );
#endif
#if NUM_SPOT_LIGHTS > 0
if ( spotLights[ 0 ].color.r > 0.0 ) {
  IncidentLight sl; getSpotLightInfo( spotLights[ 0 ], geometryPosition, sl );
  reflectedLight.directDiffuse += saturate( dot( normal, sl.direction ) ) * sl.color * RECIPROCAL_PI * material.diffuseColor;
}
#endif
#ifdef USE_ENVMAP
reflectedLight.indirectDiffuse += getIBLIrradiance( normal ) * RECIPROCAL_PI * ( material.diffuseColor + 0.032 ); // (더한 값: 빠진 번들거림만큼 하늘빛을 고르게)
#endif
`;

// MeshStandardMaterial에 빛 웅덩이를 더함 (이미 있는 onBeforeCompile과 함께)
export function addLampPools(material, uniforms, key = 'lamp', cheap = CHEAP.on || (CHEAP.nature && key !== 'lamp')) {
  const add = !cheap || CHEAP.on ? '' : SUN_GLSL + (key === 'lamp-ground' ? WET_GLSL : '');
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(material, sh, r);
    Object.assign(sh.uniforms, uniforms);
    if (GLOW) { sh.uniforms.tGlow = { value: GLOW.tex }; sh.uniforms.uGlow = { value: new THREE.Vector3(GLOW.x0, GLOW.y0, 1 / GLOW.size) }; }
    const hasW = sh.vertexShader.includes('varying vec3 vWPos;');
    if (!hasW) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;');
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${glowGLSL()}${LAMP_GLSL}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += lampPools(vWPos) * BRDF_Lambert(material.diffuseColor);');
    if (cheap) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', (add ? CHEAP_GLSL.replace('material.diffuseColor + 0.013', 'material.diffuseColor') : CHEAP_GLSL) + add).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '');
  };
  const prevKey = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${prevKey()}-${key}${cheap ? '-c' : ''}${GLOW ? '-g' : ''}`;
  return material;
}
