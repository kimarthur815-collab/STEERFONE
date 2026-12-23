// 클래식 (v0.077): 트리포(Tripo AI)로 만든 차·로봇 GLB 불러오기 (사용자가 트리포로 만들어 줌 — 줄이는 건 tools/tripo-prep.mjs)
// 트리포 좌표(앞 +z, 위 +y) → 게임 좌표(앞 +x, 위 +y, 오른쪽 +z), 크기 맞추고 바닥 y = 0, 가운데 x·z = 0
// 부품마다 '가운데에 놓인 손잡이(pivot)' 아래에 그물을 둠 → 손잡이만 옮기고 돌리고 키우면 됨
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../../vendor/addons/libs/meshopt_decoder.module.js';
import { asset, again } from '../assets.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const loadGLB = (url, onProgress) => again(() => new Promise((ok, no) => loader.load(asset(url), ok, onProgress, no)));

// fit: { length } (앞뒤 길이를 맞춤) 또는 { height } (키를 맞춤). base: 다른 GLB에서 구한 맞춤 행렬을 그대로 (같은 모델의 먼 모양 — v0.080)
export function partsOf(gltf, fit, base = null) {
  const src = gltf.scene;
  src.updateMatrixWorld(true);
  if (!base) {
    const box = new THREE.Box3().setFromObject(src), size = box.getSize(new THREE.Vector3());
    const k = fit.length ? fit.length / size.z : fit.height / size.y;
    // 돌림 +90°(y): 트리포 앞(+z) → +x. 크기 k. 바닥·가운데 맞춤
    base = new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(k, k, k));
    const b2 = box.clone().applyMatrix4(base), c2 = b2.getCenter(new THREE.Vector3());
    base.premultiply(new THREE.Matrix4().makeTranslation(-c2.x, -b2.min.y, -c2.z));
  }
  const root = new THREE.Group(), parts = [];
  const meshes = [];
  src.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    const full = base.clone().multiply(m.matrixWorld);
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(full), c = bb.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group(); pivot.name = m.name; pivot.position.copy(c);
    m.removeFromParent();
    m.matrixAutoUpdate = false;
    m.matrix.copy(full).premultiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    m.castShadow = m.receiveShadow = true;
    pivot.add(m);
    root.add(pivot);
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    parts.push({ name: m.name, pivot, mesh: m, c, size: bb.getSize(new THREE.Vector3()), tris });
  }
  root.updateMatrixWorld(true);
  return { root, parts, box: new THREE.Box3().setFromObject(root), base };
}

// ---------- 재질: 텍스처 밝기로 흰 페인트 ↔ 짙은 부분(유리·쇠)을 화소마다 나눔 ----------
// 트리포 텍스처는 색만 있어서(거칠기·금속 없음), 밝은 곳은 클리어코트 페인트, 어두운 곳은 dark 값으로
// tint (v0.080 게임 클래식 자리마다 색): 밝은(페인트) 곳에 곱하는 색 — 안 주면 흰색 (모든 재질이 같은 셰이더를 쓰게 늘 넣음)
export function tripoMaterial(map, { rough = 0.34, cc = 1, ccRough = 0.06, dark = { metal: 0, rough: 0.2, cc: 0.8 }, emissive = null, tint = null, emPow = 1 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: rough, metalness: 0, clearcoat: cc, clearcoatRoughness: ccRough, side: THREE.DoubleSide });
  if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveMap = map; m.emissiveIntensity = 0; }
  m.userData.dark = dark;
  m.userData.tint = tint || new THREE.Color(1, 1, 1);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDark = { value: new THREE.Vector3(dark.metal, dark.rough, dark.cc) };
    sh.uniforms.uTint = { value: m.userData.tint };
    sh.uniforms.uEmPow = { value: emPow };
    sh.fragmentShader = 'uniform vec3 uDark;\nuniform vec3 uTint;\nuniform float uEmPow;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n float paintK = smoothstep(0.08, 0.28, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));\n diffuseColor.rgb *= mix(vec3(1.0), uTint, paintK);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(uDark.x, metalnessFactor, paintK);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(uDark.y, roughnessFactor, paintK);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n #ifdef USE_CLEARCOAT\n material.clearcoat *= mix(uDark.z, 1.0, paintK);\n #endif')
      // (v0.084) 등 빛 = 텍스처 색의 emPow제곱 (v0.085: 뒷등만 2 — 붉은 렌즈 바탕은 덜, 빛 띠는 환하게. 앞등은 1 = 예전 그대로)
      .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\n vec4 emissiveColor = texture2D(emissiveMap, vEmissiveMapUv);\n totalEmissiveRadiance *= pow(emissiveColor.rgb, vec3(uEmPow));\n#endif');
  };
  m.customProgramCacheKey = () => 'tripo';
  return m;
}
export const plainMaterial = (map, rough, metal = 0) => new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal, side: THREE.DoubleSide });
