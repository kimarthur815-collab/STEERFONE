// 1인칭 (내 차 한 대, v0.021): 핸들 화면(속도·기어·회전수 막대·변속 불빛·랩 타임) · 핸들 따라 움직이는 팔 · 거울에 뒤가 비침
// 게임에 넣을 때도 그대로 씀:
//   const fp = new FirstPerson(car, { displayMaterial: (tex, level) => post.displayMaterial(tex, level), tier: Q.name });
//   fp.setEnabled(true); 매 프레임 fp.update(dt, { steerDeg, kmh, rpm, gear, lapMs, bestMs }); 그리기 전에 fp.renderMirror(renderer, 바깥 장면)
// 거울: 차 지붕 쪽에서 뒤를 넓게(가로 약 100°) 한 장 그리고, 거울 세 개가 저마다 반사 방향으로 그 그림을 읽음 (그리기 한 번)
import * as THREE from 'three';
import { COCKPIT as CK, cabinStyle } from './layout.js';
import { PART } from './partlist.js';
import { driverRig, ik } from './driver.js';
import { wheelPoint, mirrorFrame, pill } from './cabin.js';
import { CAR } from '../car.js';

const MIRROR = { high: { w: 768, h: 224, every: 1 }, mid: { w: 512, h: 150, every: 2 }, low: { w: 384, h: 112, every: 3 } };
// v0.022 룸미러 후보: A 진짜 거울 그림판, B 후방 카메라 그림판 (폰은 작게·가끔)
const MIRROR_A = { high: { w: 1024, h: 256, every: 1 }, mid: { w: 640, h: 160, every: 2 }, low: { w: 512, h: 128, every: 3 } };
const CAM_B = { high: { w: 900, h: 304, every: 1 }, mid: { w: 600, h: 202, every: 2 }, low: { w: 450, h: 152, every: 3 } };
const SCREEN_V = 240 / 288; // 캔버스 아래 240px = 화면, 위 48px = 변속 불빛 줄

// 소매 한 마디 (아래 0 → 위 L, 반지름 r0 → r1): 둥근 끝 + 천 주름(반지름이 살짝 출렁) + 정점 색
// 바깥쪽(로컬 +x)에 빨간 줄 1.5cm, cuff: 위 끝 3.5cm를 짙은 끝단으로
const SUIT = [0.05, 0.055, 0.068], STRIPE = [0.42, 0.025, 0.02], SUIT_END = [0.02, 0.02, 0.024];
function sleeve(r0, r1, L, { seg = 20, cuff = false, folds = 6 } = {}) {
  const p = [];
  for (let k = 4; k >= 1; k--) { const q = (k / 4) * (Math.PI / 2); p.push(new THREE.Vector2(r0 * Math.cos(q) + 1e-4, -r0 * Math.sin(q) * 0.8)); }
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, env = Math.min(1, t / 0.12) * Math.min(1, (1 - t) / 0.12);
    const r = (r0 + (r1 - r0) * t) * (1 + 0.032 * env * Math.sin(t * Math.PI * folds + 0.7) + 0.012 * env * Math.sin(t * Math.PI * folds * 2.3));
    p.push(new THREE.Vector2(r, t * L));
  }
  for (let k = 1; k <= 4; k++) { const q = (k / 4) * (Math.PI / 2); p.push(new THREE.Vector2(r1 * Math.cos(q) + 1e-4, L + r1 * Math.sin(q) * 0.8)); }
  const g = new THREE.LatheGeometry(p, seg);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z) || 1;
    const phi = Math.atan2(x, z), d = Math.abs(Math.atan2(Math.sin(phi - Math.PI / 2), Math.cos(phi - Math.PI / 2)));
    const c = cuff && y > L - 0.035 ? SUIT_END : d * r < 0.0075 ? STRIPE : SUIT;
    col.set(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
// 평면 (가로 w, 세로 h)에 캔버스의 v0~v1 줄을 붙임
function panel(w, h, v0, v1) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  return g;
}

