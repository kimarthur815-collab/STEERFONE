// 가까운 풀: 카메라 둘레 격자에 풀포기 카드(십자 두 장)를 GPU가 직접 심음 (CPU 일 없음)
// 격자는 세상에 고정(카메라가 움직여도 풀이 미끄러지지 않음), 자리마다 흔들어 놓고, 땅 높이·도로·모래·바위는 지형 표로 확인
// 색은 땅 셰이더와 같은 식(landCover)이라 멀어지며 땅 색에 자연스럽게 녹아듦. 해를 등지면 풀잎이 빛남
import * as THREE from 'three';
import { NOISE_GLSL } from './sky.js';
import { COAST_GLSL } from './coast.js';
import { LANDCOVER_GLSL } from './ground.js';

export const GRASS = {
  height: [0.32, 0.62], // 풀포기 높이 (m)
  width: 0.7,
  sway: 0.07, // 끝이 흔들리는 정도 (m, '살짝')
};

function grassTexture(size = 256) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = c.getContext('2d');
  let a = 9;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  g.lineCap = 'round';
  // 풀잎: 아래 가운데 근처에서 위로 휘어 올라감. 밝기만 다르게(색은 셰이더가 땅 색으로)
  for (let i = 0; i < 70; i++) {
    const x0 = size * (0.3 + r() * 0.4), y0 = size;
    const lean = (r() - 0.5) * size * 0.7;
    const h = size * (0.45 + r() * 0.53);
    const x1 = x0 + lean, y1 = y0 - h;
    const mx = x0 + lean * 0.25, my = y0 - h * 0.6;
    const v = 120 + r() * 135;
    const grad = g.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, `rgb(${v * 0.45},${v * 0.45},${v * 0.4})`);
    grad.addColorStop(1, `rgb(${v},${v},${v * 0.92})`);
    g.strokeStyle = grad;
    g.lineWidth = size * (0.012 + r() * 0.012);
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
    if (r() < 0.25) { // 이삭
      g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.8})`;
      g.beginPath(); g.ellipse(x1, y1 + size * 0.03, size * 0.012, size * 0.045, Math.atan2(lean, h) * 0.5, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Grass {
  // T: 지형(buildTerrain), roadClear: 이보다 도로 중심에 가까우면 안 심음(m), forest: 땅 재질과 같은 숲 지도 { tex, cx, cy, span }
  // grid: 한 변 풀포기 수, cell: 칸 크기(m) → 덮는 반경 ≈ grid × cell / 2
  constructor(T, { roadClear = 6.3, grid = 96, cell = 0.6, forest = null, shared }) {
    // 지형 표: R = 높이, G = 도로까지 거리
    const n = T.nx * T.ny, data = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) {
      data[k * 2] = T.h[k];
      const gx = k % T.nx, gy = (k / T.nx) | 0;
      data[k * 2 + 1] = Math.min(9999, T.roadDist(T.x0 + gx * T.cell, T.y0 + gy * T.cell));
    }
    const tex = new THREE.DataTexture(data, T.nx, T.ny, THREE.RGFormat, THREE.FloatType);
    tex.needsUpdate = true;
    const geo = new THREE.BufferGeometry();
    // 십자 카드 두 장 (아래 가운데가 원점, 높이 1, 너비 1)
    const P = [], U = [], I = [];
    for (let k = 0; k < 2; k++) {
      const a = (k * Math.PI) / 2, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5;
      const b = P.length / 3;
      P.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz);
      U.push(0, 0, 1, 0, 1, 1, 0, 1);
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.setIndex(I);
    const map = grassTexture();
    const back = Math.ceil(grid * 0.14); // 카메라 뒤로 심는 줄 수 (축에서 45° 벗어나 봐도 화면 옆 끝까지 닿게)
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
    m.customProgramCacheKey = () => `grass-${forest ? 1 : 0}`;
    if (forest) m.defines = { FOREST: 1 };
    const uniforms = {
      tTerrain: { value: tex },
      uTer: { value: new THREE.Vector4(T.x0, T.y0, T.cell, 0) },
      uTerN: { value: new THREE.Vector2(T.nx, T.ny) },
      uGrid: { value: grid }, uCell: { value: cell }, uBack: { value: back },
      uRoadClear: { value: roadClear },
      uSize: { value: new THREE.Vector3(GRASS.height[0], GRASS.height[1], GRASS.width) },
      uSway: { value: GRASS.sway },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms, { uTime: shared.uTime });
      if (forest) {
        sh.uniforms.tForest = { value: forest.tex };
        sh.uniforms.uForest = { value: new THREE.Vector4(forest.cx, forest.cy, forest.span, 0) };
      }
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tTerrain;
uniform vec4 uTer;
uniform vec2 uTerN;
uniform float uGrid, uCell, uRoadClear, uSway, uTime, uBack;
uniform vec3 uSize;
#ifdef FOREST
uniform sampler2D tForest;
uniform vec4 uForest;
#endif
varying vec3 vWPos;
varying vec3 vGCol;
varying float vTip;
${NOISE_GLSL}
${COAST_GLSL}
${LANDCOVER_GLSL}
vec2 terr(vec2 P) {
  vec2 g = (P - uTer.xy) / uTer.z;
  vec2 gi = clamp(floor(g), vec2(0.0), uTerN - 2.0);
  vec2 f = clamp(g - gi, 0.0, 1.0);
  ivec2 i = ivec2(gi);
  vec2 a = texelFetch(tTerrain, i, 0).rg, b = texelFetch(tTerrain, i + ivec2(1, 0), 0).rg;
  vec2 c = texelFetch(tTerrain, i + ivec2(0, 1), 0).rg, d = texelFetch(tTerrain, i + ivec2(1, 1), 0).rg;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`)
        .replace('#include <beginnormal_vertex>', `
vec3 gWP; vec3 objectNormal;
{
  float id = float(gl_InstanceID);
  vec2 camP = vec2(cameraPosition.x, -cameraPosition.z);
  // (v0.101 빠르게, 모습 그대로) 보는 쪽 축을 따라 가까운 줄부터 (앞의 풀에 가린 뒤 풀은 안 칠하게). 뒤쪽은 uBack줄만
  vec2 fw2 = -vec2(viewMatrix[0].z, -viewMatrix[2].z); // 카메라가 보는 쪽 (x 동쪽, y 북쪽)
  fw2 = abs(fw2.x) > abs(fw2.y) ? vec2(sign(fw2.x), 0.0) : vec2(0.0, fw2.y < 0.0 ? -1.0 : 1.0);
  vec2 cell = floor(camP / uCell) + fw2 * (floor(id / uGrid) - uBack) + vec2(fw2.y, fw2.x) * (mod(id, uGrid) - floor(uGrid * 0.5));
  vec2 rnd = vec2(hash12(cell), hash12(cell + 17.31));
  vec2 P = (cell + rnd) * uCell;
  vec2 xz = vec2(P.x, -P.y);
  vec2 tr = terr(P);
  // 도로 위·끝보다 먼 곳·화면 밖(1.5m 여유)인 포기는 여기서 그만 (땅 덮개 셈이 무거움)
  vec4 gc = projectionMatrix * (viewMatrix * vec4(P.x, tr.x + 0.3, -P.y, 1.0));
  vec2 gm = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 1.5;
  bool gOn = tr.y >= uRoadClear && length(P - camP) < uGrid * uCell * 0.475 && gc.w > -1.5 && abs(gc.x) < gc.w + gm.x && abs(gc.y) < gc.w + gm.y;
  if (!gOn) { gWP = vec3(P.x, tr.x - 0.04, -P.y); vWPos = gWP; vGCol = vec3(0.0); vTip = 0.0; objectNormal = vec3(0.0, 1.0, 0.0); }
  else {
  float e = 1.5;
  float hx = terr(P + vec2(e, 0.0)).x - terr(P - vec2(e, 0.0)).x, hy = terr(P + vec2(0.0, e)).x - terr(P - vec2(0.0, e)).x;
  vec3 nrm = normalize(vec3(-hx, 2.0 * e, hy)); // 세계 법선 (three z = -Y)
  float slope = 1.0 - nrm.y;
  float fd = 0.0;
#ifdef FOREST
  fd = texture2D(tForest, vec2(xz.x - uForest.x, -xz.y - uForest.y) / uForest.z + 0.5).r;
#endif
  float rock, bush;
  vGCol = landCover(xz, slope, nrm, fd, tr.x, 1.0, rock, bush);
  float c = landDist(xz);
  float sand = (1.0 - smoothstep(2.7, 3.7, tr.x + (vnoise(xz * 0.15) - 0.5) * 0.9)) * (1.0 - smoothstep(38.0, 62.0, c));
  vec2 g = (P - uTer.xy) / uTer.z;
  float inside = step(1.0, g.x) * step(1.0, g.y) * step(g.x, uTerN.x - 2.0) * step(g.y, uTerN.y - 2.0);
  float d = length(P - camP);
  float R = uGrid * uCell * 0.5;
  // 풀 많은 곳·적은 곳 (얼룩) — 덤불 무리 안은 땅 셰이더 덤불이 맡음
  float patchy = smoothstep(0.12, 0.42, vnoise(xz * 0.23) * 0.7 + rnd.x * 0.3);
  float keep = inside * step(uRoadClear, tr.y) * (1.0 - sand) * (1.0 - smoothstep(0.2, 0.6, rock)) * (1.0 - bush * 0.8) * patchy
    * (1.0 - smoothstep(R * 0.7, R * 0.95, d));
  float hgt = mix(uSize.x, uSize.y, hash12(cell + 3.7)) * keep;
  float wid = uSize.z * mix(0.9, 1.4, rnd.y) * step(0.001, keep);
  float ang = hash12(cell + 9.1) * 6.2831853;
  float ca = cos(ang), sa = sin(ang);
  vec3 lp = vec3(position.x * ca - position.z * sa, position.y, position.x * sa + position.z * ca);
  vec3 wp = vec3(P.x, tr.x - 0.04, -P.y) + vec3(lp.x * wid, lp.y * hgt, lp.z * wid);
  // 바람: 끝만 살짝
  float ph = dot(xz, vec2(0.23, 0.31));
  wp.xz += vec2(0.196, -0.98) * uSway * position.y * position.y * (0.6 + 0.4 * sin(uTime * 2.1 + ph) + 0.25 * sin(uTime * 5.3 + ph * 2.7));
  gWP = wp;
  vWPos = wp;
  vTip = position.y;
  objectNormal = normalize(mix(nrm, vec3(0.0, 1.0, 0.0), 0.25)); // 땅과 같은 빛 (풀은 조금 더 위를 봄)
  }
}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = gWP;')
        .replace('#include <project_vertex>', `vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
gl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', `#if defined( USE_ENVMAP ) || defined( USE_SHADOWMAP )
vec4 worldPosition = vec4(transformed, 1.0);
#endif`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(objectNormal, 0.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vWPos;
varying vec3 vGCol;
varying float vTip;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb *= vGCol * 2.7 * mix(0.7, 1.15, vTip);`)
        .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
vec3 normal = normalize(vNormal);
vec3 nonPerturbedNormal = normal;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 Ls = directionalLights[0].direction;
  vec3 Vv = normalize(vViewPosition);
  float back = pow(saturate(dot(-Vv, Ls)), 4.0);
  reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.0, 0.95, 0.6) * RECIPROCAL_PI * back * 1.8 * vTip;
}
#endif`);
    };
    this.mesh = new THREE.InstancedMesh(geo, m, grid * (Math.floor(grid / 2) + back + 1));
    this.mesh.frustumCulled = false;
    this.material = m;
    this.radius = grid * cell * 0.5;
  }
}
