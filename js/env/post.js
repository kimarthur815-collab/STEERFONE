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
const ADAPT_FRAG = /* glsl */ `
uniform sampler2D tMeter, tPrev;
uniform float uK, uSnap;
varying vec2 vUv;
void main() {
  vec4 m = vec4(0.0);
  for (int y = 0; y < 32; y++) for (int x = 0; x < 64; x++) m += texelFetch(tMeter, ivec2(x, y), 0);
  m /= 2048.0;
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
    const one = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.adapt = [one(), one()];
    this.cur = 0;
    this.meterQuad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uMinY: { value: 0 } }, vertexShader: QUAD_VERT, fragmentShader: METER_FRAG }));
    this.adaptQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tMeter: { value: this.meter.texture }, tPrev: { value: null }, uK: { value: 0.1 }, uSnap: { value: 1 } },
      vertexShader: QUAD_VERT, fragmentShader: ADAPT_FRAG,
    }));
    this.dt = 1 / 60;
    this.snap = true;
  }
  get texture() { return this.adapt[this.cur].texture; }
  render(renderer, writeBuffer, readBuffer) {
    this.meterQuad.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.meter);
    this.meterQuad.render(renderer);
    const next = 1 - this.cur, u = this.adaptQuad.material.uniforms;
    u.tPrev.value = this.adapt[this.cur].texture;
    u.uK.value = 1 - Math.exp(-this.dt * POST.adaptSpeed);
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
const GRADE = {
  uniforms: {
    tDiffuse: { value: null }, tAdapt: { value: null },
    uExpE: { value: 1 }, uNight: { value: 0 }, uClamp: { value: POST.clampLum },
    uKey: { value: POST.autoKey }, uBright: { value: POST.brightKey }, uRange: { value: new THREE.Vector2(...POST.autoRange) },
    uCA: { value: 0 }, uFlash: { value: 0 }, // (v0.049 세게 부딪힘: 가장자리 색 갈라짐 · 번쩍)
    uLift: { value: 1 }, // (v0.071) 자동 노출 뒤에 곱하는 밝기 (처음 화면만 조금 밝게)
  },
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse, tAdapt;
uniform float uExpE, uNight, uClamp, uKey, uBright, uCA, uFlash, uLift;
uniform vec2 uRange;
varying vec2 vUv;
void main() {
  vec3 col;
  // 색 번짐 (v0.049): 세게 부딪힌 순간 화면 가장자리일수록 빨강·파랑이 바깥·안쪽으로 갈라짐
  if (uCA > 0.0005) {
    vec2 d = vUv - 0.5, o = d * (dot(d, d) * 4.0) * uCA * 0.035;
    col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
  } else col = texture2D(tDiffuse, vUv).rgb;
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
  gl_FragColor = vec4(col, 1.0);
}`,
};

export class Post {
  // samples: MSAA (PC), fxaa: 폰·태블릿은 MSAA 대신 FXAA (깊이 복사 문제·대역폭 줄이기)
  // overlay: { scene, near, far } 가까운 것(운전석)을 따로 그릴 때 (차 미리보기 1인칭). flat: 깊이를 안 봄 — 먼 곳 공기 없이, 속도 흐림은 화면 전체에 (게임)
  //   meterMinY: 화면 아래 이만큼은 측광에서 뺌
  constructor(renderer, scene, camera, sky, { samples = 4, fxaa = false, overlay = null, flat = false, meterMinY = 0 } = {}) {
    this.renderer = renderer;
    this.camera = camera;
    this.sky = sky;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(size.x, size.y),
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    if (overlay) this.composer.addPass(new OverlayPass(overlay.scene, camera, overlay.near, overlay.far));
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

  setSize(w, h) {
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

  // 카메라·시간이 확 바뀌었을 때: 적응 없이 바로 맞춤
  snap() {
    this.meter.snap = true;
  }

  render(dt = 1 / 60) {
    const c = this.camera, u = this.haze.uniforms;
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
