// 후처리: 먼 곳 공기(하늘빛으로 뿌옇게) → 측광(보는 곳 밝기) → 노출·색감 → 밝은 빛 번짐(해·반짝임) → 톤 매핑
import * as THREE from 'three';
import { EffectComposer } from '../../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/addons/postprocessing/RenderPass.js';
import { ShaderPass } from '../../vendor/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from '../../vendor/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from '../../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/addons/postprocessing/OutputPass.js';
import { FXAAPass } from '../../vendor/addons/postprocessing/FXAAPass.js';
import { ATMO_GLSL } from './atmo.js';
import { SKYLUT_GLSL } from './sky.js';

// 전부 임시값
export const POST = {
  // 해를 마주 볼 때 너무 눈부시지 않게 (사용자 요청 v0.019): 번짐 반경 0.4→0.25, 자르는 밝기 40→20,
  // 밝은 하늘 쪽 평균 0.55→0.3, 어둡게 할 수 있는 폭 -1.5→-2.3 스톱. 해를 등진 화면은 그대로
  // v0.020: 해를 조금 더 밝게 (사용자 요청): 0.3→0.34, -2.3→-2.15, 자르는 밝기 20→26
  bloom: [0.16, 0.25, 2.0], // 번짐 세기·반경·문턱 (노출 뒤 밝기 기준)
  clampLum: 26, // 해처럼 아주 밝은 점이 번짐으로 화면을 덮지 않게 자르는 밝기
  autoKey: 0.16, // 자동 노출: 보는 곳 평균(로그) 밝기를 이만큼으로
  brightKey: 0.34, // 밝은 하늘이 많이 보이면(해 쪽) 그 평균이 이 밝기를 넘지 않게
  autoRange: [-2.15, 0.5], // 자동 노출이 시간대 노출에서 벗어날 수 있는 폭 (스톱, 밤엔 밝히지 않음)
  adaptSpeed: 2.2, // 눈이 밝기에 적응하는 빠르기 (1/초)
};

const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// 1) 먼 곳 공기
const HAZE = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null }, uSkyLut: { value: null },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
    uCamY: { value: 10 },
    uBlur: { value: 0 }, uBlurC: { value: new THREE.Vector2(0.5, 0.58) }, uAspect: { value: 16 / 9 }, uBlurIn: { value: 0.18 },
  },
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */ `
${ATMO_GLSL}
uniform vec3 uSunDir;
${SKYLUT_GLSL}
uniform sampler2D tDiffuse, tDepth;
uniform mat4 uInvProj, uCamWorld;
uniform float uCamY, uBlur, uAspect, uBlurIn;
uniform vec2 uBlurC;
varying vec2 vUv;
void main() {
  vec3 col = texture2D(tDiffuse, vUv).rgb;
#ifdef FLAT
  float z = 1.0;
#else
  float z = texture2D(tDepth, vUv).x;
#endif
  if (z < 0.999999) {
    vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    v /= v.w;
    float dist = length(v.xyz);
    vec3 dir = normalize((uCamWorld * vec4(v.xyz, 0.0)).xyz);
    // 대기와 같은 공기: 높이에 따라 옅어지는 레일리(파랗게)·미(뿌옇게)를 길 따라 적분
    float h0 = max(uCamY, 0.0), h1 = max(uCamY + dir.y * dist, 0.0), dh = h1 - h0;
    float fR = abs(dh) > 1.0 ? A_HR * (exp(-h0 / A_HR) - exp(-h1 / A_HR)) / dh : exp(-h0 / A_HR);
    float fM = abs(dh) > 1.0 ? A_HM * (exp(-h0 / A_HM) - exp(-h1 / A_HM)) / dh : exp(-h0 / A_HM);
    vec3 T = exp(-(A_BR * fR + vec3(A_BME * fM)) * dist);
    vec3 air = skyLut(normalize(vec3(dir.x, max(dir.y, 0.0), dir.z)));
    col = col * T + air * (1.0 - T);
  }
  // 속도 흐림 (v0.025): 빠를수록 화면 가장자리의 바깥 세상만 한가운데 쪽으로 번짐 (운전석은 또렷하게)
  // 운전석을 따로 그리면서 깊이를 지워서, 바깥 세상 = 깊이 1, 운전석 = 1보다 작음
  // (v0.046 3인칭 속도선: uBlur가 2배 넘게 커져 가장자리가 뒤로 길게 흐르고, uBlurIn을 넓혀 가운데 아래 내 차는 또렷하게.
  //  픽셀마다 표본 자리를 조금씩 어긋나게 해 길게 끌어도 겹친 그림 대신 고운 결)
  if (uBlur > 0.001 && z >= 0.999999) {
    vec2 d = vUv - uBlurC;
    float e = smoothstep(uBlurIn, uBlurIn + 0.44, length(d * vec2(uAspect, 1.0)));
    if (e > 0.003) {
      vec2 st = -d * uBlur * e * 0.05;
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 acc = col; float wsum = 1.0;
      for (int i = 1; i <= 8; i++) {
        vec2 q = vUv + st * (float(i) - j) / 8.0;
#ifdef FLAT
        float w = 1.0;
#else
        float w = step(0.999999, texture2D(tDepth, q).x);
#endif
        acc += texture2D(tDiffuse, q).rgb * w; wsum += w;
      }
      col = acc / wsum;
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`,
};

