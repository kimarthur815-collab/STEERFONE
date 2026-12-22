// 나무: 모양(treegen.js) → three 지오메트리, 재질(줄기 무늬·잎 빛 비침·바람), 먼 나무용 그림(임포스터) 굽기
// 가까운 나무 = 진짜 모양, 멀어지면 8방향에서 미리 찍어 둔 그림판으로 자연스럽게(점점이 섞어) 바뀜
import * as THREE from 'three';
import { makeTree, SPECIES } from './treegen.js';
import { leafTextureSteps } from './treetex.js';
import { ask } from '../crew.js';
import { NOISE_GLSL } from './sky.js';
import { bake } from '../warm.js';
import { run } from '../steps.js';

export const TREE = {
  variants: 5, // 종류마다 모양 수 (사용자 결정)
  frames: 8, // 먼 나무 그림: 방향 수
  pad: 0.04, // 그림 칸 가장자리 여백 (밉맵 번짐 방지)
  windDir: [0.196, -0.98], // 바다 → 육지 쪽 (three 좌표 x, z) — 바닷바람
  transl: { cards: 0.9, palm: 1.4 }, // 잎 빛 비침 세기 (임시값)
};

// ---------- 셰이더 조각 ----------
const WIND_GLSL = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDir;
// w: x 줄기 흔들림(m), y 가지 휨(m), z 위상, w 잎 떨림. ip = 나무 밑동(세계)
vec3 treeWind(vec4 w, vec3 ip, vec3 p) {
  float ph = dot(ip.xz, vec2(0.021, 0.017));
  float t = uTime;
  float gust = 0.55 + 0.3 * sin(t * 0.37 + ph * 0.7) + 0.15 * sin(t * 1.1 + ph);
  float sway = (sin(t * 1.25 + ph) * 0.6 + sin(t * 2.1 + ph * 1.7) * 0.25) * gust + 0.35 * gust;
  vec3 o = vec3(uWindDir.x, 0.0, uWindDir.y) * (w.x * sway);
  float bf = sin(t * 2.6 + w.z * 6.2832 + ph) * 0.7 + sin(t * 4.3 + w.z * 12.0) * 0.3;
  o += vec3(uWindDir.x, 0.35, uWindDir.y) * (w.y * bf * gust);
  float k = dot(p, vec3(3.1, 2.7, 1.9));
  o += vec3(sin(t * 9.0 + w.z * 47.0 + k), sin(t * 11.0 + k * 1.3), sin(t * 8.0 + w.z * 23.0 + k * 0.7)) * (w.w * 0.025 * gust);
  return o;
}
`;
// 화면 점 무늬 (가까운 나무 ↔ 먼 그림을 점점이 섞을 때)
const DITHER_GLSL = /* glsl */ `
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
// 줄기 무늬 높이(0 = 갈라진 틈, 1 = 겉껍질) · 색 (선형). BARK 0 해송 · 1 사이프러스 · 2 야자수
const BARK_GLSL = /* glsl */ `
float barkH(vec2 uv) {
#if BARK == 0
  vec2 p = vec2(uv.x * 2.2, uv.y * 1.1);
  float n = vnoise(p * vec2(1.0, 0.55) + vnoise(p * 0.7) * 1.5);
  float f = abs(n * 2.0 - 1.0);
  return smoothstep(0.0, 0.3, f) * (0.75 + 0.25 * vnoise(p * 4.0));
#elif BARK == 1
  vec2 p = vec2(uv.x * 5.0, uv.y * 0.6);
  float n = vnoise(p + vec2(vnoise(p * vec2(0.3, 2.0)) * 1.5, 0.0)) * 0.7 + vnoise(p * vec2(2.3, 1.7)) * 0.3;
  return smoothstep(0.22, 0.78, n);
#elif BARK == 3
  // 바위: 큰 얼룩 + 잔결 + 갈라진 금
  float n = vnoise(uv * 2.0) * 0.6 + vnoise(uv * 7.0) * 0.3 + vnoise(uv * 19.0) * 0.1;
  float crack = smoothstep(0.0, 0.07, abs(vnoise(uv * vec2(1.3, 3.1) + 4.0) - 0.5));
  return n * (0.45 + 0.55 * crack);
#else
  float r = fract(uv.y / 0.09 + (vnoise(vec2(uv.x * 3.0, uv.y * 2.0)) - 0.5) * 0.25);
  float ring = smoothstep(0.0, 0.14, r) * (1.0 - smoothstep(0.72, 1.0, r) * 0.55);
  return ring * (0.8 + 0.2 * vnoise(vec2(uv.x * 9.0, uv.y * 30.0)));
#endif
}
vec3 barkAlbedo(float h, vec2 uv) {
  float v = 0.85 + 0.3 * vnoise(uv * vec2(1.3, 0.4));
#if BARK == 0
  return mix(vec3(0.018, 0.016, 0.015), vec3(0.085, 0.074, 0.066) * v, h);
#elif BARK == 1
  return mix(vec3(0.045, 0.034, 0.025), vec3(0.2, 0.18, 0.16) * v, h);
#elif BARK == 3
  vec3 base = mix(vec3(0.15, 0.12, 0.09), vec3(0.42, 0.35, 0.27), h) * v;
  float lich = smoothstep(0.74, 0.82, vnoise(uv * 3.3 + 7.0)); // 바닷가 바위의 주황 지의류
  return mix(base, vec3(0.4, 0.22, 0.05), lich * 0.55);
#else
  return mix(vec3(0.08, 0.07, 0.055), vec3(0.26, 0.24, 0.2) * v, h);
#endif
}
`;

