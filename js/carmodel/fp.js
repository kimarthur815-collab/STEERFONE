// 1인칭 (내 차 한 대, v0.021): 핸들 화면(속도·기어·회전수 막대·변속 불빛·랩 타임) · 핸들 따라 움직이는 팔 · 거울에 뒤가 비침
// 게임에 넣을 때도 그대로 씀:
//   const fp = new FirstPerson(car, { displayMaterial: (tex, level) => post.displayMaterial(tex, level), tier: Q.name });
//   fp.setEnabled(true); 매 프레임 fp.update(dt, { steerDeg, kmh, rpm, gear, lapMs, bestMs }); 그리기 전에 fp.renderMirror(renderer, 바깥 장면)
// 거울: 차 지붕 쪽에서 뒤를 넓게(가로 약 100°) 한 장 그리고, 거울 세 개가 저마다 반사 방향으로 그 그림을 읽음 (그리기 한 번)
import * as THREE from 'three';
import { COCKPIT as CK } from './layout.js';
import { driverRig, ik } from './driver.js';
import { wheelPoint } from './cabin.js';
import { CAR } from '../car.js';

const MIRROR = { high: { w: 768, h: 224, every: 1 }, mid: { w: 512, h: 150, every: 2 }, low: { w: 384, h: 112, every: 3 } };
const SCREEN_V = 240 / 288; // 캔버스 아래 240px = 화면, 위 48px = 변속 불빛 줄