// 2) 측광: 화면 밝기(로그)를 가운데 무겁게 작은 표(64×32)에 → 한 픽셀 셰이더가 전부 더해 평균 (밉맵에 기대지 않음)
const METER_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uMinY; // 이 아래(운전석 등)는 재지 않음
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if ((floatBitsToUint(y) & 0x7f800000u) == 0x7f800000u) y = 0.0; // (v0.069) NaN·무한대는 어둡게 잼 — 한 번 섞이면 노출이 계속 NaN이라 화면이 내내 검게 됨
  float l = log2(max(y, 1e-7));
  vec2 d = (vUv - vec2(0.5, 0.45)) * vec2(1.6, 2.0);
  float w = (exp(-dot(d, d) * 1.4) + 0.15) * step(uMinY, vUv.y);
  gl_FragColor = vec4(w * l, w, w * min(exp2(l), 64.0), 1.0);
}`;
// (v0.101) 64×32 → 8×4 (칸마다 8×8 평균): 한 픽셀이 2048번 읽으면 그래픽 카드가 나눠 일하지 못해서
const SUM_FRAG = /* glsl */ `
uniform sampler2D tMeter;
void main() {
  ivec2 o = ivec2(gl_FragCoord.xy) * 8;
  vec4 m = vec4(0.0);
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) m += texelFetch(tMeter, o + ivec2(x, y), 0);
  gl_FragColor = m / 64.0;
}`;
const ADAPT_FRAG = /* glsl */ `
uniform sampler2D tMeter, tPrev;
uniform float uK, uSnap;
varying vec2 vUv;
void main() {
  vec4 m = vec4(0.0);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 8; x++) m += texelFetch(tMeter, ivec2(x, y), 0);
  m /= 32.0;
  // r: 로그 평균, g: 밝기 평균(로그로 저장)
  vec2 now = vec2(m.x / max(m.y, 1e-6), log2(max(m.z / max(m.y, 1e-6), 1e-7)));
  vec2 prev = texture2D(tPrev, vec2(0.5)).rg;
  gl_FragColor = vec4(uSnap > 0.5 ? now : mix(prev, now, uK), 0.0, 1.0);
}`;

class MeterPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.meter = new THREE.WebGLRenderTarget(64, 32, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
    });
    this.sum = new THREE.WebGLRenderTarget(8, 4, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.sumQuad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tMeter: { value: this.meter.texture } }, vertexShader: QUAD_VERT, fragmentShader: SUM_FRAG }));
    const one = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.adapt = [one(), one()];
    this.cur = 0;
    this.meterQuad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uMinY: { value: 0 } }, vertexShader: QUAD_VERT, fragmentShader: METER_FRAG }));
    this.adaptQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tMeter: { value: this.sum.texture }, tPrev: { value: null }, uK: { value: 0.1 }, uSnap: { value: 1 } },
      vertexShader: QUAD_VERT, fragmentShader: ADAPT_FRAG,
    }));
    this.dt = 1 / 60;
    this.snap = true;
  }
  get texture() { return this.adapt[this.cur].texture; }
  // (v0.193 2인용: 반쪽마다 따로 눈이 적응 — 예전엔 한 값을 두 번 섞어서, 한쪽이 해를 보면 다른 쪽 밝기도 바뀜)
  useSet(i) {
    const S = this._sets || (this._sets = [{ adapt: this.adapt, cur: this.cur, snap: this.snap }]), k = this._set || 0;
    if (i === k) return;
    S[k] = { adapt: this.adapt, cur: this.cur, snap: this.snap };
    if (!S[i]) { const one = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); S[i] = { adapt: [one(), one()], cur: 0, snap: true }; }
    this.adapt = S[i].adapt; this.cur = S[i].cur; this.snap = S[i].snap; this._set = i;
  }
  render(renderer, writeBuffer, readBuffer) {
    this.meterQuad.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.meter);
    this.meterQuad.render(renderer);
    renderer.setRenderTarget(this.sum);
    this.sumQuad.render(renderer);
    const next = 1 - this.cur, u = this.adaptQuad.material.uniforms;
    u.tPrev.value = this.adapt[this.cur].texture;
    u.uK.value = this.hold ? 0 : 1 - Math.exp(-this.dt * POST.adaptSpeed); // (hold: v0.160 일부러 어둡게 한 동안 눈이 안 따라감)
    u.uSnap.value = this.snap ? 1 : 0;
    this.snap = false;
    renderer.setRenderTarget(this.adapt[next]);
    this.adaptQuad.render(renderer);
    this.cur = next;
  }
}

// 가까운 것(운전석)을 따로 그리는 단계: 깊이만 지우고 같은 화면 위에, 카메라 범위를 가깝게 바꿔서
// (먼 산·바다와 코앞의 핸들을 한 깊이 버퍼에 담으면 먼 곳 정밀도가 모자라 깜빡임)
class OverlayPass extends Pass {
  constructor(scene, camera, near, far) {
    super();
    Object.assign(this, { scene, camera, near, far });
    this.needsSwap = false;
  }
  render(renderer, writeBuffer, readBuffer) {
    const c = this.camera, n = c.near, f = c.far;
    c.near = this.near;
    c.far = this.far;
    c.updateProjectionMatrix();
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    renderer.clearDepth();
    renderer.render(this.scene, c);
    renderer.autoClear = auto;
    c.near = n;
    c.far = f;
    c.updateProjectionMatrix();
  }
}

// 화면 속 화면(내비 등): 노출·색감과 상관없이 늘 같은 밝기로 보이게 하는 재질
const DISPLAY_FRAG = /* glsl */ `
uniform sampler2D map, tAdapt;
uniform float uExpE, uNight, uKey, uBright, uLevel;
uniform vec2 uRange;
varying vec2 vUv;
void main() {
  vec2 a = texture2D(tAdapt, vec2(0.5)).rg;
  float want = min(uKey / exp2(a.x), uBright / exp2(a.y));
  float e = uExpE * exp2(clamp(log2(want / uExpE), uRange.x, uRange.y * (1.0 - uNight)));
  vec3 wb = mix(vec3(1.0), vec3(0.68, 0.9, 1.4), uNight);
  gl_FragColor = vec4(texture2D(map, vUv).rgb * uLevel / (e * wb), 1.0);
}`;

// 3) 노출·색감
const GRADE_GLSL = /* glsl */ `
uniform sampler2D tAdapt;
uniform float uExpE, uNight, uClamp, uKey, uBright, uCA, uFlash, uLift;
uniform vec2 uRange;
vec3 gradeCol(vec3 col) {
  // 시간대 노출(uExpE)을 기준으로, 보는 곳 밝기에 맞춰 정해진 폭 안에서만 자동 조절
  vec2 a = texture2D(tAdapt, vec2(0.5)).rg;
  float want = min(uKey / exp2(a.x), uBright / exp2(a.y));
  float stops = clamp(log2(want / uExpE), uRange.x, uRange.y * (1.0 - uNight));
  col *= uExpE * exp2(stops) * uLift;
  // 푸른 저녁: 어두워질수록 화이트밸런스를 차갑게 + 살짝 막대세포(푸르고 옅은 색) 느낌
  if (uNight > 0.0) {
    col *= mix(vec3(1.0), vec3(0.68, 0.9, 1.4), uNight);
    float rod = dot(col, vec3(0.12, 0.45, 0.43));
    col = mix(col, rod * vec3(0.55, 0.82, 1.4), 0.3 * uNight);
  }
  col += uFlash * vec3(2.6, 2.45, 2.25); // 번쩍 (밝게 더해서 번짐·톤 매핑으로 하얗게)
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // 기기에 따라 생길 수 있는 NaN·무한대는 검게 (번짐으로 퍼지지 않게). (v0.069) 비교식 !(l < 1e20)은 Windows(D3D) 셰이더 컴파일러가
  // NaN이 없다고 보고 지워 버릴 수 있어서 (부스트 때 화면 전체가 검게 된 까닭) 비트로 봄: 지수 비트가 다 1이면 NaN·무한대
  if ((floatBitsToUint(l) & 0x7f800000u) == 0x7f800000u || l < 0.0) col = vec3(0.0);
  else if (l > uClamp) col *= uClamp / l;
  return col;
}
`;
// 같은 색감, 노출 배율만 정점에서 셈 (vExp)
const TONE_GLSL = /* glsl */ `
varying float vExp;
uniform float uNight, uClamp, uCA, uFlash;
vec3 toneCol(vec3 col) {
  col *= vExp;
  // 푸른 저녁: 어두워질수록 화이트밸런스를 차갑게 + 살짝 막대세포(푸르고 옅은 색) 느낌
  if (uNight > 0.0) {
    col *= mix(vec3(1.0), vec3(0.68, 0.9, 1.4), uNight);
    float rod = dot(col, vec3(0.12, 0.45, 0.43));
    col = mix(col, rod * vec3(0.55, 0.82, 1.4), 0.3 * uNight);
  }
  col += uFlash * vec3(2.6, 2.45, 2.25); // 번쩍 (밝게 더해서 번짐·톤 매핑으로 하얗게)
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // 기기에 따라 생길 수 있는 NaN·무한대는 검게 (번짐으로 퍼지지 않게). (v0.069) 비교식 !(l < 1e20)은 Windows(D3D) 셰이더 컴파일러가
  // NaN이 없다고 보고 지워 버릴 수 있어서 (부스트 때 화면 전체가 검게 된 까닭) 비트로 봄: 지수 비트가 다 1이면 NaN·무한대
  if ((floatBitsToUint(l) & 0x7f800000u) == 0x7f800000u || l < 0.0) col = vec3(0.0);
  else if (l > uClamp) col *= uClamp / l;
  return col;
}
`;
const GRADE = {
  uniforms: {
    tDiffuse: { value: null }, tAdapt: { value: null },
    uExpE: { value: 1 }, uNight: { value: 0 }, uClamp: { value: POST.clampLum },
    uKey: { value: POST.autoKey }, uBright: { value: POST.brightKey }, uRange: { value: new THREE.Vector2(...POST.autoRange) },
    uCA: { value: 0 }, uFlash: { value: 0 }, // (v0.049 세게 부딪힘: 가장자리 색 갈라짐 · 번쩍)
    uPix: { value: 0 }, // (필살기 '슈팅 모드': 옛날 게임 화면) 세로 칸 수. 0이면 안 씀
    uFilm: { value: 0 }, // (필살기를 쓰는 동안: 영화 같은 화면) 세기
    uNeo: { value: new THREE.Vector4(0, 9, 0.5, 0.5) }, // (필살기 '잔상') 세기 · 번진 반지름 · 가운데 x·y — 켠 마라토너 둘레부터 세상이 차갑고 옅은 색으로 바뀜 (네온처럼 진한 색은 남음)
    uLift: { value: 1 }, // (v0.071) 자동 노출 뒤에 곱하는 밝기 (처음 화면만 조금 밝게)
  },
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
${GRADE_GLSL}
varying vec2 vUv;
void main() {
  vec3 col;
  // 색 번짐 (v0.049): 세게 부딪힌 순간 화면 가장자리일수록 빨강·파랑이 바깥·안쪽으로 갈라짐
  if (uCA > 0.0005) {
    vec2 d = vUv - 0.5, o = d * (dot(d, d) * 4.0) * uCA * 0.035;
    col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
  } else col = texture2D(tDiffuse, vUv).rgb;
  gl_FragColor = vec4(gradeCol(col), 1.0);
}`,
};