// 해 그림자 (빛 비침도 그림자 속에선 없게). lights_fragment_end 뒤에서 씀
const SUNSHADOW_GLSL = /* glsl */ `
float sunShadowK = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
{
  DirectionalLightShadow ds = directionalLightShadows[ 0 ];
  sunShadowK = receiveShadow ? getShadow( directionalShadowMap[ 0 ], ds.shadowMapSize, ds.shadowIntensity, ds.shadowBias, ds.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
}
#endif
`;
// 밉맵 단계 (텍스처 좌표·크기로)
const MIP_GLSL = /* glsl */ `
float mipOf(vec2 uv, vec2 size) {
  vec2 dx = dFdx(uv * size), dy = dFdy(uv * size);
  return max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
}
`;

// 나무 재질 공통 (정점): 바람 + 지구 곡률 + 가까운/먼 섞임 정도
function treeVertex(sh) {
  // 깊이 미리 그리기와 색 그리기가 똑같은 깊이를 내야 해서 (EQUAL 비교)
  sh.vertexShader = 'invariant gl_Position;\n' + sh.vertexShader;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
attribute vec4 wind;
attribute vec2 misc;
uniform vec4 uFade; // 이 거리에서 나타나기 시작·다 나타남, 사라지기 시작·다 사라짐 (점점이 섞음)
uniform vec3 uViewPos; // 진짜 카메라 위치 (그림자 패스에서도 같은 나무를 고르게)
varying vec3 vWPos;
varying vec2 vMisc;
varying vec2 vBUv;
varying float vFadeIn;
varying float vFadeOut;
${WIND_GLSL}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec3 iP = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float dCam = length(iP.xz - uViewPos.xz);
  vec3 wo = treeWind(wind, iP, position);
  wo.y -= dCam * dCam / 12720000.0;
  mat3 im = mat3(instanceMatrix);
  transformed += transpose(im) * wo / dot(im[0], im[0]);
  vFadeIn = smoothstep(uFade.x, uFade.y, dCam);
  vFadeOut = 1.0 - smoothstep(uFade.z, uFade.w, dCam);
  vMisc = misc;
  vBUv = uv;
}`)
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
}

function treeFragmentHead(sh, extra = '', dither = true) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vWPos;
varying vec2 vMisc;
varying vec2 vBUv;
varying float vFadeIn;
varying float vFadeOut;
${DITHER_GLSL}
${NOISE_GLSL}
${MIP_GLSL}
${extra}`)
    .replace('#include <clipping_planes_fragment>', dither ? `#include <clipping_planes_fragment>
{
  float n = ign(gl_FragCoord.xy);
  if (n < 1.0 - vFadeIn || n >= vFadeOut) discard;
}` : '#include <clipping_planes_fragment>');
}