export class FirstPerson {
  // post: 화면 노출을 맞출 때 씀 (B 후방 카메라 화면), 없으면 B 화면은 고정 밝기
  constructor(car, { displayMaterial, tier = 'high', post = null }) {
    this.car = car;
    this.enabled = false;
    const st = (this.style = car.kit.style || cabinStyle());
    const W = st.W;
    this.post = post;
    this.eye = new THREE.Vector3(...CK.eye);
    const X = new THREE.Vector3(1, 0, 0), Wu = new THREE.Vector3(...CK.wheelUp).normalize(), Wb = new THREE.Vector3(...CK.wheelBack).normalize();
    this.axis = Wb;
    this.pivot = new THREE.Vector3(...CK.wheel);
    const face = new THREE.Matrix4().makeBasis(X, Wu, Wb);

    // ---- 핸들 화면 + 변속 불빛 (핸들 뼈에 붙임 → 같이 돎). 노출과 상관없이 늘 같은 밝기
    // 그림판: 높은 단계는 1.5배(글자가 더 또렷), 그리는 좌표는 늘 512×288
    const cv = document.createElement('canvas');
    this.px = tier === 'high' ? 1.5 : 1;
    cv.width = 512 * this.px; cv.height = 288 * this.px;
    this.canvas = cv;
    this.ctx = cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const { screen: sc, leds } = W;
    const mk = (geo, level, a, b) => {
      const m = new THREE.Mesh(geo, displayMaterial(this.tex, level));
      m.matrixAutoUpdate = false;
      m.matrix.copy(face).setPosition(new THREE.Vector3(...wheelPoint(a, b, W.face)).sub(this.pivot));
      m.frustumCulled = false;
      m.renderOrder = 2;
      return m;
    };
    this.screen = mk(panel(sc.w, sc.h, 0, SCREEN_V), 0.95, sc.c[0], sc.c[1]);
    this.led = mk(panel(leds.w, leds.h, SCREEN_V, 1), 2.6, leds.c[0], leds.c[1]); // 밝게 → 빛 번짐
    this.display = new THREE.Group();
    this.display.add(this.screen, this.led);
    this.display.visible = false;
    car.bones.steer.add(this.display);
    this._drawT = 1;
    this.data = { steerDeg: 0, kmh: 0, rpm: CAR.idleRpm, gear: 'N', lapMs: 0, bestMs: 0 };

    // ---- 움직이는 팔 (어깨 → 팔꿈치 → 손목, 손목은 핸들과 같이 돎)
    this.rig = driverRig(W);
    const suit = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82 });
    this.arms = this.rig.arms.map((a) => {
      const up = new THREE.Mesh(sleeve(0.056, 0.046, this.rig.L1, { folds: 5 }), suit);
      const fo = new THREE.Mesh(sleeve(0.046, 0.035, this.rig.L2, { folds: 7, cuff: true }), suit);
      for (const m of [up, fo]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.visible = false; car.add(m); }
      return { ...a, up, fo, sh: new THREE.Vector3(...a.sh), wr: new THREE.Vector3(...a.wr) };
    });

    // ---- 거울: 뒤를 넓게 그릴 카메라 + 그림판 + 반사 방향으로 그림을 읽는 재질
    const M = MIRROR[tier] || MIRROR.high;
    this.every = M.every;
    this.frame = 0;
    this.rt = new THREE.WebGLRenderTarget(M.w, M.h, { type: THREE.HalfFloatType, depthBuffer: true });
    this.rearCam = new THREE.PerspectiveCamera(30, M.w / M.h, 0.5, 6000);
    this.rearCam.rotation.order = 'YXZ';
    this.rearCam.position.set(0, 1.1, 0.5); // 지붕 가운데에서
    this.rearCam.rotation.set(-0.045, Math.PI, 0); // 뒤를 보고 살짝 아래로
    car.add(this.rearCam);
    const tanV = Math.tan((this.rearCam.fov * Math.PI) / 360);
    this.mirrors = this._findMirrors(st.mirror === 'now');
    const V3 = () => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const u = {
      tRear: { value: this.rt.texture }, uRearView: { value: new THREE.Matrix4() }, uTan: { value: new THREE.Vector2(tanV * this.rearCam.aspect, tanV) },
      uMC: { value: V3() }, uMN: { value: V3() }, uMR: { value: V3() }, uMU: { value: V3() }, uMI: { value: V3() },
      uMH: { value: this.mirrors.map((m) => new THREE.Vector2(m.hw, m.hh)) }, uMK: { value: this.mirrors.map((m) => m.k) },
      uPaint: { value: new THREE.Color() },
    };
    this.mirrorU = u;
    const mm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    mm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMirWP;\nvarying vec3 vMirN;')
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvMirWP = (modelMatrix * vec4(transformed, 1.0)).xyz;')
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvMirN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tRear;
uniform mat4 uRearView;
uniform vec2 uTan;
uniform vec3 uMC[3], uMN[3], uMR[3], uMU[3], uMI[3];
uniform vec2 uMH[3];
uniform float uMK[3];
uniform vec3 uPaint;
varying vec3 vMirWP;
varying vec3 vMirN;
float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
{
  // 어느 거울인지 (가장 가까운 가운데): 0 왼쪽 · 1 오른쪽 · 2 실내
  int mi = 0; float bd = 1e9;
  for (int i = 0; i < 3; i++) { float dd = distance(vMirWP, uMC[i]); if (dd < bd) { bd = dd; mi = i; } }
  vec3 off = vMirWP - uMC[mi];
  float ox = dot(off, uMR[mi]), oy = dot(off, uMU[mi]);
  vec2 q = vec2(ox, oy) / uMH[mi]; // 거울 안 좌표 (-1~1)
  // 운전자가 맞춘 방향(uMN) + 볼록 거울 (가장자리로 갈수록 더 넓게 보임)
  vec3 Nm = normalize(uMN[mi] + uMR[mi] * (ox * uMK[mi]) + uMU[mi] * (oy * uMK[mi]));
  vec3 Vd = normalize(vMirWP - cameraPosition);
  vec3 R = reflect(Vd, Nm);
  vec3 rc = mat3(uRearView) * R;
  vec2 p = rc.xy / max(-rc.z, 0.02);
  vec2 uv = vec2(p.x / uTan.x, p.y / uTan.y) * 0.5 + 0.5;
  float edge = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0;
  float inside = step(0.0, -rc.z) * (1.0 - smoothstep(0.97, 1.03, edge));
  vec3 c = texture2D(tRear, clamp(uv, 0.003, 0.997)).rgb * 0.66; // 반사율 약 66%
  c = mix(vec3(0.02), c, inside);
  if (mi == 2) {
    // 실내 백미러: 뒷유리 틀(둥근 사각) 안으로 바깥이 보이고, 둘레는 어두운 실내 · 롤케이지 관 · 날개 그림자
    vec2 w = abs(q - vec2(0.0, 0.06)) - vec2(0.62, 0.42);
    float win = 1.0 - smoothstep(-0.02, 0.05, length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - 0.22);
    float cage = 1.0 - smoothstep(0.035, 0.06, min(min(segD(q, vec2(-0.6, -0.9), vec2(-0.53, 0.6)), segD(q, vec2(0.6, -0.9), vec2(0.53, 0.6))), segD(q, vec2(-0.53, 0.56), vec2(0.53, 0.56))));
    float wing = (1.0 - smoothstep(0.03, 0.05, abs(q.y - 0.2))) * (1.0 - smoothstep(0.66, 0.7, abs(q.x)));
    c = mix(vec3(0.018, 0.017, 0.016), c, win);
    c = mix(c, vec3(0.035, 0.036, 0.04), max(cage, wing * 0.9));
  } else {
    // 옆 거울: 안쪽 약 16%에 내 차 옆구리 (도장 색, 위가 조금 밝게)
    float inner = dot(off, uMI[mi]) / uMH[mi].x;
    float flank = smoothstep(0.6, 0.7, inner);
    vec3 body = uPaint * (0.22 + 0.3 * smoothstep(-1.0, 1.0, q.y)) + vec3(0.04) * smoothstep(0.85, 0.95, inner);
    c = mix(c, body, flank);
  }
  diffuseColor.rgb = c;
}`);
    };
    mm.customProgramCacheKey = () => 'fp-mirror';
    this.mirrorMat = mm;
    // 거울 계산용 (매 프레임 새로 만들지 않게)
    Object.assign(this, { _t: new THREE.Vector3(), _z: new THREE.Vector3(), _x: new THREE.Vector3(), _y: new THREE.Vector3(), _p: new THREE.Vector3(), _nn: new THREE.Vector3(), _r: new THREE.Vector3(),
      _camL: new THREE.Matrix4(), _rot: new THREE.Matrix4(), _plane: new THREE.Plane(), _clip: new THREE.Vector4(), _q4: new THREE.Vector4() });
    if (st.mirror === 'a') this._initMirrorA(st.M, tier);
    if (st.mirror === 'b') this._initCamB(st.M, tier);
  }

  // 그물에서 거울 셋 찾기: 왼쪽(mirror_l)·오른쪽(mirror_r)·실내(interior) 부품의 거울 면 → 가운데, 맞춘 방향, 크기, 볼록 정도
  // inside: 실내 백미러도 같은 그림판으로 (v0.021 'now'). 후보 A·B는 따로 그림 → 셋째 자리는 멀리 치움
  _findMirrors(inside = true) {
    const g = this.car.kit.geos.mirror, P = g.attributes.position, S = g.attributes.skinIndex;
    const E = new THREE.Vector3(...CK.eye);
    const defs = [
      { part: PART.mirror_l, target: [-0.2, -0.025, 1], inward: [1, 0, 0], k: 1 / 0.6 },
      { part: PART.mirror_r, target: [0.2, -0.025, 1], inward: [-1, 0, 0], k: 1 / 0.6 },
      { part: PART.interior, target: [0, -0.045, 1], inward: [0, 0, 0], k: 1 / 1.6 },
    ];
    return defs.map((d) => {
      const c = new THREE.Vector3(), v = new THREE.Vector3(), list = [];
      for (let i = 0; i < P.count; i++) if (S.getX(i) === d.part) { v.fromBufferAttribute(P, i); c.add(v); list.push(v.clone()); }
      if (list.length) c.divideScalar(list.length);
      if (d.part === PART.interior && !inside) { c.set(0, -100, 0); list.length = 0; }
      const dEye = c.clone().sub(E).normalize();
      const n = new THREE.Vector3(...d.target).normalize().sub(dEye).normalize(); // 이 방향이 반사돼 보이게 맞춘 거울
      const r = new THREE.Vector3(0, 1, 0).cross(n).normalize(), up = n.clone().cross(r);
      let hw = 0.01, hh = 0.01;
      for (const q of list) { const o = q.clone().sub(c); hw = Math.max(hw, Math.abs(o.dot(r))); hh = Math.max(hh, Math.abs(o.dot(up))); }
      const inward = new THREE.Vector3(...d.inward);
      inward.addScaledVector(n, -inward.dot(n));
      if (inward.lengthSq() > 1e-6) inward.normalize();
      return { c, n, r, up, inward, hw, hh, k: d.k };
    });
  }

  // ---- 룸미러 A: 넓은 볼록 거울. 운전자 눈을 거울면으로 뒤집은 자리에서 거울 너머를 그림 (바깥 + 내 차 실내)
  // 거울면에 맞춘 비스듬한 가까운 면(oblique near)으로 거울 앞쪽 물건은 잘라 냄. 볼록: 가장자리로 갈수록 넓게 (법선을 기울임)
  _initMirrorA(M, tier) {
    const R = MIRROR_A[tier] || MIRROR_A.high, f = mirrorFrame(M);
    this.mA = { C: new THREE.Vector3(...f.C), n: new THREE.Vector3(...f.n), u: new THREE.Vector3(...f.u), v: new THREE.Vector3(...f.v), W: M.size[0], H: M.size[1], k: M.curv, every: R.every };
    this.rtA = new THREE.WebGLRenderTarget(R.w, R.h, { type: THREE.HalfFloatType, depthBuffer: true });
    this.camA = new THREE.PerspectiveCamera();
    this.camA.matrixAutoUpdate = false;
    this.camA.matrixWorldAutoUpdate = false;
    const uA = (this.uA = {
      tMir: { value: this.rtA.texture }, uTexMat: { value: new THREE.Matrix4() }, uEyeV: { value: new THREE.Vector3() }, uEyeL: { value: new THREE.Vector3() },
      uC: { value: this.mA.C }, uN: { value: this.mA.n }, uU: { value: this.mA.u }, uV: { value: this.mA.v }, uLocal: { value: new THREE.Matrix4() },
      uK: { value: M.curv }, uRefl: { value: M.refl }, uHalf: { value: new THREE.Vector2(M.size[0] / 2, M.size[1] / 2) },
    });
    const mat = new THREE.ShaderMaterial({
      uniforms: uA,
      vertexShader: 'uniform mat4 uLocal; varying vec3 vLP; void main() { vLP = (uLocal * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tMir;
uniform mat4 uTexMat;
uniform vec3 uEyeL, uEyeV, uC, uN, uU, uV;
uniform float uK, uRefl;
uniform vec2 uHalf;
varying vec3 vLP;
void main() {
  // 전부 차 좌표 (그림판을 몇 프레임에 한 번 그려도 내 차 실내는 거울에 붙어 있게)
  vec3 off = vLP - uC;
  float ox = dot(off, uU), oy = dot(off, uV);
  vec3 N = normalize(uN + uU * (ox * uK) + uV * (oy * uK));
  vec3 R = reflect(normalize(vLP - uEyeL), N);
  vec4 q = uTexMat * vec4(uEyeV + R, 1.0);
  vec2 uv = q.xy / q.w;
  vec3 c = texture2D(tMir, clamp(uv, 0.002, 0.998)).rgb;
  // 은 거울 약 80% + 살짝 푸른 눈부심 방지 + 가장자리 1mm 어둡게 (유리 모서리)
  vec2 e = abs(vec2(ox, oy)) / uHalf;
  float edge = smoothstep(0.985, 1.0, max(e.x, e.y * 0.9 + e.x * 0.1));
  gl_FragColor = vec4(c * uRefl * vec3(0.93, 0.97, 1.0) * (1.0 - 0.6 * edge), 1.0);
}`,
    });
    const P2 = pill(M.size[0] + 0.0005, M.size[1] + 0.0005, 8).map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.ShapeGeometry(new THREE.Shape(P2));
    const m = new THREE.Mesh(geo, mat);
    m.matrixAutoUpdate = false;
    m.matrix.makeBasis(this.mA.u, this.mA.v, this.mA.n).setPosition(this.mA.C.clone().addScaledVector(this.mA.n, 0.0009));
    uA.uLocal.value.copy(m.matrix);
    m.frustumCulled = false;
    m.visible = false;
    this.car.add(m);
    this.mirrorMeshA = m;
  }

  // ---- 룸미러 B: 뒤 데크 카메라 → 넓은 화면. 거울처럼 좌우를 뒤집고, 노출은 눈과 같이 맞춘 뒤 화면 밝기로
  // 다가오는 차: 둘레에 모서리 표시 (가까울수록 빨강), 옆에 붙으면 그쪽 끝 띠가 깜빡임
  _initCamB(M, tier) {
    const R = CAM_B[tier] || CAM_B.high, f = mirrorFrame(M);
    this.mB = { C: new THREE.Vector3(...f.C), n: new THREE.Vector3(...f.n), u: new THREE.Vector3(...f.u), v: new THREE.Vector3(...f.v), every: R.every, frame: 0 };
    this.rtB = new THREE.WebGLRenderTarget(R.w, R.h, { type: THREE.HalfFloatType, depthBuffer: true });
    const aspect = M.size[0] / M.size[1];
    const vfov = (2 * Math.atan(Math.tan((M.cam.hfov * Math.PI) / 360) / aspect) * 180) / Math.PI;
    this.camB = new THREE.PerspectiveCamera(vfov, aspect, 0.5, 4000);
    this.camB.rotation.order = 'YXZ';
    this.camB.position.set(...M.cam.pos);
    this.camB.rotation.set(M.cam.pitch, Math.PI, 0);
    this.car.add(this.camB);
    const g = this.post ? this.post.grade.uniforms : null;
    const uB = (this.uB = {
      tCam: { value: this.rtB.texture }, tAdapt: { value: null },
      uExpE: g ? g.uExpE : { value: 1 }, uNight: g ? g.uNight : { value: 0 }, uKey: g ? g.uKey : { value: 0.18 }, uBright: g ? g.uBright : { value: 0.34 },
      uRange: g ? g.uRange : { value: new THREE.Vector2(-2, 0.5) }, uLevel: { value: 0.9 }, uFixed: { value: g ? 0 : 1 },
      uBox: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uBoxC: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
      uSide: { value: new THREE.Vector2() }, uAspect: { value: aspect }, uRes: { value: new THREE.Vector2(R.w, R.h) },
    });
    const mat = new THREE.ShaderMaterial({
      uniforms: uB,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D tCam, tAdapt;
uniform float uExpE, uNight, uKey, uBright, uLevel, uFixed, uAspect;
uniform vec2 uRange, uSide, uRes;
uniform vec4 uBox[3];
uniform vec3 uBoxC[3];
varying vec2 vUv;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float bracket(vec2 p, vec4 b) {
  // 네모 b의 네 모서리만 (길이 = 짧은 변의 30%), 굵기 약 화면 높이의 1.6%
  vec2 lo = b.xy, hi = b.zw, sz = hi - lo;
  float tw = 0.016, tx = tw / uAspect, L = 0.3 * min(sz.x * uAspect, sz.y);
  vec2 d0 = p - lo, d1 = hi - p;
  float inX = step(-tx, d0.x) * step(-tx, d1.x), inY = step(-tw, d0.y) * step(-tw, d1.y);
  float nearX = max(step(abs(d0.x), tx), step(abs(d1.x), tx)), nearY = max(step(abs(d0.y), tw), step(abs(d1.y), tw));
  float cornerX = max(step(d0.x * uAspect, L), step(d1.x * uAspect, L)), cornerY = max(step(d0.y, L), step(d1.y, L));
  return inX * inY * max(nearX * cornerY, nearY * cornerX);
}
void main() {
  float e = 1.0;
  if (uFixed < 0.5) {
    vec2 a = texture2D(tAdapt, vec2(0.5)).rg;
    float want = min(uKey / exp2(a.x), uBright / exp2(a.y));
    e = uExpE * exp2(clamp(log2(want / uExpE), uRange.x, uRange.y * (1.0 - uNight)));
  }
  vec2 uv = vec2(1.0 - vUv.x, vUv.y); // 거울처럼 좌우 뒤집기
  vec3 img = aces(texture2D(tCam, uv).rgb * e * 1.15);
  // 화면 느낌: 검은 바닥이 살짝 뜸, 가장자리 조금 어둡게
  vec2 vc = vUv - 0.5;
  float vig = 1.0 - 0.3 * dot(vc * vec2(1.0, uAspect * 0.5), vc * vec2(1.0, uAspect * 0.5));
  img = (img * 0.95 + vec3(0.006, 0.007, 0.009)) * vig;
  // 다가오는 차 표시
  for (int i = 0; i < 3; i++) {
    float on = step(0.001, dot(uBoxC[i], vec3(1.0)));
    img = mix(img, uBoxC[i], on * bracket(vUv, uBox[i]));
  }
  // 옆에 붙은 차: 그쪽 끝 띠 (주황, 깜빡임은 uSide 값으로)
  float sl = uSide.x * (1.0 - smoothstep(0.0, 0.035, vUv.x)), sr = uSide.y * smoothstep(0.965, 1.0, vUv.x);
  img = mix(img, vec3(1.0, 0.55, 0.05), clamp(max(sl, sr), 0.0, 1.0) * 0.85);
  gl_FragColor = vec4(img * uLevel / e, 1.0);
}`,
    });
    if (this.post) mat.onBeforeRender = () => { uB.tAdapt.value = this.post.meter.texture; };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(M.size[0] + 0.0005, M.size[1] + 0.0005), mat);
    m.matrixAutoUpdate = false;
    m.matrix.makeBasis(this.mB.u, this.mB.v, this.mB.n).setPosition(this.mB.C.clone().addScaledVector(this.mB.n, 0.0009));
    m.frustumCulled = false;
    m.visible = false;
    this.car.add(m);
    this.camScreen = m;
    this._box = new THREE.Box3();
  }

  setEnabled(on) {
    this.enabled = on;
    const car = this.car;
    const s = on ? 1e-4 : 1;
    car.bones.driver_head.scale.setScalar(s); // 눈이 헬멧 안: 머리는 숨김
    car.bones.driver_arms.scale.setScalar(s); // 붙어 있는 팔 대신 움직이는 팔
    for (const a of this.arms) a.up.visible = a.fo.visible = on;
    this.display.visible = on;
    this._warm = 0;
    if (this.mirrorMeshA) this.mirrorMeshA.visible = on;
    if (this.camScreen) this.camScreen.visible = on;
    if (on) car.own.mirror = this.mirrorMat; else delete car.own.mirror;
    if (car.meshes.mirror) car.meshes.mirror.material = on ? this.mirrorMat : car.kit.materials.get('mirror');
    this._drawT = 1;
  }

  // data: { steerDeg (+ 오른쪽), kmh, rpm, gear ('R'·'N'·'1'~), lapMs, bestMs }
  // data.others: 다른 차들 (Object3D, B 화면에 다가오는 차 표시)
  update(dt, data) {
    Object.assign(this.data, data);
    this.others = data.others || this.others || [];
    this.time = (this.time || 0) + dt;
    if (!this.enabled) return;
    const car = this.car, d = this.data;
    car.setSteerWheel(d.steerDeg);
    // 팔: 손목이 핸들과 같이 돎 → 두 마디로 굽힘 (팔꿈치는 바깥 아래로)
    const q = this._q || (this._q = new THREE.Quaternion());
    q.setFromAxisAngle(this.axis, (-d.steerDeg * Math.PI) / 180);
    const dir = this._dir || (this._dir = new THREE.Vector3()), xl = this._xl || (this._xl = new THREE.Vector3());
    const zl = this._zl || (this._zl = new THREE.Vector3()), m4 = this._m4 || (this._m4 = new THREE.Matrix4());
    // 마디 방향(로컬 y)으로 돌리되 빨간 줄(로컬 +x)이 바깥·위를 보게
    const orient = (mesh, from, to, s) => {
      dir.copy(to).sub(from).normalize();
      xl.set(s * 0.8, 0.6, 0).addScaledVector(dir, -(s * 0.8 * dir.x + 0.6 * dir.y)).normalize();
      zl.crossVectors(xl, dir);
      mesh.quaternion.setFromRotationMatrix(m4.makeBasis(xl, dir, zl));
      mesh.position.copy(from);
    };
    for (const a of this.arms) {
      const wr = (a._w || (a._w = new THREE.Vector3())).copy(a.wr).sub(this.pivot).applyQuaternion(q).add(this.pivot);
      // 팔꿈치 방향: 손이 위로 가면(핸들을 크게 돌림) 팔꿈치도 바깥으로 들림
      const lift = Math.max(0, wr.y - a.wr.y) * 4;
      const el = new THREE.Vector3(...ik(a.sh.toArray(), wr.toArray(), this.rig.L1, this.rig.L2, [a.s * (0.2 + lift), -0.95 + lift * 0.6, 0.2]));
      orient(a.up, a.sh, el, a.s);
      orient(a.fo, el, wr, a.s);
    }
    // 화면은 초당 약 20번 다시 그림
    this._drawT += dt;
    if (this._drawT >= 0.05) { this._drawT = 0; this.draw(); }
  }

  // 핸들 화면 그리기 (폰에서도 읽히게 숫자를 크게: 기어 > 속도 > 랩 시간, 작은 글씨는 최소)
  draw() {
    const g = this.ctx, d = this.data, W = 512;
    g.setTransform(this.px, 0, 0, this.px, 0, 0);
    const shift = CAR.shiftUpRpm, red = CAR.redline;
    const atShift = d.rpm >= shift - 50, flash = atShift && Math.floor(performance.now() / 90) % 2 === 0;
    const F = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
    // 변속 불빛 15개: 초록 5 · 빨강 5 · 파랑 5, 변속할 때가 되면 전부 파랗게 깜빡
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, 48);
    const lit = Math.max(0, Math.min(15, Math.round(((d.rpm - 4600) / (shift - 4600)) * 15)));
    for (let k = 0; k < 15; k++) {
      const on = atShift ? flash : k < lit;
      const col = atShift ? '#3a78ff' : k < 5 ? '#22ff4c' : k < 10 ? '#ff2a2a' : '#3a78ff';
      g.fillStyle = on ? col : k < 5 ? '#08200d' : k < 10 ? '#260909' : '#0a1330';
      g.beginPath(); g.arc(W / 2 + (k - 7) * 31.5, 24, 11.5, 0, Math.PI * 2); g.fill();
    }
    // 화면 (y 48~288)
    const y0 = 48;
    g.fillStyle = '#05070a';
    g.fillRect(0, y0, W, 240);
    // 회전수 막대 (위 끝)
    const segs = 40, x0 = 14, bw = (W - 2 * x0) / segs;
    const f = Math.max(0, Math.min(1, d.rpm / red));
    for (let k = 0; k < segs; k++) {
      const t = (k + 0.5) / segs, on = t <= f;
      g.fillStyle = on ? (t < 0.7 ? '#2bd94a' : t < 0.87 ? '#ffc61a' : '#ff3030') : '#151b24';
      g.fillRect(x0 + k * bw + 1.5, y0 + 6, bw - 3, 26);
    }
    const fmt = (ms) => { const s = ms / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; };
    g.textBaseline = 'alphabetic';
    // 둘째 줄: 랩 시간(왼쪽) · 가장 빠른 바퀴(오른쪽)
    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = F(800, 44);
    g.fillText(fmt(d.lapMs), 22, y0 + 78);
    if (d.bestMs > 0) {
      g.textAlign = 'right';
      g.fillStyle = '#c4a2ff';
      g.font = F(700, 32);
      g.fillText(`BEST ${fmt(d.bestMs)}`, W - 22, y0 + 76);
    }
    // 아래 큰 줄: 속도 + km/h (왼쪽) · 기어 (오른쪽 가운데, 변속할 때 파란 바탕)
    g.textAlign = 'right';
    g.fillStyle = '#ffffff';
    g.font = F(800, 104);
    g.fillText(String(Math.round(d.kmh)), 228, y0 + 186);
    g.fillStyle = '#9fb0c2';
    g.font = F(700, 38);
    g.fillText('km/h', 228, y0 + 228);
    if (flash) { g.fillStyle = '#1d4fd8'; g.fillRect(314, y0 + 92, 128, 146); }
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = F(900, 168);
    g.fillText(String(d.gear), 378, y0 + 228);
    this.tex.needsUpdate = true;
  }

  // 거울 그림: 바깥 장면(내 차는 운전석 장면에 따로 있어 안 보임)을 뒤로 그림. 폰은 몇 프레임에 한 번
  // cockpit: 운전석 장면 (후보 A·B는 내 차도 같이 그림), camera: 지금 눈 (후보 A: 거울에 비친 눈 자리)
  renderMirror(renderer, scene, { cockpit = null, camera = null } = {}) {
    if (!this.enabled) return;
    // 켠 뒤 처음 두 프레임은 건너뜀: 그림자 지도가 아직 없을 때 그리면 그림자 받는 재질이 엉뚱한 그림을 읽음
    if ((this._warm = (this._warm || 0) + 1) < 3) return;
    this.car.updateMatrixWorld(true);
    // 거울 셋의 자리·방향은 매 프레임 세계 좌표로 (차가 움직이니)
    const M = this.car.matrixWorld, R3 = (this._n3 || (this._n3 = new THREE.Matrix3())).setFromMatrix4(M), u = this.mirrorU;
    this.mirrors.forEach((m, i) => {
      u.uMC.value[i].copy(m.c).applyMatrix4(M);
      u.uMN.value[i].copy(m.n).applyMatrix3(R3).normalize();
      u.uMR.value[i].copy(m.r).applyMatrix3(R3).normalize();
      u.uMU.value[i].copy(m.up).applyMatrix3(R3).normalize();
      u.uMI.value[i].copy(m.inward).applyMatrix3(R3);
    });
    u.uPaint.value.copy(this.car.helmet.color); // 헬멧 색 = 차 바탕색
    const inv = (this._inv || (this._inv = new THREE.Matrix4())).copy(M).invert();
    if (this.mA && camera) this.uA.uEyeL.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv);
    if (this.mB) this._marks(inv);
    this.frame++;
    const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, ac = renderer.autoClear;
    renderer.shadowMap.autoUpdate = false; // 그림자 지도는 이미 이번 프레임 것
    // 옆 거울(+ v0.021 실내 거울): 뒤 그림은 폰이면 몇 프레임에 한 번 (그 그림을 찍은 카메라 방향을 같이 넘김)
    if (this.frame % this.every === 0) {
      u.uRearView.value.copy(this.rearCam.matrixWorldInverse);
      renderer.setRenderTarget(this.rt);
      renderer.render(scene, this.rearCam);
    }
    if (this.mA && camera && this.frame % this.mA.every === 0) this._renderA(renderer, scene, cockpit);
    if (this.mB && this.frame % this.mB.every === 0) this._renderB(renderer, scene, cockpit);
    renderer.setRenderTarget(prev);
    renderer.autoClear = ac;
    renderer.shadowMap.autoUpdate = auto;
  }

  // 룸미러 A 그림: 눈을 거울면으로 뒤집은 자리(차 좌표) → 거울 네 귀·변 가운데의 반사 방향이 다 들어가게 시야를 맞춤
  _renderA(renderer, scene, cockpit) {
    const A = this.mA, car = this.car, M = car.matrixWorld, cam = this.camA, uA = this.uA;
    const eyeL = uA.uEyeL.value;
    const evL = uA.uEyeV.value.copy(eyeL).addScaledVector(A.n, -2 * this._t.copy(eyeL).sub(A.C).dot(A.n));
    const z = this._z.copy(evL).sub(A.C).normalize(), x = this._x.crossVectors(A.v, z).normalize(), y = this._y.crossVectors(z, x);
    const camL = this._camL.makeBasis(x, y, z).setPosition(evL);
    cam.matrixWorld.multiplyMatrices(M, camL);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const rotInv = this._rot.copy(camL).invert();
    let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
    for (const [sx, sy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
      const ox = (sx * A.W) / 2, oy = (sy * A.H) / 2;
      const P = this._p.copy(A.C).addScaledVector(A.u, ox).addScaledVector(A.v, oy);
      const N = this._nn.copy(A.n).addScaledVector(A.u, ox * A.k).addScaledVector(A.v, oy * A.k).normalize();
      const R = this._r.copy(P).sub(eyeL).normalize().reflect(N).transformDirection(rotInv);
      const px = R.x / -R.z, py = R.y / -R.z;
      l = Math.min(l, px); r = Math.max(r, px); b = Math.min(b, py); t = Math.max(t, py);
    }
    const mx = (r - l) * 0.03, my = (t - b) * 0.05, near = 0.05;
    const pm = cam.projectionMatrix;
    pm.makePerspective((l - mx) * near, (r + mx) * near, (t + my) * near, (b - my) * near, near, 4000);
    // 가까운 면 = 거울면 (거울 앞쪽 — 앞유리·대시보드 — 은 안 그림)
    const plane = this._plane.setFromNormalAndCoplanarPoint(this._t.copy(A.n).transformDirection(M), this._p.copy(A.C).applyMatrix4(M)).applyMatrix4(cam.matrixWorldInverse);
    const clip = this._clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), q = this._q4, e = pm.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    cam.projectionMatrixInverse.copy(pm).invert();
    // 차 좌표 점 → 그림판 uv
    uA.uTexMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(pm).multiply(cam.matrixWorldInverse).multiply(M);
    renderer.setRenderTarget(this.rtA);
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(scene, cam);
    if (cockpit) {
      // 내 차 실내 (거울에는 내 헬멧도 비칠 수 있게 머리를 잠깐 보임)
      renderer.clearDepth();
      // 유리는 빼고 (안에서 비스듬히 본 뒷유리가 하늘을 하얗게 비춰 뒤가 가려짐 — 실제 거울로는 거의 투명하게 보임)
      // 내 헬멧도 안 비춤: 거울이 눈 가까이 오른쪽에 있어 헬멧이 바로 뒤차를 가림 (진짜 차는 거울이 가운데라 안 보임)
      const glass = car.meshes.glass;
      this.mirrorMeshA.visible = false;
      if (glass) glass.visible = false;
      renderer.render(cockpit, cam);
      this.mirrorMeshA.visible = true;
      if (glass) glass.visible = true;
    }
  }

  // 룸미러 B 그림: 뒤 데크 카메라 (바깥은 0.5m~, 내 차는 3cm~30m로 따로)
  _renderB(renderer, scene, cockpit) {
    const cam = this.camB;
    renderer.setRenderTarget(this.rtB);
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    cam.near = 0.5; cam.far = 4000; cam.updateProjectionMatrix();
    renderer.render(scene, cam);
    if (cockpit) {
      renderer.clearDepth();
      cam.near = 0.03; cam.far = 30; cam.updateProjectionMatrix();
      this.camScreen.visible = false; // 자기 그림판을 읽는 화면은 그리지 않음
      renderer.render(cockpit, cam);
      this.camScreen.visible = true;
    }
  }

  // B 화면 표시: 뒤 60m 안의 차는 화면에서 차를 감싸는 모서리 (10m 안 빨강, 25m 안 주황, 그 밖 초록), 옆에 붙으면 끝 띠 깜빡
  _marks(inv) {
    const uB = this.uB, cam = this.camB, others = this.others || [];
    cam.near = 0.5; cam.far = 4000; cam.updateProjectionMatrix();
    const vp = this._vp || (this._vp = new THREE.Matrix4());
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const p = this._p || (this._p = new THREE.Vector3()), loc = this._loc || (this._loc = new THREE.Vector3());
    let k = 0, sl = 0, sr = 0;
    const blink = Math.sin((this.time || 0) * 14) > -0.2 ? 1 : 0.25;
    for (const o of others) {
      if (!o || !o.visible) continue;
      loc.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv); // 내 차 좌표 (+z = 뒤)
      const dist = loc.length();
      if (loc.z > -2 && loc.z < 5 && Math.abs(loc.x) > 1.1 && Math.abs(loc.x) < 4.5) { if (loc.x < 0) sl = blink; else sr = blink; }
      if (k >= 3 || loc.z < 3 || dist > 60) continue;
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0, ok = true;
      for (let c = 0; c < 8; c++) {
        p.set(c & 1 ? 0.97 : -0.97, c & 2 ? 1.22 : 0.08, c & 4 ? 2.25 : -2.25).applyMatrix4(o.matrixWorld).applyMatrix4(vp);
        if (p.z > 1) { ok = false; break; }
        const sx = 1 - (p.x * 0.5 + 0.5), sy = p.y * 0.5 + 0.5; // 화면은 좌우 뒤집힘
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      if (!ok || x1 < 0 || x0 > 1 || y1 < 0 || y0 > 1) continue;
      uB.uBox.value[k].set(x0, y0, x1, y1);
      uB.uBoxC.value[k].set(...(dist < 10 ? [1.0, 0.12, 0.08] : dist < 25 ? [1.0, 0.62, 0.08] : [0.3, 0.95, 0.4]));
      k++;
    }
    for (; k < 3; k++) uB.uBoxC.value[k].set(0, 0, 0);
    uB.uSide.value.set(sl, sr);
  }

  dispose() {
    for (const t of [this.rt, this.rtA, this.rtB]) if (t) t.dispose();
    this.tex.dispose();
    for (const m of [this.screen, this.led, this.mirrorMeshA, this.camScreen]) if (m) { m.geometry.dispose(); m.material.dispose(); m.removeFromParent(); }
    for (const a of this.arms) { a.up.geometry.dispose(); a.fo.geometry.dispose(); a.up.removeFromParent(); a.fo.removeFromParent(); }
    if (this.arms[0]) this.arms[0].up.material.dispose();
    this.mirrorMat.dispose();
  }
}