// ---------- 게임용 묶은 후처리 (v0.101 빠르게, 모습 그대로) ----------
// 예전엔 화면 전체를 여섯 번 그렸음: 복사(+속도 흐림) → 노출·색감 → 번짐 더하기 → 톤 매핑 → FXAA (높음은 MSAA 풀기까지 매번)
// 지금은 두 번: [속도 흐림 + 색 번짐 + 노출·색감 + 번짐 더하기 + 톤 매핑]을 한 번에 → FXAA. 번짐에 쓸 밝은 곳은 반 크기에서 노출을 같이 셈
// 자동 노출 배율은 화면 전체에 하나 → 정점에서 한 번만 셈 (vExp)
const EXPO_VERT = /* glsl */ `
uniform sampler2D tAdapt;
uniform float uExpE, uNight, uKey, uBright, uLift;
uniform vec2 uRange;
varying vec2 vUv;
varying float vExp;
void main() {
  vUv = uv;
  vec2 a = texelFetch(tAdapt, ivec2(0), 0).rg;
  float want = min(uKey / exp2(a.x), uBright / exp2(a.y));
  vExp = uExpE * exp2(clamp(log2(want / uExpE), uRange.x, uRange.y * (1.0 - uNight))) * uLift;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
// 속도 흐림 (v0.025·v0.046): HAZE의 FLAT과 같은 식 — 빠를수록 가장자리가 가운데 쪽으로 길게 번짐
// (v0.102 빠르게, 높음은 예전 그대로) 흐린 그림은 반 크기로 한 번만 만들고, 흐린 길이가 1.5~4픽셀을 넘는 곳부터 그것을 씀 (가운데는 원래 그림 그대로)
const BLUR_GLSL = /* glsl */ `
uniform float uBlur, uAspect, uBlurIn;
uniform vec2 uBlurC, uRes;
float blurE(vec2 uv) { return smoothstep(uBlurIn, uBlurIn + 0.44, length((uv - uBlurC) * vec2(uAspect, 1.0))); }
`;
// 아웃포커스 (v0.248 필살기 컷신): 맞춘 거리에서 벗어날수록 둥글게 흐림 (진짜 카메라 렌즈처럼). uDof = (가장 흐린 반지름 = 화면 높이의 몇 배, 맞춘 거리 m, 또렷한 폭 ± m), uNF = 카메라 near·far
//   + 카메라가 휙 돌 때 주인공보다 먼 곳만 도는 쪽으로 길게 흐림 (uWhip = 한 장 동안 화면이 흐른 몫, 가로·세로) — 뚝뚝 끊겨 보이지 않게
//   안 쓸 때는 깊이 그림도 안 만듦 (Post._dofSet) → 평소 빠르기는 그대로
const DOF_GLSL = /* glsl */ `
uniform sampler2D tDepth;
uniform vec4 uDof;
uniform vec2 uNF, uWhip;
float dofZ(vec2 uv) { return uNF.x * uNF.y / max(1e-3, uNF.y - textureLod(tDepth, uv, 0.0).x * (uNF.y - uNF.x)); }
float dofC(float z) { return min(1.5, max(0.0, abs(z - uDof.y) - uDof.z) / max(z, 0.1)) * uDof.x; }
vec2 dofW(vec2 uv, float z) { float a = uDof.y + uDof.z; vec2 w = uWhip * smoothstep(a, a * 1.5 + 2.0, z); if (uBlur > 0.001) w += (uBlurC - uv) * uBlur * blurE(uv) * 0.05; return w; }
`;
const DOF_FRAG = /* glsl */ `
uniform sampler2D tDiffuse, tSmall; // (tSmall: 반 크기 그림 — 번개처럼 가는 빛이 점점이 끊겨 보이지 않게)
uniform float uExpE;
${BLUR_GLSL}
${DOF_GLSL}
varying vec2 vUv;
void main() {
  vec3 col = textureLod(tDiffuse, vUv, 0.0).rgb; float z0 = dofZ(vUv), c0 = dofC(z0); vec2 w0 = dofW(vUv, z0);
  if (c0 * uRes.y > 0.6 || length(w0 * uRes) > 1.0) {
    float j = fract(uDof.w + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), a = 6.2831853 * j, w = 1.0 / (1.0 + uExpE * max(col.r, max(col.g, col.b))); vec3 acc = col * w;
    for (int i = 0; i < TAPS; i++) {
      float r = sqrt((float(i) + 0.5) / float(TAPS)) * c0; a += 2.39996323; vec2 q = vUv + vec2(cos(a) / uAspect, sin(a)) * r + w0 * (fract(float(i) * 0.61803399 + j) - 0.5); float z = dofZ(q), k = z > z0 * 0.92 - 0.3 ? 1.0 : smoothstep(r * 0.8, r * 1.15 + 1e-4, dofC(z)); // (또렷한 주인공의 색은 뒤 배경으로 안 번짐)
      vec3 c = textureLod(tSmall, q, 0.0).rgb; k /= 1.0 + uExpE * max(c.r, max(c.g, c.b)); acc += c * k; w += k; // (아주 밝은 점 하나가 얼룩으로 번지지 않게)
    }
    col = acc / w;
  }
  gl_FragColor = vec4(col, 1.0);
}`;
const HALF_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
${BLUR_GLSL}
varying vec2 vUv;
void main() {
  vec3 col = textureLod(tDiffuse, vUv, 0.0).rgb;
  float e = uBlur > 0.001 ? blurE(vUv) : 0.0;
  if (e > 0.003) {
    vec2 st = (uBlurC - vUv) * uBlur * e * 0.05;
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 1; i <= 8; i++) col += textureLod(tDiffuse, vUv + st * (float(i) - j) / 8.0, 0.0).rgb;
    col /= 9.0;
  }
  gl_FragColor = vec4(col, 1.0);
}`;
const FINAL_FRAG = /* glsl */ `
#include <tonemapping_pars_fragment>
uniform sampler2D tDiffuse, tBloom, tHalf;
${TONE_GLSL}
varying vec2 vUv;
uniform vec4 uNeo;
uniform float uFilm, uPix;
${BLUR_GLSL}
${DOF_GLSL}
vec3 src(vec2 uv) {
  vec3 col = textureLod(tDiffuse, uv, 0.0).rgb;
  if (uDof.x > 0.0002) { // 아웃포커스
    float z = dofZ(uv), w = max(smoothstep(0.7, 2.6, dofC(z) * uRes.y), smoothstep(1.2, 3.5, length(dofW(uv, z) * uRes)));
    if (w > 0.0) { vec2 o = 0.9 / uRes; col = mix(col, 0.25 * (textureLod(tHalf, uv + o, 0.0).rgb + textureLod(tHalf, uv - o, 0.0).rgb + textureLod(tHalf, uv + vec2(o.x, -o.y), 0.0).rgb + textureLod(tHalf, uv + vec2(-o.x, o.y), 0.0).rgb), w); }
  } else if (uBlur > 0.001) {
    float e = blurE(uv);
#ifdef SHARP_BLUR
    // 높음: 예전처럼 원래 크기에서 여덟 번 (더 또렷함)
    if (e > 0.003) {
      vec2 st = (uBlurC - uv) * uBlur * e * 0.05;
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      for (int i = 1; i <= 8; i++) col += textureLod(tDiffuse, uv + st * (float(i) - j) / 8.0, 0.0).rgb;
      col /= 9.0;
    }
#else
    float w = smoothstep(1.5, 4.0, length((uv - uBlurC) * uRes) * uBlur * e * 0.05);
    if (w > 0.0) col = mix(col, textureLod(tHalf, uv, 0.0).rgb, w);
#endif
  }
  return col;
}
void main() {
  vec3 col; vec2 uv0 = vUv; if (uPix > 0.0) { vec2 g = vec2(floor(uPix * uAspect + 0.5), uPix); uv0 = (floor(vUv * g) + 0.5) / g; }
  if (uCA > 0.0005) {
    vec2 d = uv0 - 0.5, o = d * (dot(d, d) * 4.0) * uCA * 0.035;
    col = vec3(src(uv0 + o).r, src(uv0).g, src(uv0 - o).b);
  } else col = src(uv0);
  col = toneCol(col) + textureLod(tBloom, uv0, 0.0).rgb;
#ifdef LOOK_BLOCK
  { // 네모 세상: 정한 색이 그대로 보이게 밝은 쪽만 부드럽게 눌러 줌 (0.76까지는 손대지 않음)
    float p = max(col.r, max(col.g, col.b)); if (p > 0.76) { float n = 1.0 - 0.0576 / (p - 0.52); col = mix(col * (n / p), vec3(n), 1.0 - 1.0 / (0.13 * (p - n) + 1.0)); } gl_FragColor = sRGBTransferOETF(vec4(clamp(col, 0.0, 1.0), 1.0)); }
#else
  gl_FragColor = sRGBTransferOETF(vec4(ACESFilmicToneMapping(col), 1.0));
#endif
#ifdef LOOK_CITY
  { // 도시: 네온 색을 조금 진하게, 어두운 데는 더 어둡게, 가장자리는 살짝 어둡게
    vec3 c = gl_FragColor.rgb; c = clamp(mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 1.16), 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.38);
    gl_FragColor.rgb = c * (1.0 - 0.28 * pow(length((vUv - 0.5) * vec2(1.15, 1.0)) * 1.25, 2.6));
  }
#endif
  if (uNeo.x > 0.002) { // 느려진 세상: 옅고 차갑게, 조금 어둡게. 진한 네온은 그대로 — 번져 나가는 자리에는 얇은 빛 띠
    vec3 c = gl_FragColor.rgb; float d = length((vUv - uNeo.zw) * vec2(uAspect, 1.0)), k = uNeo.x * smoothstep(uNeo.y, uNeo.y - 0.32, d), hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), l = dot(c, vec3(0.3, 0.59, 0.11));
    float keep = max(smoothstep(0.30, 0.72, hi - lo) * smoothstep(0.42, 0.85, hi), clamp((textureLod(tDiffuse, vUv, 0.0).a - 1.0) * 1.5, 0.0, 1.0)); // (알파가 1을 넘는 곳 = 잔상과 달리는 사람: 색을 그대로)
    vec3 g = mix(vec3(l), c, 0.30); g = mix(vec3(0.010, 0.040, 0.062), vec3(0.80, 0.985, 1.0), g); g *= 0.80 - 0.26 * smoothstep(0.35, 1.05, length((vUv - 0.5) * vec2(1.1, 1.0)) * 1.6);
    c = mix(c, mix(g, c * 1.04, keep), k); float e = 0.75 * exp(-pow((d - uNeo.y) / 0.015, 2.0)) * uNeo.x * step(uNeo.y, 2.0) * smoothstep(0.0, 0.25, uNeo.y) * (1.0 - smoothstep(1.2, 2.0, uNeo.y)); gl_FragColor.rgb = c + e * mix(vec3(0.02, 0.62, 0.60), vec3(0.62, 0.05, 0.42), smoothstep(uNeo.y - 0.014, uNeo.y + 0.014, d));
  }
  if (uPix > 0.0) { // 옛날 게임 화면: 칸마다 색 하나, 색 단계를 줄이고 사이는 바둑판 무늬로 (4×4)
    ivec2 q = ivec2(floor(uv0 * vec2(uPix * uAspect, uPix))) & 3; int m = q.x ^ q.y; float b = (float(((m & 1) << 3) | ((q.y & 1) << 2) | ((m & 2)) | ((q.y & 2) >> 1)) + 0.5) / 16.0 - 0.5;
    vec3 c = gl_FragColor.rgb; c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.10); gl_FragColor.rgb = clamp(floor(c * 15.0 + 0.5 + b * 0.8) / 15.0, 0.0, 1.0);
  }
  if (uFilm > 0.002) { // 필살기를 쓰는 동안 (사용자 "래터박스 나오면서 좀 고퀄로"): 명암을 깊게, 어두운 데는 푸르게 · 밝은 데는 따뜻하게, 가장자리는 어둡게
    vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 1.10); c = mix(c, c * c * (3.0 - 2.0 * c), 0.46);
    c += vec3(0.034, 0.012, -0.026) * smoothstep(0.35, 0.95, l) + vec3(-0.016, 0.002, 0.024) * (1.0 - smoothstep(0.02, 0.45, l)) * smoothstep(0.0, 0.06, l);
    c *= 1.0 - 0.34 * pow(length((vUv - 0.5) * vec2(1.25, 1.0)) * 1.28, 2.6); gl_FragColor.rgb = mix(gl_FragColor.rgb, clamp(c, 0.0, 1.0), uFilm);
  }
#ifdef LUMA
  gl_FragColor.a = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11)); // (FXAA가 읽을 밝기)
#endif
}`;
const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float luminosityThreshold, smoothWidth;
${TONE_GLSL}
varying vec2 vUv;
void main() {
  vec3 c = toneCol(textureLod(tDiffuse, vUv, 0.0).rgb); // (번짐도 속도 흐림이 들어간 그림에서 — 예전과 같게)
  float a = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, luminance(c));
  gl_FragColor = vec4(c * a, a);
}`;
// FXAA (three.js FXAAShader와 같은 셈, MIT): 밋밋한 픽셀(대부분)은 다섯 번만 읽고 끝냄 (예전엔 늘 열 번)
// (v0.203 빠르게, 같은 결과) 밝기는 앞 단계가 알파에 넣어 둔 것을 읽음. 가장자리 끝 찾기는 양쪽을 나란히 가다가 한쪽 끝이 나오면,
//   그 끝이 이 픽셀과 상관없는 쪽이면 바로 그만두고(섞을 게 없음) 아니면 반대쪽만 더 감. 이미 더 많이 섞을 픽셀은 안 찾음 (찾아도 0.4535까지라)
const FXAA_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 resolution;
varying vec2 vUv;
float lum(vec2 p) { return textureLod(tDiffuse, p, 0.0).a; }
void main() {
  vec2 t = resolution, uv = vUv;
  vec4 c0 = textureLod(tDiffuse, uv, 0.0);
  float m = c0.a;
  float n = lum(uv + vec2(0.0, t.y)), e = lum(uv + vec2(t.x, 0.0)), s = lum(uv - vec2(0.0, t.y)), w = lum(uv - vec2(t.x, 0.0));
  float hi = max(max(max(max(n, e), s), w), m), lo = min(min(min(min(n, e), s), w), m), con = hi - lo;
#ifdef QUICK
  // (v0.212 도시·낮음) 아주 옅은 가장자리는 그냥 두고, 끝 찾기도 짧게 (사용자 PC에서 2.8 → 2.1ms)
  if (con >= max(0.0625, 0.125 * hi)) {
#else
  if (con >= max(0.0312, 0.063 * hi)) {
#endif
    float ne = lum(uv + t), nw = lum(uv + vec2(-t.x, t.y)), se = lum(uv + vec2(t.x, -t.y)), sw = lum(uv - t);
    float f = clamp(abs((2.0 * (n + e + s + w) + ne + nw + se + sw) / 12.0 - m) / con, 0.0, 1.0);
    f = smoothstep(0.0, 1.0, f);
    float fb = f * f; // 이 픽셀을 옆과 섞을 몫
    bool hz = abs(n + s - 2.0 * m) * 2.0 + abs(ne + se - 2.0 * e) + abs(nw + sw - 2.0 * w) >= abs(e + w - 2.0 * m) * 2.0 + abs(ne + nw - 2.0 * n) + abs(se + sw - 2.0 * s);
    float pL = hz ? n : e, nL = hz ? s : w, pG = abs(pL - m), nG = abs(nL - m), stp = hz ? t.y : t.x, opp = pL, grad = pG;
    if (pG < nG) { stp = -stp; opp = nL; grad = nG; }
    if (fb < 0.4535) {
      vec2 ue = uv, es;
      if (hz) { ue.y += stp * 0.5; es = vec2(t.x, 0.0); } else { ue.x += stp * 0.5; es = vec2(0.0, t.y); }
      float eL = (m + opp) * 0.5, gT = grad * 0.25, d = 1.0, pD = lum(ue + es) - eL, nD = lum(ue - es) - eL;
      bool pE = abs(pD) >= gT, nE = abs(nD) >= gT;
#define BOTH(k) if (!pE && !nE) { d = k; pD = lum(ue + es * d) - eL; nD = lum(ue - es * d) - eL; pE = abs(pD) >= gT; nE = abs(nD) >= gT;
#ifdef QUICK
      BOTH(2.5) BOTH(4.5) } }
#else
      BOTH(2.5) BOTH(4.5) BOTH(6.5) BOTH(8.5) BOTH(12.5) } } } } }
#endif
      if (pE != nE && ((pE ? pD : nD) >= 0.0) != (m - eL >= 0.0)) {
        float r = d; bool go = true; // r 반대쪽 끝까지
        if (pE) es = -es;
#define FAR(k) if (go && r < k) { r = k; go = abs(lum(ue + es * r) - eL) < gT; }
        FAR(2.5) FAR(4.5)
#ifndef QUICK
        FAR(6.5) FAR(8.5) FAR(12.5)
#endif
        if (go) r = 20.5;
        fb = max(fb, 0.5 - d / (d + r));
      }
    }
    if (hz) uv.y += stp * fb; else uv.x += stp * fb;
    c0 = textureLod(tDiffuse, uv, 0.0);
  }
  gl_FragColor = vec4(c0.rgb, 1.0);
}`;
class FinalPass extends Pass {
  // haze·grade: 값(uniforms)을 같이 쓰는 예전 패스들, bloom: 번짐 패스 (더하기 앞까지만 씀), fxaa: 가장자리 다듬기 할지
  constructor(haze, grade, bloom, fxaa, div = 1, look = '', quick = false, dof = null) {
    super();
    this.needsSwap = false; // (늘 화면으로 나가니 바꿔 쓸 그림판이 필요 없음 — 큰 그림판 두 장을 번갈아 쓰던 것 → 한 장)
    this.div = div;
    const h = haze.uniforms, g = grade.uniforms;
    this.bloom = bloom; this.uBlur = h.uBlur; this.uRes = { value: new THREE.Vector2(1, 1) };
    const expo = { tAdapt: g.tAdapt, uExpE: g.uExpE, uNight: g.uNight, uClamp: g.uClamp, uKey: g.uKey, uBright: g.uBright, uRange: g.uRange, uCA: g.uCA, uFlash: g.uFlash, uLift: g.uLift }, neo = { uNeo: g.uNeo, uFilm: g.uFilm, uPix: g.uPix };
    const blur = { uBlur: h.uBlur, uBlurC: h.uBlurC, uBlurIn: h.uBlurIn, uAspect: h.uAspect, uRes: this.uRes };
    const quad = (uniforms, vertexShader, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, toneMapped: false, depthTest: false, depthWrite: false }));
    bloom.materialHighPassFilter.dispose();
    bloom.highPassUniforms = { ...expo, tDiffuse: { value: null }, luminosityThreshold: { value: bloom.threshold }, smoothWidth: { value: 0.01 } };
    bloom.materialHighPassFilter = new THREE.ShaderMaterial({ uniforms: bloom.highPassUniforms, vertexShader: EXPO_VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false });
    this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.hq = quad({ ...blur, tDiffuse: { value: null } }, QUAD_VERT, HALF_FRAG);
    this.dof = dof; this.dq = quad({ ...dof, ...blur, tDiffuse: { value: null }, tSmall: { value: null }, uExpE: g.uExpE }, QUAD_VERT, DOF_FRAG); this.dn = quad({ tDiffuse: { value: null } }, QUAD_VERT, 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = vec4(textureLod(tDiffuse, vUv, 0.0).rgb, 1.0); }'); this.dq.material.defines.TAPS = quick || div > 1 ? 14 : 24; // (v0.248 아웃포커스)
    this.u = { ...expo, ...blur, ...neo, ...dof, tDiffuse: { value: null }, tHalf: { value: this.half.texture }, tBloom: { value: bloom.renderTargetsHorizontal[0].texture }, toneMappingExposure: { value: 1 } };
    this.quad = quad(this.u, EXPO_VERT, FINAL_FRAG);
    this.quad.material.defines[fxaa ? 'LUMA' : 'SHARP_BLUR'] = 1; if (look) this.quad.material.defines[`LOOK_${look}`] = 1;
    if (fxaa) {
      this.ldr = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
      this.fx = quad({ tDiffuse: { value: this.ldr.texture }, resolution: { value: new THREE.Vector2(1, 1) } }, QUAD_VERT, FXAA_FRAG); if (quick) this.fx.material.defines.QUICK = 1;
    }
  }
  setSize(w, h) {
    if (this.small) { this._up(); this.up.setSize(w, h); } else if (this.up) this.up.setSize(1, 1);
    this.bloom.setSize(Math.max(64, w / this.div), Math.max(64, h / this.div)); this.uRes.value.set(w, h);
    this.half.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))); // (UnrealBloomPass 첫 크기와 같게)
    if (this.ldr) { this.ldr.setSize(w, h); this.fx.material.uniforms.resolution.value.set(1 / w, 1 / h); }
  }
  // (v0.212) 화면보다 작게 그릴 때(자동 해상도): 다 된 그림을 작은 판에 받아 화면 크기로 늘려 그림
  _up() {
    if (this.up) return; this.up = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.cp = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: this.up.texture } }, vertexShader: QUAD_VERT, fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = vec4(textureLod(tDiffuse, vUv, 0.0).rgb, 1.0); }', toneMapped: false, depthTest: false, depthWrite: false }));
  }
  // UnrealBloomPass.render에서 마지막 '화면에 더하기'만 뺀 것 (결과 = renderTargetsHorizontal[0])
  _bloom(r, src) {
    const B = this.bloom, q = B._fsQuad, draw = (m, rt) => { q.material = m; r.setRenderTarget(rt); q.render(r); };
    B.highPassUniforms.tDiffuse.value = src; B.highPassUniforms.luminosityThreshold.value = B.threshold;
    draw(B.materialHighPassFilter, B.renderTargetBright);
    let inp = B.renderTargetBright;
    for (let i = 0; i < B.nMips; i++) {
      const m = B.separableBlurMaterials[i], u = m.uniforms, H = B.renderTargetsHorizontal[i], V = B.renderTargetsVertical[i];
      u.colorTexture.value = inp.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; draw(m, H);
      u.colorTexture.value = H.texture; u.direction.value = UnrealBloomPass.BlurDirectionY; draw(m, V);
      inp = V;
    }
    const c = B.compositeMaterial.uniforms;
    c.bloomStrength.value = B.strength; c.bloomRadius.value = B.radius; c.bloomTintColors.value = B.bloomTintColors;
    draw(B.compositeMaterial, B.renderTargetsHorizontal[0]);
  }
  render(renderer, writeBuffer, readBuffer) {
    const auto = renderer.autoClear, raw = readBuffer.texture, out = this.renderToScreen ? null : writeBuffer;
    renderer.autoClear = false; // (화면을 다 덮는 그림이라 지울 필요가 없음)
    let src = raw; const D = this.dof.uDof.value.x > 0.0002 && !!this.dof.tDepth.value;
    if (D || renderer.warm) { const q = this.dq.material.uniforms, S = this.div > 1 ? null : this.bloom.renderTargetsVertical[0]; if (S) { this.dn.material.uniforms.tDiffuse.value = raw; renderer.setRenderTarget(S); this.dn.render(renderer); } /* (번짐이 쓰기 전이라 비어 있는 반 크기 그림판을 빌림) */ q.tDiffuse.value = raw; q.tSmall.value = S ? S.texture : raw; renderer.setRenderTarget(this.half); this.dq.render(renderer); if (D) src = this.half.texture; }
    if (!D && (this.uBlur.value > 0.001 || this.div > 1)) { this.hq.material.uniforms.tDiffuse.value = raw; renderer.setRenderTarget(this.half); this.hq.render(renderer); src = this.half.texture; }
    this._bloom(renderer, src);
    this.u.tDiffuse.value = raw; this.u.toneMappingExposure.value = renderer.toneMappingExposure;
    if (renderer.warm) this._up(); // (늘리는 셰이더도 미리)
    const end = this.small && !out ? this.up : out;
    renderer.setRenderTarget(this.fx ? this.ldr : end); this.quad.render(renderer);
    if (this.fx) { renderer.setRenderTarget(end); this.fx.render(renderer); }
    if (end !== out || renderer.warm) { renderer.setRenderTarget(out); this.cp.render(renderer); }
    renderer.autoClear = auto;
  }
}