// 잎 깊이 미리 그리기 (색은 안 씀): 알파 자르기·점 섞임은 여기서만
export function makeLeafPrepass(kind, map, shared) {
  const m = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false });
  m.customProgramCacheKey = () => `tree-leafpre-${kind}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    treeVertex(sh);
    treeFragmentHead(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.a *= 1.0 + mipOf(vMapUv, vec2(textureSize(map, 0))) * 0.3;`);
  };
  return m;
}

// 줄기·가지 재질 (나무 종류마다): 무늬 색 + 잔굴곡(화면 미분 범프)
export function makeBarkMaterial(species, shared) {
  const bark = species === 'rock' ? 3 : SPECIES.indexOf(species);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, vertexColors: true });
  m.defines = { BARK: bark };
  m.customProgramCacheKey = () => `tree-bark-${bark}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    treeVertex(sh);
    treeFragmentHead(sh, BARK_GLSL);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
float gBarkH = barkH(vBUv);
diffuseColor.rgb = mix(diffuseColor.rgb, barkAlbedo(gBarkH, vBUv), vMisc.y) * vMisc.x;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float fw = length(fwidth(vBUv));
  float b = gBarkH * (BARK == 3 ? 0.05 : 0.018) * vMisc.y * (1.0 - smoothstep(0.08, 0.4, fw));
  vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  vec3 dpx = dFdx(vWPos), dpy = dFdy(vWPos);
  float dbx = dFdx(b), dby = dFdy(b);
  vec3 r1 = cross(dpy, wn), r2 = cross(wn, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dbx * r1 + dby * r2);
  wn = normalize(abs(det) * wn - g);
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectSpecular *= vMisc.x;`);
  };
  return m;
}

// 잎 재질: 알파 자르기(밉맵에서 덜 듬성해지게 보정), 양면 같은 법선(덩어리 조명), 해를 등진 잎이 빛나는 빛 비침
// prepass: 잎을 먼저 깊이만 그리고(makeLeafPrepass) 이 재질은 깊이가 같은 픽셀만 칠함 → 겹친 잎을 여러 번 계산하지 않음
// glow(v0.117 사막 마른 풀): 뒤에서 비친 빛의 색 (기본은 초록 잎)
export function makeLeafMaterial(kind, map, shared, { a2c = false, prepass = false, glow = 'vec3(0.9, 1.25, 0.6)', transl = TREE.transl[kind] } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff, map, roughness: kind === 'palm' ? 0.55 : 0.7, metalness: 0, vertexColors: true,
    side: THREE.DoubleSide, alphaTest: prepass ? 0 : 0.5, alphaToCoverage: a2c && !prepass,
  });
  if (prepass) { m.depthFunc = THREE.EqualDepth; m.depthWrite = false; }
  m.customProgramCacheKey = () => `tree-leaf-${kind}-${a2c ? 1 : 0}-${prepass ? 1 : 0}-${glow}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    sh.uniforms.uTransl = { value: transl };
    treeVertex(sh);
    treeFragmentHead(sh, 'uniform float uTransl;', !prepass);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.a *= 1.0 + mipOf(vMapUv, vec2(textureSize(map, 0))) * 0.3;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= vMisc.x;`)
      .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
