// 유령 차 모습 (v0.103): 진짜 탈것과 같은 그물에 반투명한 푸른 재질만 입힘. 그림자·충돌·연기 없음
// 속이 겹쳐 보이지 않게 깊이만 먼저 그리고(pre) 맨 앞 겉면만 칠함. 낮이든 밤이든 화면에서 같은 밝기로 보이게 노출을 거꾸로 나눔
import * as THREE from 'three';

export const GHOST_LOOK = {
  color: [0.62, 0.84, 1.0], body: 0.5, rim: 1.5, // 겉면 밝기 · 가장자리 밝기 (노출 뒤 밝기)
  alpha: [0.3, 0.85], // 가운데 · 가장자리 진하기
  fade: [2.5, 9], // 내 차·카메라에서 이만큼(m) 가까우면 거의 안 보임 → 이만큼 멀면 다 보임 (앞을 가리지 않게)
};

const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform sampler2D tAdapt;
uniform float uExpE, uNight, uKey, uBright;
uniform vec2 uRange;
varying vec3 vN, vV;
varying float vInv;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vN = transformedNormal; vV = -mvPosition.xyz;
  vec2 a = texelFetch(tAdapt, ivec2(0), 0).rg;
  vInv = 1.0 / max(1e-6, uExpE * exp2(clamp(log2(min(uKey / exp2(a.x), uBright / exp2(a.y)) / uExpE), uRange.x, uRange.y * (1.0 - uNight))));
}`;
const FRAG = /* glsl */ `
uniform vec3 uCol;
uniform vec2 uLum, uAl;
uniform float uA;
varying vec3 vN, vV;
varying float vInv;
void main() {
  float f = pow(1.0 - min(1.0, abs(dot(normalize(vN), normalize(vV)))), 1.8);
  gl_FragColor = vec4(uCol * (mix(uLum.x, uLum.y, f) * vInv), mix(uAl.x, uAl.y, f) * uA);
}`;

// post: 노출 값을 같이 씀 (js/env/post.js)
export function makeGhostMaterials(post) {
  const L = GHOST_LOOK, g = post.grade.uniforms;
  const uniforms = {
    tAdapt: { value: null }, uExpE: g.uExpE, uNight: g.uNight, uKey: g.uKey, uBright: g.uBright, uRange: g.uRange,
    uCol: { value: new THREE.Vector3(...L.color) }, uLum: { value: new THREE.Vector2(L.body, L.rim) }, uAl: { value: new THREE.Vector2(...L.alpha) }, uA: { value: 1 },
  };
  const mat = (o) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, ...o });
  const pre = mat({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), skin = mat({ depthWrite: false });
  pre.onBeforeRender = skin.onBeforeRender = () => { uniforms.tAdapt.value = post.meter.texture; };
  return { pre, skin, uniforms };
}

// 탈것 하나(CarLOD·ClassicCar·HorseCar)를 유령으로: 빛·그림자판처럼 빛을 더하는 것은 떼고, 나머지는 재질만 바꿈
export function ghostify(g, M) {
  const list = [], drop = [];
  g.traverse((o) => {
    if (o.isSprite || o.isPoints || o.isLine || o.isLight) { drop.push(o); return; }
    if (!o.isMesh) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    (m.isMeshBasicMaterial || m.blending !== THREE.NormalBlending || (m.isShaderMaterial && m.transparent) ? drop : list).push(o);
  });
  for (const o of drop) if (o.parent) o.parent.remove(o);
  for (const o of list) {
    let t;
    if (o.isSkinnedMesh) { t = new THREE.SkinnedMesh(o.geometry, M.pre); t.bindMode = o.bindMode; t.bind(o.skeleton, o.bindMatrix); if (o.boundingSphere) t.boundingSphere = o.boundingSphere; }
    else if (o.isInstancedMesh) { t = new THREE.InstancedMesh(o.geometry, M.pre, o.count); t.instanceMatrix = o.instanceMatrix; }
    else t = new THREE.Mesh(o.geometry, M.pre);
    t.frustumCulled = o.frustumCulled; t.renderOrder = 60; t.castShadow = t.receiveShadow = false; // (다른 반투명한 것들 다음에)
    o.material = M.skin; o.renderOrder = 61; o.castShadow = o.receiveShadow = false;
    o.add(t); // (보이기·움직임을 그대로 따라감)
  }
  return g;
}
