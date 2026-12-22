// 차 재질: 클리어코트 도장(패널 틈 선 + 도색 그림), 탄소(직조 무늬), 유리(반사는 그대로, 속은 비침 + 가장자리 검은 띠),
// 고무 타이어(옆면 글씨), 휠·브레이크·등 등. 그림은 전부 캔버스로 직접 그림
import * as THREE from 'three';
import { PART } from './partlist.js';
import { drawLivery, drawBanner } from './livery.js';
import { ATLAS, drawLabels } from './labels.js';

function canvasTex(w, h, draw, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

// 정점 셰이더: 뼈 움직이기 전(제자리) 위치·법선을 넘김 → 도색·탄소 무늬가 차에 붙어 있게
// (v0.034: 떨어져 나간 조각은 뼈 없는 그물 → 부품 번호를 aPart로)
const VERT_PARS = /* glsl */ `
attribute float aCut;
attribute float aEdge;
#ifndef USE_SKINNING
attribute float aPart;
#endif
varying vec3 vObjPos;
varying vec3 vObjN;
varying float vCut;
varying float vEdge;
varying float vPart;`;
const VERT_MAIN = /* glsl */ `
vObjPos = position;
vObjN = normal;
vCut = aCut;
vEdge = aEdge;
#ifdef USE_SKINNING
vPart = skinIndex.x;
#else
vPart = aPart;
#endif`;
const FRAG_PARS = /* glsl */ `
varying vec3 vObjPos;
varying vec3 vObjN;
varying float vCut;
varying float vEdge;
varying float vPart;`;

function hookVert(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`);
}

// 찌그러짐 (v0.034): 박은 자리(최대 8곳)를 안쪽으로 밀고 법선도 그만큼 기울임 + 구김 결. 뼈 움직이기 전 좌표라 부품과 같이 움직임
export const DENT_N = 8;
const DENT_VERT = /* glsl */ `
uniform vec4 uDentP[${DENT_N}];
uniform vec4 uDentD[${DENT_N}];
uniform int uDentN;
varying float vDent;
vec3 dentAt(vec3 p, inout vec3 nrm, out float wsum) {
  vec3 disp = vec3(0.0);
  wsum = 0.0;
  for (int i = 0; i < ${DENT_N}; i++) {
    if (i >= uDentN) break;
    vec3 d = p - uDentP[i].xyz;
    float R = uDentP[i].w;
    float q = dot(d, d) / (R * R);
    if (q >= 1.0) continue;
    float f = 1.0 - q, w = f * f;
    vec3 D = uDentD[i].xyz;
    float depth = uDentD[i].w;
    float cr = 0.78 + 0.22 * sin(dot(p, vec3(31.0, 17.0, 23.0)) + float(i) * 1.7) * sin(dot(p, vec3(-13.0, 29.0, 19.0)));
    disp += D * (depth * w * cr);
    vec3 g = (-4.0 * f / (R * R)) * depth * cr * d; // 미는 양의 기울기
    vec3 gt = g - dot(g, nrm) * nrm;
    nrm = normalize(nrm - dot(D, nrm) * gt);
    wsum += w * depth / 0.12;
  }
  float k = min(wsum, 1.0) * 0.5; // 구김: 법선만 잘게 흔듦
  nrm = normalize(nrm + k * vec3(sin(p.y * 47.0 + p.z * 13.0), sin(p.z * 41.0 + p.x * 19.0), sin(p.x * 37.0 + p.y * 23.0)));
  return disp;
}`;
// 앞유리 금 (v0.034): 박힌 자리에서 거미줄처럼 (방사선 + 끊긴 고리), 최대 5곳
export const CRACK_N = 5;
const CRACK_FRAG = /* glsl */ `
uniform vec4 uCrack[${CRACK_N}];
uniform int uCrackN;
float crH(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float crackOne(vec2 p, vec4 c) {
  vec2 d = p - vec2(c.x, c.y * 1.18);
  float r = length(d), S = c.z;
  if (r > S * 1.05) return 0.0;
  float a = atan(d.y, d.x);
  float n = 9.0 + floor(c.w * 5.0);
  float u = a / 6.2831853 * n + c.w * 3.7;
  float k = floor(u + 0.5);
  float jit = (crH(k + c.w * 17.0) - 0.5) * 0.5;
  float wig = 0.12 * sin(r * 55.0 + k * 2.3) + 0.06 * sin(r * 130.0 + k * 5.1);
  float du = abs(u - k - jit - wig * (r / S));
  float dist = du * 6.2831853 * r / n;
  float len = S * (0.45 + 0.55 * crH(k * 3.1 + c.w * 9.0));
  float w = mix(0.0011, 0.00045, r / S);
  float px = fwidth(r) * 0.8 + 1e-5;
  float m = (1.0 - smoothstep(w, w + px, dist)) * step(r, len);
  for (int j = 0; j < 3; j++) {
    float rj = S * (0.16 + 0.24 * float(j)) * (1.0 + 0.1 * sin(a * 3.0 + c.w * 11.0 + float(j)));
    float on = step(0.45, crH(k * 7.3 + float(j) * 13.1 + c.w * 5.0));
    m = max(m, on * (1.0 - smoothstep(w * 0.9, w * 0.9 + px, abs(r - rj))));
  }
  m = max(m, 1.0 - smoothstep(S * 0.035, S * 0.05, r)); // 박힌 자리: 하얗게 부서짐
  m = max(m, (1.0 - smoothstep(0.0, S * 0.14, r)) * 0.45);
  return m;
}
float crackAt(vec2 p) {
  float m = 0.0;
  for (int i = 0; i < ${CRACK_N}; i++) { if (i >= uCrackN) break; m = max(m, crackOne(p, uCrack[i])); }
  return clamp(m, 0.0, 1.0);
}`;

// 세 방향 투영으로 그림 읽기 (uv 없이 차 좌표로)
const TRIPLANAR = /* glsl */ `
vec4 triSample(sampler2D tex, vec3 p, vec3 n, float scale) {
  vec3 w = pow(abs(n), vec3(6.0));
  w /= (w.x + w.y + w.z + 1e-5);
  vec4 a = texture2D(tex, p.zy * scale);
  vec4 b = texture2D(tex, p.xz * scale);
  vec4 c = texture2D(tex, p.xy * scale);
  return a * w.x + b * w.y + c * w.z;
}`;

// ---------- 그림들 ----------
// 탄소 2×2 능직: 실 다발이 엇갈리며 빛을 다르게 받음
// (비스듬한 거르기 aniso: 8이면 사용자 PC에서 내 차 뒤쪽 탄소만 한 장에 1ms 더 걸리는데, 결이 한 칸 3.5mm라 게임 거리에선 티가 안 남)
function carbonTex(aniso) {
  return canvasTex(256, 256, (g, w, h) => {
    const n = 16, s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const horiz = ((i + j) >> 1) % 2 === 0; // 능직: 두 칸씩 어긋남
        const v = horiz ? 24 : 20;
        const grd = horiz ? g.createLinearGradient(i * s, j * s, i * s, (j + 1) * s) : g.createLinearGradient(i * s, j * s, (i + 1) * s, j * s);
        grd.addColorStop(0, `rgb(${v - 3},${v - 3},${v - 2})`);
        grd.addColorStop(0.5, `rgb(${v + 3},${v + 3},${v + 4})`);
        grd.addColorStop(1, `rgb(${v - 3},${v - 3},${v - 2})`);
        g.fillStyle = grd;
        g.fillRect(i * s, j * s, s, s);
      }
    }
  }, { aniso });
}
// 벌집 그릴
function honeyTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#020203'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2a2c30'; g.lineWidth = 3.2;
    const r = w / 8, dx = r * Math.sqrt(3);
    for (let row = -1; row < 7; row++) {
      for (let col = -1; col < 6; col++) {
        const cx = col * dx + (row % 2 ? dx / 2 : 0), cy = row * r * 1.5;
        g.beginPath();
        for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
        g.closePath(); g.stroke();
      }
    }
  });
}
function honeyAlpha() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 5;
    const r = w / 8, dx = r * Math.sqrt(3);
    for (let row = -1; row < 7; row++) {
      for (let col = -1; col < 6; col++) {
        const cx = col * dx + (row % 2 ? dx / 2 : 0), cy = row * r * 1.5;
        g.beginPath();
        for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
        g.closePath(); g.stroke();
      }
    }
  }, { srgb: false });
}
// 타이어 옆면 글씨 (가상의 이름만): u = 둘레, v = 반지름 (위쪽 = 바깥 = 무늬 없음)
function tireTex() {
  return canvasTex(2048, 128, (g, w, h) => {
    g.fillStyle = '#1c1c1d'; g.fillRect(0, 0, w, h);
    // 고무 결 (가는 동심선)
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.012 + 0.012 * (i % 3)})`; g.fillRect(0, (i / 40) * h * 0.75, w, 1); }
    g.fillStyle = '#d8d8d4';
    g.font = 'bold 46px Arial, Helvetica, sans-serif';
    g.textBaseline = 'middle';
    for (const [x, txt] of [[40, 'STEERFONE  RACING  SLICK'], [1080, 'STEERFONE  RACING  SLICK']]) g.fillText(txt, x, h * 0.42);
    g.font = 'bold 22px Arial, Helvetica, sans-serif';
    g.fillStyle = '#9b9b98';
    for (const x of [760, 1800]) g.fillText('30/68 R18', x, h * 0.42);
  }, { aniso: 4 });
}
// 브레이크 원판 홈 (u = 둘레 × 8, v = 반지름)
function discTex() {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#8a8681'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, 0, 1, h); }
    g.strokeStyle = 'rgba(20,20,20,0.75)'; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const x = (i + 0.5) * (w / 4); g.beginPath(); g.moveTo(x, h * 0.95); g.quadraticCurveTo(x + 18, h * 0.5, x + 10, h * 0.05); g.stroke(); }
  });
}
// 뒷등 LED 줄무늬
function ledTex() {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let x = 0; x < w; x += 6) g.fillRect(x + 1, 4, 5, 30); // 위 줄: 촘촘한 LED
    g.fillStyle = '#5a5a5a';
    g.fillRect(0, 40, w, 16); // 아래 줄: 은은한 띠
  }, { srgb: true });
}