vec3 normal = normalize( vNormal );
vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  // 해를 등지고 잎을 보면 잎을 지난 햇빛이 노랗게 비침 + 뒤에서 오는 빛이 조금 스며듦
  vec3 Ls = directionalLights[0].direction;
  vec3 Vv = normalize(vViewPosition);
  float back = pow(saturate(dot(-Vv, Ls)), 3.0);
  float wrap = saturate(dot(-normal, Ls) * 0.5 + 0.5);
  vec3 tc = diffuseColor.rgb * ${glow};
  ${SUNSHADOW_GLSL}
  reflectedLight.directDiffuse += directionalLights[0].color * tc * RECIPROCAL_PI * (back * 2.0 + 0.3 * wrap) * vMisc.y * uTransl * mix(0.15, 1.0, sunShadowK);
}
#endif
reflectedLight.indirectSpecular *= vMisc.x;`);
  };
  return m;
}

// 그림자 패스용 깊이 재질: 같은 바람·거리 섞임·잎 알파 (안 그러면 그림자가 나무와 따로 놂)
export function makeTreeDepth(map, shared, key) {
  const m = new THREE.MeshDepthMaterial({ map, alphaTest: map ? 0.5 : 0, side: map ? THREE.DoubleSide : THREE.FrontSide });
  m.customProgramCacheKey = () => `tree-depth-${key}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared);
    treeVertex(sh);
    treeFragmentHead(sh);
    if (map) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.a *= 1.0 + mipOf(vMapUv, vec2(textureSize(map, 0))) * 0.3;`);
  };
  return m;
}

export function toGeometry(a) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
  g.setAttribute('wind', new THREE.BufferAttribute(a.wind, 4));
  g.setAttribute('misc', new THREE.BufferAttribute(a.misc, 2));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere();
  return g;
}

// ---------- 굽기 재질 (빛 없이: 색 / 법선) ----------
const BAKE_VERT = /* glsl */ `
attribute vec2 misc;
attribute vec3 color;
varying vec2 vUv; varying vec2 vMisc; varying vec3 vCol; varying vec3 vNor;
void main() {
  vUv = uv; vMisc = misc; vCol = color; vNor = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
function bakeMaterial(kind, pass, map, bark) {
  const leaf = kind !== 'bark';
  return new THREE.ShaderMaterial({
    defines: { BARK: bark },
    uniforms: { map: { value: map } },
    vertexShader: BAKE_VERT,
    fragmentShader: /* glsl */ `
${NOISE_GLSL}
${BARK_GLSL}
${MIP_GLSL}
uniform sampler2D map;
varying vec2 vUv; varying vec2 vMisc; varying vec3 vCol; varying vec3 vNor;
void main() {
  vec3 alb; float a = 1.0, th = 0.0;
  ${leaf ? `vec4 t = texture2D(map, vUv);
  a = t.a * (1.0 + mipOf(vUv, vec2(textureSize(map, 0))) * 0.3);
  alb = t.rgb * vCol * vMisc.x; th = vMisc.y;` : `alb = mix(vCol, barkAlbedo(barkH(vUv), vUv), vMisc.y) * vMisc.x;`}
  ${pass === 'color' ? (leaf ? 'gl_FragColor = vec4(alb, a);' : 'gl_FragColor = vec4(alb, 1.0);')
    : `if (a < 0.5) discard;
  vec3 n = normalize(vNor) * (gl_FrontFacing || ${leaf ? 'true' : 'false'} ? 1.0 : -1.0);
  gl_FragColor = vec4(n * 0.5 + 0.5, th);`}
}`,
    side: leaf ? THREE.DoubleSide : THREE.FrontSide,
    alphaToCoverage: leaf && pass === 'color',
    transparent: false,
  });
}

// ---------- 나무 세트 ----------
const windUniforms = () => ({ uTime: { value: 0 }, uWindDir: { value: new THREE.Vector2(...TREE.windDir) }, uFade: { value: new THREE.Vector4(-2, -1, 74, 90) }, uViewPos: { value: new THREE.Vector3() } });
export class TreeKit {
  // opts: { leafTex: 잎 텍스처 크기, impCell: 먼 나무 그림 한 칸 크기(px), a2c: 알파→커버리지(MSAA 있을 때) }
  // impBlend: 먼 나무 그림 두 방향을 섞기 (폰은 한 방향만 → 텍스처 읽기 절반)
  // later: 부르는 쪽이 _build()를 한 단계씩 돌림 (화면이 안 멈추게)
  constructor(renderer, o = {}) { const it = this._build(renderer, o); if (o.later) this.steps = it; else run(it); }
  *_build(renderer, { leafTex = 1024, impCell = 256, a2c = false, impBlend = true, leafDensity = 1, midDensity = 0.22, bare = false, later = false } = {}) {
    this.renderer = renderer;
    this.impBlend = impBlend;
    if (bare) { this.uniforms = windUniforms(); return; } // (v0.161 숲 나무가 없는 맵 — 사막·겨울: 바람 값만)
    const cv = (later && (yield ask('leaf', leafTex))) || (yield* leafTextureSteps(leafTex)); // (js/scene.js가 맵을 만들기 시작할 때 일꾼에게 시켜 둠)
    const mk = (c, repeatV) => {
      const t = c.d ? Object.assign(new THREE.DataTexture(new Uint8Array(c.d.buffer), c.w, c.h), { flipY: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }) : new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (repeatV) t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    };
    this.tex = { cards: mk(cv.cards, false), palm: mk(cv.palm, true), clumps: mk(cv.clumps, false) };
    // 가까운 나무 재질들이 같이 쓰는 값
    this.uniforms = windUniforms();
    // 중간 거리 모양은 나타나고 사라지는 거리만 다름
    this.uniforms1 = { ...this.uniforms, uFade: { value: new THREE.Vector4(74, 90, 400, 450) } };
    this.bark = Object.fromEntries(SPECIES.map((s) => [s, makeBarkMaterial(s, this.uniforms)]));
    const pp = { a2c, prepass: true };
    this.leaf = { cards: makeLeafMaterial('cards', this.tex.cards, this.uniforms, pp), palm: makeLeafMaterial('palm', this.tex.palm, this.uniforms, pp) };
    this.leafPre = { cards: makeLeafPrepass('cards', this.tex.cards, this.uniforms), palm: makeLeafPrepass('palm', this.tex.palm, this.uniforms) };
    this.bark1 = Object.fromEntries(SPECIES.map((s) => [s, makeBarkMaterial(s, this.uniforms1)]));
    // 중간 거리 나무는 화면에서 작아 겹침 계산보다 정점 수가 더 비쌈 → 깊이 미리 그리기 없이 알파 자르기만
    this.leaf1 = { cards: makeLeafMaterial('cards', this.tex.clumps, this.uniforms1, { a2c }), palm: makeLeafMaterial('palm', this.tex.palm, this.uniforms1, { a2c }) };
    this.barkDepth = Object.fromEntries(SPECIES.map((s) => [s, makeTreeDepth(null, this.uniforms, `bark-${s}`)]));
    this.leafDepth = { cards: makeTreeDepth(this.tex.cards, this.uniforms, 'cards'), palm: makeTreeDepth(this.tex.palm, this.uniforms, 'palm') };
    // 모양들: 종류 × 모양 수
    this.variants = [];
    for (const s of SPECIES) {
      for (let i = 0; i < TREE.variants; i++) {
        const t = makeTree(s, i, { leafDensity }); yield;
        const t1 = makeTree(s, i, { leafDensity, lod: 1, lodDensity: midDensity }); yield;
        this.variants.push({
          species: s, index: i, radius: t.radius, height: t.height, leafTex: t.leafTex,
          bark: toGeometry(t.bark), leaf: toGeometry(t.leaf),
          barkMat: this.bark[s], leafMat: this.leaf[t.leafTex],
          barkDepth: this.barkDepth[s], leafDepth: this.leafDepth[t.leafTex],
          bark1: toGeometry(t1.bark), leaf1: toGeometry(t1.leaf), barkMat1: this.bark1[s], leafMat1: this.leaf1[t.leafTex],
          leafPre: this.leafPre[t.leafTex],
        });
      }
    }
    this.impCell = impCell;
    this.bakeImpostors();
  }

  // 먼 나무 그림 굽기: 모양마다 8방향, 정사영. 색(sRGB) + 법선(나무 기준) 두 장
  // 한 칸씩 MSAA로 그려서(가장자리 부드럽게) 큰 그림판에 옮김. 밉맵은 마지막에 한 번
  bakeImpostors() {
    const r = this.renderer, F = TREE.frames, rows = this.variants.length, C = this.impCell;
    const atlasOpts = { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false };
    const colRT = new THREE.WebGLRenderTarget(F * C, rows * C, { ...atlasOpts, colorSpace: THREE.SRGBColorSpace });
    const norRT = new THREE.WebGLRenderTarget(F * C, rows * C, atlasOpts);
    const cellOpts = { samples: 4, type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.LinearFilter, depthBuffer: true };
    const cellCol = new THREE.WebGLRenderTarget(C, C, { ...cellOpts, colorSpace: THREE.SRGBColorSpace });
    const cellNor = new THREE.WebGLRenderTarget(C, C, cellOpts);
    const copyMat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: null } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tex; varying vec2 vUv; void main() { gl_FragColor = texture2D(tex, vUv); }',
      depthTest: false, depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat);
    quad.frustumCulled = false;
    const copyScene = new THREE.Scene();
    copyScene.add(quad);
    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const mats = {};
    const matFor = (kind, pass, v) => {
      const key = `${kind}-${pass}-${v.species}`;
      if (!mats[key]) mats[key] = bakeMaterial(kind, pass, kind === 'bark' ? null : this.tex[v.leafTex], SPECIES.indexOf(v.species));
      return mats[key];
    };
    this.impInfo = this.variants.map((v) => { const y0 = -0.4, H = v.height - y0, k = 1 / (1 - 2 * TREE.pad), bot = y0 - (H * (k - 1)) / 2; return [v.radius * k, v.height + (H * (k - 1)) / 2 - bot, bot]; });
    bake(() => {
    const prevRT = r.getRenderTarget(), prevAuto = r.autoClear, prevCC = r.getClearColor(new THREE.Color()), prevCA = r.getClearAlpha();
    r.autoClear = false;
    for (const rt of [colRT, norRT]) { rt.texture.generateMipmaps = false; r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, false, false); }
    const passes = [[cellCol, colRT, 'color', new THREE.Color(0.035, 0.05, 0.025)], [cellNor, norRT, 'normal', new THREE.Color(0.5, 1.0, 0.5)]];
    const total = rows * F;
    let done = 0;
    this.variants.forEach((v, row) => {
      const R = v.radius, y0 = -0.4, H = v.height - y0;
      const k = 1 / (1 - 2 * TREE.pad);
      cam.left = -R * k; cam.right = R * k;
      cam.bottom = y0 - (H * (k - 1)) / 2; cam.top = v.height + (H * (k - 1)) / 2;
      cam.updateProjectionMatrix();
      for (let f = 0; f < F; f++) {
        const a = (f / F) * Math.PI * 2;
        cam.position.set(Math.cos(a) * 60, 0, Math.sin(a) * 60);
        cam.lookAt(0, 0, 0);
        cam.updateMatrixWorld();
        done++;
        for (const [cell, atlas, pass, clear] of passes) {
          const bark = new THREE.Mesh(v.bark, matFor('bark', pass, v));
          const leaf = new THREE.Mesh(v.leaf, matFor('leaf', pass, v));
          scene.add(bark, leaf);
          r.setRenderTarget(cell);
          r.setClearColor(clear, 0);
          r.clear(true, true, false);
          r.render(scene, cam);
          scene.remove(bark, leaf);
          copyMat.uniforms.tex.value = cell.texture;
          atlas.viewport.set(f * C, row * C, C, C);
          if (done === total) atlas.texture.generateMipmaps = true; // 마지막에 밉맵 한 번
          r.setRenderTarget(atlas);
          r.render(copyScene, cam);
        }
      }
    });
    r.setRenderTarget(prevRT);
    r.autoClear = prevAuto;
    r.setClearColor(prevCC, prevCA);
    if (r.warm) return; // (셰이더만 시켜 두는 차례 — 진짜로 그린 뒤에 버림)
    for (const m of Object.values(mats)) m.dispose();
    copyMat.dispose();
    quad.geometry.dispose();
    cellCol.dispose();
    cellNor.dispose();
    });
    this.impColor = colRT.texture;
    this.impNormal = norRT.texture;
    this.impRTs = [colRT, norRT];
  }

  // 먼 나무 그림의 그림자 패스 재질: 판이 해(그림자 카메라) 쪽을 봄
  impostorDepthMaterial(shared, lod) {
    const m = new THREE.MeshDepthMaterial({ map: this.impColor, alphaTest: 0.5, side: THREE.DoubleSide });
    m.customProgramCacheKey = () => 'tree-impostor-depth';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, lod);
      sh.uniforms.uImp = { value: this._impInfoV };
      this._impVertex(sh, 'cameraPosition');
      sh.vertexShader = sh.vertexShader.replace('  vWPos = wp;\n}', '  vWPos = wp;\n#ifdef USE_MAP\n  vMapUv = vUvA;\n#endif\n}');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying float vFadeIn; varying float vFadeOut;