export class Post {
  // samples: MSAA (PC), fxaa: 폰·태블릿은 MSAA 대신 FXAA (깊이 복사 문제·대역폭 줄이기)
  // overlay: { scene, near, far } 가까운 것(운전석)을 따로 그릴 때 (차 미리보기 1인칭). flat: 깊이를 안 봄 — 먼 곳 공기 없이, 속도 흐림은 화면 전체에 (게임)
  //   meterMinY: 화면 아래 이만큼은 측광에서 뺌
  constructor(renderer, scene, camera, sky, { samples = 4, fxaa = false, overlay = null, flat = false, meterMinY = 0, bloomDiv = 1, look = '', quick = false } = {}) {
    this.renderer = renderer;
    this.camera = camera;
    this.sky = sky;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // (v0.177 빠르게, 모습 그대로) 게임(fast)은 깊이 그림을 아무도 안 읽음 → 깊이 그림을 안 만들고, MSAA 깊이를 풀어 옮기지도 않음
    //   (사용자 PC 인텔 HD 4600 1080p '높음'에서 잰 것: 깊이 풀기 하나가 한 장에 4.7ms — 42ms 중 11%)
    const fast = flat && !overlay;
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType, samples, depthTexture: fast ? null : new THREE.DepthTexture(size.x, size.y), resolveDepthBuffer: !fast,
    });
    this.composer = new EffectComposer(renderer, rt);
    // (v0.235 사용자 사진 "도시 바닥이 아직 이런식으로 이상하게 떠") 크기는 늘 진짜 픽셀 수로 넘기는데, three.js가 화면 배율(폰은 1.5)을 한 번 더 곱해서
    //   안쪽 그림만 가로세로 1.5배로 커졌음 → 도시 길 바탕을 엉뚱한 자리에서 읽어 길이 까맣게 나왔고, 다른 맵도 픽셀을 2.25배 그렸음 (배율이 1인 PC에서는 안 보이던 것)
    this.composer.setPixelRatio(1);
    this.composer.addPass(new RenderPass(scene, camera));
    if (overlay) this.composer.addPass(new OverlayPass(overlay.scene, camera, overlay.near, overlay.far));
    if (fast) { this._fast(renderer, size, fxaa, meterMinY, bloomDiv, look, quick); return; } // (v0.101 게임)
    this.haze = new ShaderPass(HAZE);
    this.flat = flat;
    if (flat) this.haze.material.defines.FLAT = 1; // (v0.092 예전 게임은 운전석을 따로 그리며 깊이를 지워서 늘 이 모습이었음 — 그대로)
    this.haze.uniforms.uSkyLut.value = sky.lut.texture;
    this.composer.addPass(this.haze);
    this.meter = new MeterPass();
    this.meter.meterQuad.material.uniforms.uMinY.value = meterMinY;
    this.composer.addPass(this.meter);
    this.grade = new ShaderPass(GRADE);
    this.composer.addPass(this.grade);
    const [s, r, th] = POST.bloom;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), s, r, th);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    if (fxaa) {
      this.fxaa = new FXAAPass();
      this.composer.addPass(this.fxaa);
    }
    this.exposure = 1; // 시간대 노출 (daytime.exposureFor)
    this.night = 0;
  }

  // (v0.101) 게임: 묶은 후처리. haze·grade는 값만 (scene.js가 uBlur·uLift 등을 씀)
  // bloomDiv: 2면 번짐을 4분의 1 크기에서 (v0.102 아주 낮음)
  _fast(renderer, size, fxaa, meterMinY, bloomDiv, look, quick) {
    this.haze = new ShaderPass(HAZE); this.grade = new ShaderPass(GRADE);
    this.meter = new MeterPass(); this.meter.meterQuad.material.uniforms.uMinY.value = meterMinY;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), ...POST.bloom);
    this.composer.addPass(this.meter);
    this.dofU = { tDepth: { value: null }, uDof: { value: new THREE.Vector4(0, 10, 2, 0) }, uNF: { value: new THREE.Vector2(0.8, 160000) }, uWhip: { value: new THREE.Vector2() } };
    this.final = new FinalPass(this.haze, this.grade, this.bloom, fxaa, bloomDiv, look, quick, this.dofU);
    this.composer.addPass(this.final);
    this.exposure = 1; this.night = 0;
  }

  // small: 화면보다 작게 그려서 늘려 보여 줌 (자동 해상도, 게임만)
  setSize(w, h, small = false) {
    if (this.final) this.final.small = small;
    this.composer.setSize(w, h);
  }

  // (v0.042 한 화면 2인용) 그리는 카메라 바꾸기: 바깥 장면·운전석 장면·안개 모두
  setCamera(camera) {
    if (camera === this.camera) return;
    this.camera = camera;
    for (const p of this.composer.passes) if ('camera' in p) p.camera = camera;
  }

  // 늘 같은 밝기로 보이는 화면 재질 (level: 화면 밝기 0~1)
  displayMaterial(map, level = 0.85) {
    const g = this.grade.uniforms;
    const m = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: map }, tAdapt: { value: null }, uExpE: g.uExpE, uNight: g.uNight, uKey: g.uKey, uBright: g.uBright,
        uRange: g.uRange, uLevel: { value: level },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: DISPLAY_FRAG,
    });
    m.onBeforeRender = () => { m.uniforms.tAdapt.value = this.meter.texture; };
    return m;
  }

  // (v0.248) 아웃포커스를 쓰는 동안만 장면의 깊이를 그림으로 받음 (평소엔 깊이 그림을 안 만들어 빠름)
  _dofSet() {
    const D = this.dofU, rt = this.composer.readBuffer; if (!D) return; let t = this._dt;
    if (D.uDof.value.x > 0.0002) { if (!t || t.image.width !== rt.width || t.image.height !== rt.height) { if (t) { if (rt.depthTexture === t) rt.depthTexture = null; t.dispose(); } t = this._dt = new THREE.DepthTexture(rt.width, rt.height); } if (rt.depthTexture !== t) { rt.depthTexture = t; rt.resolveDepthBuffer = true; } D.tDepth.value = t; D.uNF.value.set(this.camera.near, this.camera.far); D.uDof.value.w = this._dn = ((this._dn || 0) + 0.61803) % 1; } // (w: 흐린 결을 장마다 바꿔서 무늬가 안 보이게)
    else if (t && rt.depthTexture === t) { rt.depthTexture = null; rt.resolveDepthBuffer = false; D.tDepth.value = null; }
  }

  // 카메라·시간이 확 바뀌었을 때: 적응 없이 바로 맞춤
  snap() {
    this.meter.snap = true;
  }

  render(dt = 1 / 60) {
    const c = this.camera, u = this.haze.uniforms; this._dofSet();
    u.tDepth.value = this.composer.readBuffer.depthTexture;
    u.uInvProj.value.copy(c.projectionMatrixInverse);
    u.uCamWorld.value.copy(c.matrixWorld);
    u.uCamY.value = c.getWorldPosition(this._cp || (this._cp = new THREE.Vector3())).y;
    u.uSunDir.value.copy(this.sky.uniforms.uSunDir.value);
    this.meter.dt = dt;
    const g = this.grade.uniforms;
    g.tAdapt.value = this.meter.texture;
    g.uExpE.value = this.exposure;
    g.uNight.value = this.night;
    // (성능 피드백) 게임(flat)은 먼 곳 공기를 안 그려서, 속도 흐림이 없을 땐 이 단계가 화면을 그대로 베끼기만 함 → 건너뜀 (보이는 건 똑같음)
    this.haze.enabled = !this.flat || u.uBlur.value > 0.001;
    this.composer.render(dt);
  }
}