export function makeCarMaterials(renderer, { level = 'high' } = {}) {
  const high = level === 'high';
  const inside = high || level === 'fp'; // 차 안에서 볼 수 있음 → 몸통 안쪽 면도 그림
  const T = { carbon: carbonTex(inside ? 2 : 1), honey: honeyTex(), honeyA: honeyAlpha(), tire: tireTex(), disc: discTex(), led: ledTex() };
  T.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  T.blank.needsUpdate = true;
  T.banner = new THREE.CanvasTexture(drawBanner(512));
  T.banner.colorSpace = THREE.SRGBColorSpace;
  T.banner.anisotropy = 8;
  const mats = {};

  // 탄소: 세 방향 투영 직조 + 클리어코트
  mats.carbon = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.05 });
  mats.carbon.onBeforeCompile = (sh) => {
    hookVert(sh);
    sh.uniforms.tWeave = { value: T.carbon };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tWeave;\n${TRIPLANAR}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 cw = triSample(tWeave, vObjPos, vObjN, 18.0).rgb; diffuseColor.rgb *= cw * 0.95; }`);
  };
  mats.carbon.customProgramCacheKey = () => 'carbon';

  // 넓고 평평한 탄소 (스플리터·날개 끝판·디퓨저 지느러미): 하늘을 거울처럼 비추지 않게 무광
  mats.carbonMatte = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0.0 });
  mats.carbonMatte.onBeforeCompile = (sh) => {
    hookVert(sh);
    sh.uniforms.tWeave = { value: T.carbon };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tWeave;\n${TRIPLANAR}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 cw = triSample(tWeave, vObjPos, vObjN, 18.0).rgb; diffuseColor.rgb *= cw * 0.95; }`);
  };
  mats.carbonMatte.customProgramCacheKey = () => 'carbonMatte';
  // 짙은 회색 무광 도장 (뒤 아래 범퍼)
  mats.graphite = new THREE.MeshPhysicalMaterial({ color: 0x24262a, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  // 구멍 뚫린 벌집 망 (뒤 모서리: 뒷바퀴가 비쳐 보임)
  mats.meshCut = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.5, alphaMap: T.honeyA, alphaTest: 0.5, side: THREE.DoubleSide });
  T.honeyA.repeat.set(12, 12);
  mats.black = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.62 });
  mats.mesh = new THREE.MeshStandardMaterial({ map: T.honey, roughness: 0.55 });
  T.honey.repeat.set(12, 12);
  mats.housing = new THREE.MeshStandardMaterial({ color: 0x3a3e44, metalness: 0.75, roughness: 0.28 }); // 전조등 속: 짙은 은회색
  mats.projector = new THREE.MeshPhysicalMaterial({ color: 0x1b2530, roughness: 0.03, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.01 }); // 렌즈: 푸르스름한 유리 느낌
  mats.chrome = new THREE.MeshStandardMaterial({ color: 0xe2e4e8, metalness: 1, roughness: 0.12 });
  mats.lampHead = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.25, emissive: 0xf2f6ff, emissiveIntensity: 2.5 }); // 주간등: 늘 켜짐
  mats.lampTail = new THREE.MeshPhysicalMaterial({ color: 0x240404, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0xff0a04, emissiveMap: T.led, emissiveIntensity: 4.5 }); // 짙은 빨강 렌즈 + LED 줄 (빛 번짐이 생길 만큼)
  T.led.repeat.set(1, 1);
  mats.lampTail.onBeforeCompile = (sh) => {
    hookVert(sh);
    sh.uniforms.tLed = { value: T.led };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tLed;`)
      .replace('#include <emissivemap_fragment>', `{ vec3 led = texture2D(tLed, vec2(vObjPos.x * 12.0, vObjPos.y * 14.0)).rgb; totalEmissiveRadiance *= led; }`);
  };
  mats.lampTail.customProgramCacheKey = () => 'tail';
  mats.lampTail.emissiveMap = null;
  mats.tire = new THREE.MeshStandardMaterial({ map: T.tire, roughness: 0.9, color: 0xffffff });
  mats.rim = new THREE.MeshStandardMaterial({ color: 0x2c2e31, metalness: 0.8, roughness: 0.32 });
  mats.nut = new THREE.MeshStandardMaterial({ color: 0xa8120f, metalness: 0.75, roughness: 0.28 });
  mats.disc = new THREE.MeshStandardMaterial({ map: T.disc, color: 0xffffff, metalness: 0.85, roughness: 0.45 });
  mats.caliper = new THREE.MeshPhysicalMaterial({ color: 0xb3120f, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.1 });
  mats.exhaust = new THREE.MeshStandardMaterial({ color: 0x9a8670, metalness: 1, roughness: 0.32 });
  mats.mirror = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.02 });
  mats.interior = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
  // 운전자 헬멧: 차마다 바탕색 (helmetFor), 광택 코팅
  mats.helmet = new THREE.MeshPhysicalMaterial({ color: 0xa8121c, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 });
  // v0.022 핸들 후보: 스웨이드(비스듬히 보면 보송한 빛 — sheen), 고무 손잡이, 밝은 알루미늄, 광택 단추, 흰 인쇄 글씨
  // 실내라 하늘 반사(환경 그림)는 약하게: 검은 스웨이드·고무가 하늘빛에 희끗하게 뜨지 않게
  mats.suede = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.95, sheen: 1, sheenRoughness: 0.45, sheenColor: 0x1a1a1d, envMapIntensity: 0.3 });
  mats.rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.3 });
  mats.alu = new THREE.MeshStandardMaterial({ color: 0xb7bbc2, metalness: 1, roughness: 0.3 });
  mats.btn = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.12 });
  {
    const c = document.createElement('canvas');
    c.width = ATLAS.w; c.height = ATLAS.h;
    drawLabels(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    T.labels = t;
    mats.decal = new THREE.MeshStandardMaterial({ map: t, color: 0xdedede, roughness: 0.5, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }

  const NO_CRACK = { uCrack: { value: Array.from({ length: CRACK_N }, () => new THREE.Vector4()) }, uCrackN: { value: 0 } };
  // 유리: 반사는 줄이지 않고 몸체 색만 투명도만큼 (미리 곱한 알파). 가장자리 4.5cm는 검은 세라믹 띠
  // fp: 1인칭 내 차 유리 — 안에서도 보이게 양면, 해 쪽을 보면 먼지·자국이 은은하게 빛남
  const glass = (alpha, frit, tint, fp = false) => {
    const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, side: fp ? THREE.DoubleSide : THREE.FrontSide });
    if (fp) m.defines = { FP_GLASS: '' };
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    // 차마다 뒷유리 번호가 달라서 재질을 차마다 복제: this = 그 재질 (userData.numTex)
    m.onBeforeCompile = function (sh) {
      hookVert(sh);
      sh.uniforms.uAlpha = { value: alpha };
      sh.uniforms.uFrit = { value: frit };
      sh.uniforms.tBanner = { value: T.banner };
      sh.uniforms.tNum = { value: this.userData.numTex || T.blank };
      sh.uniforms.uCrack = this.userData.uCrack || NO_CRACK.uCrack;
      sh.uniforms.uCrackN = this.userData.uCrackN || NO_CRACK.uCrackN;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uAlpha, uFrit;\nuniform sampler2D tBanner, tNum;\n${CRACK_FRAG}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  float fw = max(fwidth(vEdge), 1e-5);
  float fritK = 1.0 - smoothstep(uFrit - fw, uFrit + fw, vEdge);
  // 앞유리 위 띠 (차 이름이 들어갈 자리)
  float bannerA = 0.0;
  if (abs(vPart - ${PART.windshield}.0) < 0.5 && vObjPos.z > 0.17) {
    fritK = 1.0;
    bannerA = texture2D(tBanner, vec2((0.62 - vObjPos.x) / 1.24, (vObjPos.z - 0.168) / 0.1)).a;
  }
  // 뒷유리 번호 (흰 글자, 뒤에서 보면 바로 읽힘)
  if (abs(vPart - ${PART.rearwin}.0) < 0.5) {
    vec2 nuv = vec2((vObjPos.x + 0.16) / 0.32, (1.34 - vObjPos.z) / 0.26);
    if (nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) { bannerA = texture2D(tNum, nuv).a; fritK = max(fritK, bannerA); }
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), fritK);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85), bannerA);
  float crackK = abs(vPart - ${PART.windshield}.0) < 0.5 ? crackAt(vec2(vObjPos.x, vObjPos.z * 1.18)) * (1.0 - fritK) : 0.0;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.42, fritK);`)
        .replace('#include <opaque_fragment>', `
  float a = mix(uAlpha, 1.0, fritK);
  // 검은 세라믹 띠는 유리보다 덜 반사 (거친 무광)
  gl_FragColor = vec4(totalDiffuse * a + (outgoingLight - totalDiffuse) * mix(1.0, 0.28, fritK), a);
  #if defined( FP_GLASS ) && NUM_DIR_LIGHTS > 0
  {
    vec3 Vv = normalize(-vViewPosition);
    float sg = max(dot(Vv, directionalLights[0].direction), 0.0);
    float dn = 0.6 + 0.4 * sin(vObjPos.x * 41.0 + sin(vObjPos.z * 23.0) * 2.0) * sin(vObjPos.y * 37.0 + vObjPos.x * 13.0);
    gl_FragColor.rgb += directionalLights[0].color * (0.004 + 0.045 * pow(sg, 14.0) * dn + 0.01 * pow(sg, 3.0)) * (1.0 - fritK);
  }
  #endif
  if (crackK > 0.0) {
    // 금 간 선: 빛을 흩어서 하얗게 (해를 마주 보면 더 밝게)
    vec3 crL = vec3(0.05, 0.055, 0.06);
    #if NUM_DIR_LIGHTS > 0
    {
      vec3 sc = directionalLights[0].color, lum = vec3(dot(sc, vec3(0.2126, 0.7152, 0.0722)));
      crL += mix(lum, sc, 0.35) * (0.05 + 0.3 * pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0), 3.0));
    }
    #endif
    gl_FragColor = mix(gl_FragColor, vec4(crL * 0.75, 0.75), crackK);
  }`);
    };
    m.customProgramCacheKey = () => 'glass' + alpha + frit + (fp ? 'fp' : '');
    return m;
  };
  mats.glass = glass(0.42, 0.045, 0x101418);
  mats.lens = glass(0.1, 0.006, 0x202326);

  // 부품 보기: 부품마다 다른 색 (부서짐 단위 확인용)
  mats.parts = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, side: THREE.DoubleSide });
  mats.parts.onBeforeCompile = (sh) => {
    hookVert(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float pid = floor(vPart + 0.5); // 보간 오차 없이 정수로
  float hp = fract(pid * 0.618034 + 0.13);
  vec3 pc = 0.55 + 0.45 * cos(6.2831 * (hp + vec3(0.0, 0.33, 0.67)));
  diffuseColor.rgb = pid < 0.5 ? vec3(0.55) : pc;`);
  };
  mats.parts.customProgramCacheKey = () => 'parts';

  // 도장 (차마다 따로: 도색 그림이 다름)
  const paintFor = (livery = {}) => {
    const atlas = drawLivery(livery, { size: high ? 2048 : 1024 });
    const tex = new THREE.CanvasTexture(atlas.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.025, side: inside ? THREE.DoubleSide : THREE.FrontSide });
    m.userData.livery = atlas;
    // 찌그러짐 값 (v0.034, 차마다): 그림 쪽(DamageLook)이 채움
    m.userData.uDentP = { value: Array.from({ length: DENT_N }, () => new THREE.Vector4()) };
    m.userData.uDentD = { value: Array.from({ length: DENT_N }, () => new THREE.Vector4()) };
    m.userData.uDentN = { value: 0 };
    m.onBeforeCompile = (sh) => {
      hookVert(sh);
      sh.uniforms.uDentP = m.userData.uDentP; sh.uniforms.uDentD = m.userData.uDentD; sh.uniforms.uDentN = m.userData.uDentN;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${DENT_VERT}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef USE_SKINNING
  float dentW;
  vec3 dentDisp = dentAt(position, objectNormal, dentW);
  vDent = dentW;
#else
  vDent = 0.0;
#endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_SKINNING
  transformed += dentDisp;
#endif`);
      sh.uniforms.tLivery = { value: tex };
      sh.uniforms.uTiles = { value: atlas.tiles.map((t) => new THREE.Vector4(...t)) };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tLivery;
uniform vec4 uTiles[6];
varying float vDent;
// 차 좌표 → 그림 판 (오른쪽·왼쪽 옆, 위, 앞, 뒤)
vec2 tileUV(vec4 t, vec2 p) { return t.xy + clamp(p, 0.0, 1.0) * t.zw; }
vec3 liveryAt(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(8.0));
  w /= (w.x + w.y + w.z + 1e-5);
  // 옆: u = 앞(−z)이 화면 오른쪽(오른쪽 옆)/왼쪽(왼쪽 옆)이 되게, v = 높이
  vec2 sideP = vec2((p.z + 2.3) / 4.6, p.y / 1.25);
  vec3 side = n.x >= 0.0 ? texture2D(tLivery, tileUV(uTiles[0], vec2(1.0 - sideP.x, sideP.y))).rgb : texture2D(tLivery, tileUV(uTiles[1], sideP)).rgb;
  vec3 top = texture2D(tLivery, tileUV(uTiles[2], vec2((p.x + 1.0) / 2.0, (p.z + 2.3) / 4.6))).rgb;
  vec3 end = n.z < 0.0 ? texture2D(tLivery, tileUV(uTiles[3], vec2((1.0 - p.x) / 2.0, p.y / 1.25))).rgb : texture2D(tLivery, tileUV(uTiles[4], vec2((p.x + 1.0) / 2.0, p.y / 1.25))).rgb;
  return side * w.x + top * w.y + end * w.z;
}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= liveryAt(vObjPos, normalize(vObjN));
  // 패널 사이 틈: 2mm 검은 선 (픽셀보다 가늘면 덮는 비율만큼 흐리게) + 양옆 둥근 모서리 그늘
  float cd = abs(vCut), px = max(fwidth(vCut), 1e-6), hg = 0.0011;
  float cov = clamp((hg - cd) / px + 0.5, 0.0, 1.0);
  cov = mix(cov, clamp(2.0 * hg / px, 0.0, 1.0) * (1.0 - smoothstep(0.0, px, cd)), smoothstep(hg, hg * 3.0, px));
  float bev = (1.0 - smoothstep(hg, hg + 0.004, cd)) * (1.0 - smoothstep(0.002, 0.012, px));
  diffuseColor.rgb *= (1.0 - 0.97 * cov) * (1.0 - 0.3 * bev);
  float gapK = cov;
  // 찌그러진 자리: 칠이 긁혀 벗겨짐 (결 따라 짙은 바탕)
  float scuff = smoothstep(0.08, 0.45, vDent) * (0.5 + 0.5 * sin(vObjPos.x * 90.0 + vObjPos.y * 140.0 + sin(vObjPos.z * 60.0) * 2.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.055, 0.06), scuff * 0.8);
  if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.05); // 몸통 안쪽 (문 안쪽·천장): 칠한 금속처럼 어두운 회색`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  material.clearcoat *= (1.0 - gapK) * (1.0 - scuff) * (gl_FrontFacing ? 1.0 : 0.0);
  material.roughness = mix(material.roughness, 0.7, scuff);
  material.specularColorBlended *= (1.0 - gapK);
  material.specularF90 *= (1.0 - gapK);`);
    };
    m.customProgramCacheKey = () => 'paint';
    m.userData.tex = tex;
    // 도색 바꾸기 (같은 캔버스에 다시 그림)
    m.userData.redraw = (lv) => {
      const a = drawLivery(lv, { size: atlas.canvas.width });
      atlas.canvas.getContext('2d').drawImage(a.canvas, 0, 0);
      tex.needsUpdate = true;
      m.userData.livery = a;
    };
    return m;
  };

  // 차마다 유리 (뒷유리 번호)
  // alpha: 유리 몸체 진하기 (밖에서 보면 0.42 = 짙은 유리, 1인칭 내 차는 0.12 = 안에서 밖이 잘 보이게)
  const glassFor = (number, alpha = 0.42) => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.font = '900 118px "Arial Black", Arial, Helvetica, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(64, 68); g.scale(0.78, 1); g.fillText(String(number), 0, 0); g.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    const m = glass(alpha, 0.045, 0x101418, alpha < 0.2);
    m.userData = { numTex: tex, draw: c, uCrack: { value: Array.from({ length: CRACK_N }, () => new THREE.Vector4()) }, uCrackN: { value: 0 } };
    return m;
  };
  // 차마다 헬멧 (차 바탕색)
  const helmetFor = (livery = {}) => {
    const m = mats.helmet.clone();
    m.color.set(livery.base || '#a8121c');
    return m;
  };
  return {
    get: (k) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: 0xff00ff, roughness: 0.5 })),
    paintFor,
    glassFor,
    helmetFor,
    textures: T,
  };
}