${DITHER_GLSL}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  float n = ign(gl_FragCoord.xy);
  if (n < 1.0 - vFadeIn || n >= vFadeOut) discard;
}`);
    };
    return m;
  }

  // 먼 나무 재질 (MeshStandardMaterial이라 가까운 나무·땅과 같은 빛). 인스턴스 속성 aVar = 모양 번호
  // 먼 나무 그림의 정점 (카메라 쪽을 보는 판). face = 판이 바라볼 점(GLSL 식)
  _impVertex(sh, face) {
    const F = TREE.frames, rows = this.variants.length;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute float aVar;
uniform vec4 uImp[16];
uniform vec4 uImpLod; // x 시작(가까운 나무 끝), y 섞이는 폭, z 끝, w 끝 섞이는 폭
uniform vec3 uViewPos;
varying vec3 vWPos;
varying vec2 vUvA; varying vec2 vUvB; varying float vBlend;
varying float vFadeIn; varying float vFadeOut;
varying vec3 vAx; varying vec3 vAz;
${WIND_GLSL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec3 iP = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  mat3 im = mat3(instanceMatrix);
  float sc = length(im[0]);
  vAx = im[0] / sc; vAz = im[2] / sc;
  vec4 info = uImp[int(aVar + 0.5)];
  vec3 toC = ${face} - iP; // 보통은 카메라 쪽, 그림자 패스에선 해 쪽을 봄
  float dCam = length(uViewPos.xz - iP.xz);
  vec2 tc = toC.xz / max(length(toC.xz), 1e-3);
  float a = atan(dot(tc, vAz.xz), dot(tc, vAx.xz));
  float f = mod(a / (6.2831853 / ${F}.0) + ${F}.0, ${F}.0);
  float f0 = mod(floor(f${this.impBlend ? '' : ' + 0.5'}), ${F}.0);
  vBlend = f - floor(f);
  float f1 = mod(f0 + 1.0, ${F}.0);
  vec3 right = vec3(tc.y, 0.0, -tc.x);
  float u = position.x + 0.5, v = position.y;
  vec3 wp = iP + right * (position.x * 2.0 * info.x * sc) + vec3(0.0, (info.z + v * info.y) * sc, 0.0);
  wp.y -= dCam * dCam / 12720000.0;
  float pad = ${TREE.pad.toFixed(3)};
  vec2 cell = vec2(u, v);
  vUvA = (vec2(f0, aVar) + cell) / vec2(${F}.0, ${rows}.0);
  vUvB = (vec2(f1, aVar) + cell) / vec2(${F}.0, ${rows}.0);
  vFadeIn = smoothstep(uImpLod.x - uImpLod.y, uImpLod.x, dCam);
  vFadeOut = 1.0 - smoothstep(uImpLod.z - uImpLod.w, uImpLod.z, dCam);
  transformed = wp;
  vWPos = wp;
}`)
        .replace('#include <project_vertex>', `vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
gl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', `#if defined( USE_ENVMAP ) || defined( USE_SHADOWMAP )
vec4 worldPosition = vec4(transformed, 1.0);
#endif`);
  }

  impostorMaterial(shared, lod) {
    const F = TREE.frames, rows = this.variants.length;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.impColor, roughness: 0.8, metalness: 0, alphaTest: 0.5 });
    const info = this.impInfo.map(([R, H, y0]) => new THREE.Vector4(R, H, y0, 0));
    while (info.length < 16) info.push(new THREE.Vector4());
    this._impInfoV = info;
    const swayTop = this.variants.map((v) => (v.species === 'palm' ? 0.16 : 0.08));
    m.customProgramCacheKey = () => 'tree-impostor';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, lod);
      sh.uniforms.uImp = { value: info };
      sh.uniforms.tNormal = { value: this.impNormal };
      sh.uniforms.uTransl = { value: 1.0 };
      this._impVertex(sh, 'uViewPos');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tNormal;
