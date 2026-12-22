// 빠르게 (v0.139, 모습 그대로): 그래픽이 약한 컴퓨터(인텔 HD 4600)에서 잰 무거운 셈을 줄임
import * as THREE from 'three';
import { NOISE_GLSL } from './sky.js';
import { bake } from '../warm.js';

// 1) 땅·풀의 얼룩 무늬(vnoise): 픽셀마다 네 점을 셈하던 것 → 처음에 한 번 그려 둔 256×256 그림을 한 번 읽음.
//    그림 = 같은 hash12 값이라 256칸 안은 예전과 같은 무늬, 그 밖은 되풀이 (가장 잔 무늬도 80m마다라 안 보임)
const N = 256, VN = { value: null };
const FN = /float vnoise\(vec2 p\) \{[\s\S]*?\n\}/;
const FN_TEX = `uniform sampler2D tVN;
float vnoise(vec2 p) { vec2 i = floor(p), f = p - i; return textureLod(tVN, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${N}.0, 0.0).r; }`;
// 켜기 (재질을 만들기 전에). 안 부르면 noiseTex는 아무것도 안 함
export function bakeNoise(renderer) {
  if (VN.value) return; // (맵을 바꿔도 같은 그림)
  const rt = new THREE.WebGLRenderTarget(N, N, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `${NOISE_GLSL}\nvoid main() { gl_FragColor = vec4(hash12(floor(gl_FragCoord.xy)), 0.0, 0.0, 1.0); }` });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q);
  bake(() => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(was); });
  VN.value = rt.texture; rt._keep = rt.texture._keep = true;
}
export function noiseTex(material) {
  if (!VN.value) return material;
  return wrap(material, 'vn', (sh) => { sh.uniforms.tVN = VN; sh.vertexShader = sh.vertexShader.replace(FN, FN_TEX); sh.fragmentShader = sh.fragmentShader.replace(FN, FN_TEX); });
}

// 2) 딱딱한 부품(차): 점마다 뼈 하나만 따라감 → 뼈 행렬을 네 번 읽어 섞던 것을 한 번만
const RIGID = [
  ['#include <skinbase_vertex>', '#ifdef USE_SKINNING\nmat4 boneMatX = getBoneMatrix( skinIndex.x );\n#endif'],
  ['#include <skinnormal_vertex>', '#ifdef USE_SKINNING\nmat4 skinMatrix = bindMatrixInverse * boneMatX * bindMatrix;\nobjectNormal = ( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;\n#ifdef USE_TANGENT\nobjectTangent = ( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;\n#endif\n#endif'],
  ['#include <skinning_vertex>', '#ifdef USE_SKINNING\ntransformed = ( bindMatrixInverse * ( boneMatX * ( bindMatrix * vec4( transformed, 1.0 ) ) ) ).xyz;\n#endif'],
];
function oneBone(g) { // 점마다 첫 뼈만 쓰나
  if (g.userData.oneBone === undefined) { const w = g.attributes.skinWeight; let ok = !!w; for (let i = 0; ok && i < w.count; i++) ok = w.getY(i) === 0 && w.getX(i) > 0.99; g.userData.oneBone = ok; }
  return g.userData.oneBone;
}
export function rigidSkin(root) {
  const use = new Map();
  root.traverse((o) => { if (o.isSkinnedMesh) for (const m of [].concat(o.material)) use.set(m, (use.get(m) ?? true) && oneBone(o.geometry)); });
  for (const [m, ok] of use) if (ok && !m.userData.rigid) { m.userData.rigid = true; wrap(m, 'b1', (sh) => { for (const [a, b] of RIGID) sh.vertexShader = sh.vertexShader.replace(a, b); }); }
}

// 재질에 셰이더 고치기를 하나 더 얹음 (이미 있는 것 다음에)
function wrap(m, key, fn) {
  const prev = m.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey'), k0 = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { prev.call(m, sh, r); fn(sh); };
  m.customProgramCacheKey = () => `${own ? k0.call(m) : prev.toString()}-${key}`; // (기본 키는 onBeforeCompile 글이라 얹기 전 것으로)
  m.needsUpdate = true;
  return m;
}
