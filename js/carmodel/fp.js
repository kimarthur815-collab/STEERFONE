// 1인칭 (내 차 한 대, v0.021): 핸들 화면(속도·기어·회전수 막대·변속 불빛·랩 타임) · 핸들 따라 움직이는 팔 · 거울에 뒤가 비침
// 게임에 넣을 때도 그대로 씀:
//   const fp = new FirstPerson(car, { displayMaterial: (tex, level) => post.displayMaterial(tex, level), tier: Q.name });
//   fp.setEnabled(true); 매 프레임 fp.update(dt, { steerDeg, kmh, rpm, gear, lapMs, bestMs }); 그리기 전에 fp.renderMirror(renderer, 바깥 장면)
// 거울: 차 지붕 쪽에서 뒤를 넓게(가로 약 100°) 한 장 그리고, 거울 세 개가 저마다 반사 방향으로 그 그림을 읽음 (그리기 한 번)
import * as THREE from 'three';
import { COCKPIT as CK } from './layout.js';
import { PART } from './partlist.js';
import { driverRig, ik } from './driver.js';
import { wheelPoint } from './cabin.js';
import { CAR } from '../car.js';

const MIRROR = { high: { w: 768, h: 224, every: 1 }, mid: { w: 512, h: 150, every: 2 }, low: { w: 384, h: 112, every: 3 } };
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
  constructor(car, { displayMaterial, tier = 'high' }) {
    this.car = car;
    this.enabled = false;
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
    const { screen: sc, leds } = CK;
    const mk = (geo, level, a, b) => {
      const m = new THREE.Mesh(geo, displayMaterial(this.tex, level));
      m.matrixAutoUpdate = false;
      m.matrix.copy(face).setPosition(new THREE.Vector3(...wheelPoint(a, b, 0.0112)).sub(this.pivot));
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
    this.rig = driverRig();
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
    this.mirrors = this._findMirrors();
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
  }

  // 그물에서 거울 셋 찾기: 왼쪽(mirror_l)·오른쪽(mirror_r)·실내(interior) 부품의 거울 면 → 가운데, 맞춘 방향, 크기, 볼록 정도
  _findMirrors() {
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

  setEnabled(on) {
    this.enabled = on;
    const car = this.car;
    const s = on ? 1e-4 : 1;
    car.bones.driver_head.scale.setScalar(s); // 눈이 헬멧 안: 머리는 숨김
    car.bones.driver_arms.scale.setScalar(s); // 붙어 있는 팔 대신 움직이는 팔
    for (const a of this.arms) a.up.visible = a.fo.visible = on;
    this.display.visible = on;
    if (on) car.own.mirror = this.mirrorMat; else delete car.own.mirror;
    if (car.meshes.mirror) car.meshes.mirror.material = on ? this.mirrorMat : car.kit.materials.get('mirror');
    this._drawT = 1;
  }

  // data: { steerDeg (+ 오른쪽), kmh, rpm, gear ('R'·'N'·'1'~), lapMs, bestMs }
  update(dt, data) {
    Object.assign(this.data, data);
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
  renderMirror(renderer, scene) {
    if (!this.enabled) return;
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
    // 뒤 그림은 폰이면 몇 프레임에 한 번 (그 그림을 찍은 카메라 방향을 같이 넘김)
    this.frame++;
    if (this.frame % this.every !== 0) return;
    u.uRearView.value.copy(this.rearCam.matrixWorldInverse);
    const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // 그림자 지도는 이미 이번 프레임 것
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, this.rearCam);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = auto;
  }
}