uniform float uTransl;
varying vec3 vWPos;
varying vec2 vUvA; varying vec2 vUvB; varying float vBlend;
varying float vFadeIn; varying float vFadeOut;
varying vec3 vAx; varying vec3 vAz;
${DITHER_GLSL}
${MIP_GLSL}
float gThick;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  float n = ign(gl_FragCoord.xy);
  if (n < 1.0 - vFadeIn || n >= vFadeOut) discard;
}`)
        .replace('#include <map_fragment>', `
float gMip = min(mipOf(vUvA, vec2(textureSize(map, 0))), ${Math.log2(this.impCell) - 3}.0);
vec4 cc = textureLod(map, vUvA, gMip);
${this.impBlend ? 'cc = mix(cc, textureLod(map, vUvB, gMip), vBlend);' : ''}
diffuseColor.rgb *= cc.rgb;
diffuseColor.a = cc.a * (1.0 + gMip * 0.15);`)
        .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
vec4 nn = textureLod(tNormal, vUvA, gMip);
${this.impBlend ? 'nn = mix(nn, textureLod(tNormal, vUvB, gMip), vBlend);' : ''}
vec3 nl = normalize(nn.xyz * 2.0 - 1.0);
gThick = nn.a;
vec3 nw = normalize(vAx * nl.x + vec3(0.0, nl.y, 0.0) + vAz * nl.z);
vec3 normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
vec3 nonPerturbedNormal = normal;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 Ls = directionalLights[0].direction;
  vec3 Vv = normalize(vViewPosition);
  float back = pow(saturate(dot(-Vv, Ls)), 3.0);
  float wrap = saturate(dot(-normal, Ls) * 0.5 + 0.5);
  vec3 tc = diffuseColor.rgb * vec3(0.9, 1.25, 0.6);
  reflectedLight.directDiffuse += directionalLights[0].color * tc * RECIPROCAL_PI * (back * 2.0 + 0.3 * wrap) * gThick * uTransl;
}
#endif`);
    };
    return m;
  }
}
