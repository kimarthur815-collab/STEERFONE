// 사막 협곡 무늬 그림 (v0.117): 절벽 바위 · 땅(모래·자갈·갈라진 흙) · 지층 색 띠. 땅 셰이더(ground.js DESERT)와 바위 아치가 같이 씀
// 그림은 tools/desert-tex.py가 만듦 (이어 붙여도 티 안 남). 불러오기 전엔 밋밋한 한 점짜리로 그림
import * as THREE from 'three';
import { asset } from '../assets.js';

export const TEX = { rock: 24, ground: 10, strata0: 10, strataH: 160 }; // 한 장 크기(m), 지층 띠가 덮는 높이(m부터 몇 m)

// 지층: [이 높이(m)부터, 색(선형 albedo)] 아래 → 위. 협곡 바닥 18m, 절벽 위 66m, 2단 절벽 끝 134m — js/desert.js steps와 맞춤
//   아래는 밤빛 사암 → 짙은 붉은 절벽 → 분홍 셰일 → 주황 절벽 → 크림 갓돌, 2단은 붉은 층층 → 큰 주황 절벽 → 크림빛 꼭대기
const LAYERS = [
  [10, 0.27, 0.12, 0.07], [23, 0.33, 0.12, 0.055], [28, 0.37, 0.115, 0.045], [33, 0.30, 0.085, 0.04], [35, 0.42, 0.15, 0.06],
  [40, 0.36, 0.17, 0.105], [43.5, 0.30, 0.095, 0.05], [45, 0.46, 0.19, 0.075], [50, 0.40, 0.14, 0.055], [53.5, 0.43, 0.235, 0.13], [55, 0.37, 0.12, 0.05],
  [58, 0.27, 0.095, 0.055], [60, 0.41, 0.18, 0.08], [63, 0.47, 0.285, 0.165], [66.5, 0.38, 0.17, 0.085],
  [70, 0.33, 0.10, 0.045], [74, 0.40, 0.145, 0.06], [77, 0.29, 0.085, 0.04], [79, 0.42, 0.16, 0.065], [83, 0.34, 0.11, 0.05], [87, 0.36, 0.17, 0.11],
  [91, 0.44, 0.165, 0.065], [99, 0.39, 0.13, 0.05], [102, 0.45, 0.17, 0.065], [109, 0.35, 0.15, 0.09], [114, 0.43, 0.2, 0.1],
  [119, 0.48, 0.3, 0.175], [127, 0.43, 0.24, 0.13], [130, 0.52, 0.35, 0.215], [137, 0.4, 0.2, 0.1], [150, 0.45, 0.27, 0.15], [160, 0.42, 0.19, 0.09],
];
const enc = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
function strataTexture() {
  const n = 512, d = new Uint8Array(n * 4);
  let seed = 41;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let k = 0, thin = 1, left = 0;
  for (let i = 0; i < n; i++) {
    const h = TEX.strata0 + (i / n) * TEX.strataH;
    while (k < LAYERS.length - 1 && LAYERS[k + 1][0] <= h) k++;
    const a = LAYERS[k], b = LAYERS[Math.min(LAYERS.length - 1, k + 1)];
    const t = Math.min(1, Math.max(0, (h - (b[0] - 0.5)) / 0.5)); // 층 사이는 0.5m에 걸쳐 바뀜
    if (left-- <= 0) { thin = 0.86 + 0.26 * rnd(); left = Math.floor(1 + rnd() * 5); } // 층 안의 얇은 줄
    for (let c = 0; c < 3; c++) d[i * 4 + c] = enc((a[c + 1] + (b[c + 1] - a[c + 1]) * t) * thin);
    d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const dot = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };

// 반환: { tRock, tGnd, tStrata, uni (셰이더 uniform들 — 그림이 오면 value만 바뀜), ready }
let _set = null;
export function desertTextures(aniso = 4) {
  if (_set) return _set;
  const uni = { tRock: { value: dot(128, 128, 128) }, tGnd: { value: dot(129, 125, 140) }, tStrata: { value: strataTexture() } };
  const load = (name, u) => new Promise((ok) => {
    new THREE.TextureLoader().load(asset(`assets/desert/${name}.jpg`), (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
      u.value = t; ok();
    }, undefined, () => { console.warn('desert texture', name); ok(); });
  });
  _set = { uni, ready: Promise.all([load('rock', uni.tRock), load('ground', uni.tGnd)]) };
  return _set;
}

// 절벽 바위 (땅·아치 같이): 색과 기울기. nm 세계 법선, p 세계 위치, hw 지층 높이(살짝 흔든 것)
//   옆면 무늬를 동서·남북 두 방향에서 붙임 — 낮은 등급은 더 정면인 쪽 하나만 (이음매는 층이 이어져서 거의 안 보임)
export const ROCK_GLSL = /* glsl */ `
uniform sampler2D tRock, tStrata;
vec3 desertRock(vec3 p, vec3 nm, float hw, out vec3 bend) {
  vec2 aw = abs(nm.xz);
  vec2 uvA = vec2(p.z, hw) / ${TEX.rock.toFixed(1)}, uvB = vec2(p.x, hw) / ${TEX.rock.toFixed(1)};
#ifdef ROCK2
  aw = aw * aw; aw = aw * aw; aw /= aw.x + aw.y + 1e-5;
  vec3 a = texture2D(tRock, uvA).rgb, b = texture2D(tRock, uvB).rgb;
  vec3 r = a * aw.x + b * aw.y;
  bend = vec3((b.g - 0.502) * aw.y, r.b - 0.502, (a.g - 0.502) * aw.x) * 2.0;
#else
  bool sx = aw.x > aw.y;
  vec2 uv = sx ? uvA : uvB, dx = sx ? dFdx(uvA) : dFdx(uvB), dy = sx ? dFdy(uvA) : dFdy(uvB);
  vec3 r = textureGrad(tRock, uv, dx, dy).rgb;
  bend = vec3(sx ? 0.0 : r.g - 0.502, r.b - 0.502, sx ? r.g - 0.502 : 0.0) * 2.0;
#endif
  vec3 c = texture2D(tStrata, vec2((hw - ${TEX.strata0.toFixed(1)}) / ${TEX.strataH.toFixed(1)}, 0.5)).rgb;
  return c * (r.r * 2.0);
}
`;
