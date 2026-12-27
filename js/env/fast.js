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
  bake(() => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(was); }, true);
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

// 3) (v0.251 사용자가 고른 1번 "겨울에서 내 탈것이 까매요") 어두운 맵에서 탈것에만 닿는 은은한 빛: 등을 더 놓으면 모든 재질의 셰이더를 다시 만들어야 해서, 탈것 재질에만 셈 몇 개를 얹음.
//    보는 쪽에서 비추는 빛 + 하늘에서 내려오는 빛 (제 색 그대로), 둘레는 하늘빛으로 얇게. 세기는 맵마다 (FILL.value 0이면 예전과 똑같은 그림)
export const FILL = { value: new THREE.Vector3() }, RIM = { value: new THREE.Vector3() };
export function fillLight(root, k = 1) {
  const uK = { value: k };
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial && !m.userData.fill) { m.userData.fill = true; wrap(m, 'fl', (sh) => {
    sh.uniforms.uFillL = FILL; sh.uniforms.uRimL = RIM; sh.uniforms.uFillK = uK;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFillL, uRimL; uniform float uFillK;').replace('#include <opaque_fragment>', `{ float fnv = saturate( dot( normal, normalize( vViewPosition ) ) ), fup = dot( normal, viewMatrix[ 1 ].xyz ) * 0.5 + 0.5, frm = 1.0 - fnv;
  vec3 fdc = diffuseColor.rgb; fdc /= max( fdc.r, max( fdc.g, fdc.b ) ) + 0.35; // 어두운 색일수록 더 (하얀 차가 눈보다 밝아지지 않게)
  outgoingLight += uFillK * ( fdc * uFillL * ( 0.55 * fnv + 0.45 * fup ) + uRimL * ( frm * frm * frm ) * fup ); }\n#include <opaque_fragment>`); }); } });
}

// 재질에 셰이더 고치기를 하나 더 얹음 (이미 있는 것 다음에)
function wrap(m, key, fn) {
  const prev = m.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey'), k0 = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { prev.call(m, sh, r); fn(sh); };
  m.customProgramCacheKey = () => `${own ? k0.call(m) : prev.toString()}-${key}`; // (기본 키는 onBeforeCompile 글이라 얹기 전 것으로)
  m.needsUpdate = true;
  return m;
}

// (v0.202) 그물의 법선 셈을 배열에 바로 (three의 computeVertexNormals와 같은 차례·같은 값, 훨씬 빠름 — 맵을 만들 때 수십만 점)
const slow = THREE.BufferGeometry.prototype.computeVertexNormals;
THREE.BufferGeometry.prototype.computeVertexNormals = function () {
  const pa = this.attributes.position, I = this.index && this.index.array; let na = this.attributes.normal;
  if (!pa || !pa.isBufferAttribute || pa.itemSize !== 3 || pa.normalized || !(pa.array instanceof Float32Array) || !I || (na && (!na.isBufferAttribute || na.normalized || !(na.array instanceof Float32Array)))) { slow.call(this); return; }
  const P = pa.array, n = pa.count * 3;
  if (na && na.count === pa.count) na.array.fill(0); else this.setAttribute('normal', na = new THREE.BufferAttribute(new Float32Array(n), 3));
  const N = na.array;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, bx = P[b], by = P[b + 1], bz = P[b + 2];
    const ux = P[c] - bx, uy = P[c + 1] - by, uz = P[c + 2] - bz, vx = P[a] - bx, vy = P[a + 1] - by, vz = P[a + 2] - bz;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  for (let i = 0; i < n; i += 3) { const x = N[i], y = N[i + 1], z = N[i + 2], k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); N[i] = x * k; N[i + 1] = y * k; N[i + 2] = z * k; }
  na.needsUpdate = true;
};