// 둥근 끝 원통 (아래 0 → 위 L, 반지름 r0 → r1)
function capsule(r0, r1, L, seg = 16) {
  const p = [];
  for (let k = 4; k >= 1; k--) { const q = (k / 4) * (Math.PI / 2); p.push(new THREE.Vector2(r0 * Math.cos(q) + 1e-4, -r0 * Math.sin(q) * 0.8)); }
  p.push(new THREE.Vector2(r0, 0), new THREE.Vector2(r1, L));
  for (let k = 1; k <= 4; k++) { const q = (k / 4) * (Math.PI / 2); p.push(new THREE.Vector2(r1 * Math.cos(q) + 1e-4, L + r1 * Math.sin(q) * 0.8)); }
  return new THREE.LatheGeometry(p, seg);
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
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 288;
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
    const suit = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.085, 0.093, 0.112), roughness: 0.85 });
    this.arms = this.rig.arms.map((a) => {
      const up = new THREE.Mesh(capsule(0.056, 0.047, this.rig.L1), suit);
      const fo = new THREE.Mesh(capsule(0.045, 0.034, this.rig.L2), suit);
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
    const u = { tRear: { value: this.rt.texture }, uRearView: { value: new THREE.Matrix4() }, uTan: { value: new THREE.Vector2(tanV * this.rearCam.aspect, tanV) } };
    this.mirrorU = u;
    const mm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    mm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMirWP;\nvarying vec3 vMirN;')
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvMirWP = (modelMatrix * vec4(transformed, 1.0)).xyz;')
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvMirN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tRear;\nuniform mat4 uRearView;\nuniform vec2 uTan;\nvarying vec3 vMirWP;\nvarying vec3 vMirN;')
        .replace('#include <map_fragment>', `#include <map_fragment>
{
  // 눈 → 거울 방향을 거울 면에서 반사 → 뒤 카메라 그림에서 그 방향을 읽음 (먼 것은 시차가 거의 없음)
  vec3 Vd = normalize(vMirWP - cameraPosition);
  vec3 Nm = normalize(vMirN);
  if (dot(Nm, Vd) > 0.0) Nm = -Nm;
  vec3 R = reflect(Vd, Nm);
  vec3 rc = mat3(uRearView) * R;
  vec2 p = rc.xy / max(-rc.z, 0.02);
  vec2 uv = vec2(p.x / uTan.x, p.y / uTan.y) * 0.5 + 0.5;
  float edge = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0;
  float inside = step(0.0, -rc.z) * (1.0 - smoothstep(0.97, 1.03, edge));
  vec3 c = texture2D(tRear, clamp(uv, 0.003, 0.997)).rgb;
  diffuseColor.rgb = mix(vec3(0.012), c * 0.82, inside); // 거울 반사율 약 82%
}`);
    };
    mm.customProgramCacheKey = () => 'fp-mirror';
    this.mirrorMat = mm;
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
    const Y = this._Y || (this._Y = new THREE.Vector3(0, 1, 0)), dir = this._dir || (this._dir = new THREE.Vector3());
    for (const a of this.arms) {
      const wr = (a._w || (a._w = new THREE.Vector3())).copy(a.wr).sub(this.pivot).applyQuaternion(q).add(this.pivot);
      // 팔꿈치 방향: 손이 위로 가면(핸들을 크게 돌림) 팔꿈치도 바깥으로 들림
      const lift = Math.max(0, wr.y - a.wr.y) * 4;
      const el = new THREE.Vector3(...ik(a.sh.toArray(), wr.toArray(), this.rig.L1, this.rig.L2, [a.s * (0.2 + lift), -0.95 + lift * 0.6, 0.2]));
      a.up.position.copy(a.sh);
      a.up.quaternion.setFromUnitVectors(Y, dir.copy(el).sub(a.sh).normalize());
      a.fo.position.copy(el);
      a.fo.quaternion.setFromUnitVectors(Y, dir.copy(wr).sub(el).normalize());
    }
    // 화면은 초당 약 20번 다시 그림
    this._drawT += dt;
    if (this._drawT >= 0.05) { this._drawT = 0; this.draw(); }
  }

  // 핸들 화면 그리기
  draw() {
    const g = this.ctx, d = this.data, W = 512;
    const shift = CAR.shiftUpRpm, red = CAR.redline;
    const flash = d.rpm >= shift - 50 && Math.floor(performance.now() / 90) % 2 === 0;
    // 변속 불빛 15개: 초록 5 · 빨강 5 · 파랑 5, 변속할 때가 되면 전부 파랗게 깜빡
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, 48);
    const lit = Math.max(0, Math.min(15, Math.round(((d.rpm - 4600) / (shift - 4600)) * 15)));
    for (let k = 0; k < 15; k++) {
      const on = d.rpm >= shift - 50 ? flash : k < lit;
      const col = d.rpm >= shift - 50 ? '#3a78ff' : k < 5 ? '#22ff4c' : k < 10 ? '#ff2a2a' : '#3a78ff';
      g.fillStyle = on ? col : k < 5 ? '#08200d' : k < 10 ? '#260909' : '#0a1330';
      g.beginPath(); g.arc(W / 2 + (k - 7) * 31.5, 24, 11, 0, Math.PI * 2); g.fill();
    }
    // 화면 (y 48~288)
    const y0 = 48;
    g.fillStyle = '#05070a';
    g.fillRect(0, y0, W, 240);
    // 회전수 막대
    const segs = 46, x0 = 18, bw = (W - 2 * x0) / segs;
    const f = Math.max(0, Math.min(1, d.rpm / red));
    for (let k = 0; k < segs; k++) {
      const t = (k + 0.5) / segs, on = t <= f;
      g.fillStyle = on ? (t < 0.7 ? '#2bd94a' : t < 0.87 ? '#ffc61a' : '#ff3030') : '#131820';
      g.fillRect(x0 + k * bw + 1, y0 + 10, bw - 2, 26);
    }
    g.fillStyle = '#8fa0b2';
    g.font = '600 18px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillText(`${Math.round(d.rpm / 10) * 10} rpm`, x0, y0 + 60);
    // 단 (가운데 크게, 변속할 때 파란 바탕)
    if (d.rpm >= shift - 50 && flash) { g.fillStyle = '#1d4fd8'; g.fillRect(196, y0 + 74, 120, 154); }
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = '900 148px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    g.fillText(String(d.gear), W / 2, y0 + 212);
    // 속도 (왼쪽)
    g.textAlign = 'right';
    g.font = '800 78px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    g.fillText(String(Math.round(d.kmh)), 178, y0 + 172);
    g.fillStyle = '#8fa0b2';
    g.font = '600 24px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    g.fillText('km/h', 178, y0 + 204);
    // 랩 시간 (오른쪽): 지금 바퀴 + 가장 빠른 바퀴
    const fmt = (ms) => { const s = ms / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; };
    g.textAlign = 'left';
    g.fillText('LAP', 334, y0 + 104);
    g.fillStyle = '#ffffff';
    g.font = '700 50px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    g.fillText(fmt(d.lapMs), 332, y0 + 160);
    if (d.bestMs > 0) {
      g.fillStyle = '#b48cff';
      g.font = '600 22px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      g.fillText(`BEST ${fmt(d.bestMs)}`, 334, y0 + 196);
    }
    this.tex.needsUpdate = true;
  }

  // 거울 그림: 바깥 장면(내 차는 운전석 장면에 따로 있어 안 보임)을 뒤로 그림. 폰은 몇 프레임에 한 번
  renderMirror(renderer, scene) {
    if (!this.enabled) return;
    this.frame++;
    if (this.frame % this.every !== 0) return;
    this.car.updateMatrixWorld(true);
    this.mirrorU.uRearView.value.copy(this.rearCam.matrixWorldInverse.copy(this.rearCam.matrixWorld).invert());
    const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // 그림자 지도는 이미 이번 프레임 것
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, this.rearCam);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = auto;
  }
}
