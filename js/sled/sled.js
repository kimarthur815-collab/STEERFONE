// 루돌프 썰매 (v0.142): 사용자가 트리포로 만든 모델 (tools/sled/sled.py로 다듬고 뼈를 심음) — 루돌프부터 썰매 끝까지 6m, 레이서가 썰매에 앉아 고삐를 쥠
//   클래식·말과 같은 자리: scene.js가 자리·방향·색을 넣고 drive()를 부름. 달리기 동작은 셈으로 만듦 (네 다리 질주 + 발이 땅에 닿게 몸 높이를 맞춤)
//   능력 '하늘 날기': 물리(js/car.js)가 높이를 올리고, 여기선 몸 기울기·코 불빛만
//   (v0.149) 차 가운데 = 루돌프 몸 가운데 (DEER_Z만큼 모델을 뒤로 옮김). 썰매 뼈(+레이서)는 물리(js/sled/tow.js)가 준 자리로 따로 옮기고,
//   줄 넷(끄는 줄 둘·고삐 둘)은 마디마다 무게·관성이 있는 줄로 셈 (verlet: 양 끝을 고리에 묶고, 마디 사이 길이를 지키며 중력으로 처지고 흔들림)
import * as THREE from 'three';
import { DriftPose } from '../driftpose.js';
import { loadGLB } from '../classic/tripo.js';
import { once } from '../assets.js';
import { PARTS } from '../carmodel/partlist.js';
import { Rider } from '../horse/rider.js';
import { VERSION } from '../version.js';
import { TOW } from './tow.js';
import { STAMP } from '../ult/sled.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
// 뼈 [x 오른쪽, y 위, z 뒤] m, 부모 — tools/sled/sled.py RIG와 같음 (차례도)
const RIG = {
  sled: [0, 0, 1.4, 'root'], hips: [0.12, 1.0, -1.2, 'deer'], chest: [0.1, 1.05, -1.75, 'hips'], neck: [0.05, 1.2, -2.12, 'chest'], head: [0, 1.52, -2.45, 'neck'], tail: [0.2, 1.1, -1.0, 'hips'],
  a0: [0.12, 0.98, -1.12, 'hips'], a1: [0.12, 0.72, -0.62, 'a0'], a2: [0.12, 0.40, -0.36, 'a1'], b0: [0.28, 0.86, -1.28, 'hips'], b1: [0.28, 0.50, -0.97, 'b0'], b2: [0.28, 0.17, -0.67, 'b1'],
  r0: [0.12, 0.88, -2.1, 'chest'], r1: [0.13, 0.60, -2.62, 'r0'], r2: [0.1, 0.31, -2.78, 'r1'], l0: [-0.16, 0.82, -2.1, 'chest'], l1: [-0.2, 0.47, -2.5, 'l0'], l2: [-0.22, 0.19, -2.75, 'l1'],
};
const HITCH = [0, 0.7, 0.3]; // 루돌프가 썰매에 걸린 자리 (여기를 축으로 조금 꺾임)
const TOE = { a: [0.12, 0.25, -0.22], b: [0.28, 0.03, -0.53], r: [0.1, 0.2, -2.84], l: [-0.22, 0.07, -2.9] };
const PHASE = { a: 0, b: 0.13, r: 0.46, l: 0.6 }, DUTY = 0.34; // 질주: 뒷발 둘 → 앞발 둘
const STAND = { a: 0.7, b: 0.31, r: -0.83, l: -0.35 }; // 서 있을 때 다리 각 (네 발이 다 땅에 닿게)
export const SLED_LOOK = { url: 'assets/sled/sled.glb', free: 0.23 /* 썰매만의 점은 z 0.23m 뒤부터 */, farPx: 70, nose: [-0.245, 1.43, -2.95], hip: [0, 1.0, 1.93], foot: [0.17, 0.98, 1.16], hand: [0.11, 1.2, 1.43], rider: 0.93 };
// 줄 (모델의 뭉개진 줄을 떼고 새로): [시작 뼈, 자리, 끝 뼈, 자리, 굵기(반지름 m), 처짐] — 끄는 줄 둘(고리 → 썰매 앞 고리) · 고삐 둘(고리 → 레이서 손)
const ROPES = [
  ['hips', [-0.305, 0.935, -0.8], 'sled', [-0.39, 0.685, 0.2], 0.021, 0.035], ['hips', [0.445, 0.89, -0.8], 'sled', [0.375, 0.675, 0.2], 0.021, 0.035],
  ['hips', [-0.25, 1.045, -0.86], 'handl', [0, -0.02, -0.03], 0.0105, 0.1], ['hips', [0.45, 1.02, -0.86], 'handr', [0, -0.02, -0.03], 0.0105, 0.1],
];
const BONE = Object.fromEntries(Object.keys(RIG).map((n, i) => [n, i])); // 뼈 이름 → 그림의 뼈 번호 (RIG 차례)
const RN = 16, RS = 6; // 줄 하나의 마디·둘레 칸
const ROPE = { reins: 0.25, trace: 0.7 /* 그림의 늘어짐: 고삐는 손까지 거리 + reins, 끄는 줄은 + trace까지만 (물리 줄은 1.6m 늘어지지만 그대로 그리면 땅에 끌림) */, sub: 1 / 90, iter: 12, damp: 0.97, g: 9.81 }; // (v0.149) 고삐는 끄는 줄보다 이만큼 더 김 · 셈 한 번의 최대 초 · 길이 맞추기 횟수 · 흔들림이 남는 몫 · 중력
const HAND = (n) => [(n === 'handl' ? -1 : 1) * 0.12, 1.2, 1.43]; // 손 자리 (레이서가 없을 때·줄 길이)
const TURN = { steer: 1.5, lat: 0.03, max: 0.6, rate: 7, body: 0.8, lean: 0.42 }; // (v0.161) 꺾을 때: 핸들 각(rad)마다 · 옆힘(m/s²)마다 트는 각 · 가장 많이(rad) · 빠르기 · 몸통 몫 · 안쪽으로 기우는 몫
const DEER_Z = 1.9; // (v0.149) 모델에서 루돌프 몸 가운데 (뒤로 −1.9m) → 차 가운데로
const SPHERE = new THREE.Sphere(new V(0, 1, 2.4), 7.5), AX = new V(1, 0, 0), AY = new V(0, 1, 0), AZ = new V(0, 0, 1), _q = new Q(), _v = new V(), _a = new V(), _b = new V();
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const loadSledKit = once(() => loadGLB(`${SLED_LOOK.url}?v=${VERSION}`).then((g) => {
  const m = {}; let map = null; g.scene.traverse((o) => { if (o.isMesh) { m[o.name] = o.geometry; map = o.material.map; } });
  map.anisotropy = 8; for (const k of ['hi', 'lo']) m[k].boundingSphere = SPHERE.clone();
  for (const k of ['hi', 'lo']) pinHarness(m[k]);
  return { geo: [m.hi, m.lo], map };
}));

// (v0.151) 루돌프 엉덩이 뒤 마구(엉덩이 + 썰매 반반에 묶인 점)는 루돌프에게만 — 썰매가 줄 끝에서 따로 움직이면서 엉덩이·뒷다리 쪽이 늘어나 뒤틀려 보였음 (사용자 "루돌프 뒷다리도 이상하게 뒤틀려있음")
export function pinHarness(g) {
  const P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight; for (let i = 0; i < P.count; i++) { if (P.getZ(i) > SLED_LOOK.free) continue; let ws = 0; for (let c = 0; c < 4; c++) if (I.getComponent(i, c) === BONE.sled) ws += W.getComponent(i, c); if (ws <= 0) continue; for (let c = 0; c < 4; c++) { if (I.getComponent(i, c) === BONE.sled) W.setComponent(i, c, 0); } let h = -1; for (let c = 0; c < 4; c++) if (I.getComponent(i, c) === BONE.hips) h = c; if (h < 0) { h = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) < W.getComponent(i, h)) h = c; I.setComponent(i, h, BONE.hips); W.setComponent(i, h, 0); } W.setComponent(i, h, W.getComponent(i, h) + ws); } I.needsUpdate = W.needsUpdate = true;
}

// 썰매의 빨간 칠(그림의 알파) → 자리 색 + 반들반들, 루돌프 털은 무광
function sledMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  m.userData.tint = { value: new THREE.Color(0.6, 0.02, 0.03) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = m.userData.tint;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSled;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSled = skinIndex.x < 0.5 ? skinWeight.x : 0.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSled; uniform vec3 uTint; float slK;')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 rt = texture2D( map, vMapUv ); slK = clamp( ( rt.a - 0.19 ) / 0.78, 0.0, 1.0 );\n diffuseColor.rgb *= mix( rt.rgb, uTint * ( 0.12 + 1.75 * rt.r ), slK );\n#endif')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( 0.85, 0.42, vSled ), 0.24, slK );');
  };
  m.customProgramCacheKey = () => 'sled1';
  return m;
}
let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.16, 'rgba(255,255,255,.55)'); q.addColorStop(0.45, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}

// 손상 모습 자리 (말처럼: 떨어질 부품·배기·바퀴 자국이 없음)
class SledLook {
  constructor(car) { this.car = car; this.horse = true; this.sled = true; this.state = new Uint8Array(PARTS.length); this.color = [0.5, 0.03, 0.04]; this.steps = []; this.reset(); }
  get noFx() { return true; }
  reset() { this.ver = -1; this.fire = 0; this.boomT = -1e9; this.flatT = 0; }
  sync(d) { this.ver = d.ver; }
  animate() {}
  detach() {}
  partAt() { return this.car.getWorldPosition(new V()); }
}

export class SledCar extends THREE.LOD {
  constructor(kit) {
    super();
    this.sled = true; this.kit = kit; this.rotation.order = 'YXZ';
    const names = Object.keys(RIG), B = (this.b = {}), root = (this.root = new THREE.Group()); this.add(root);
    const at = { root: [0, 0, 0], deer: HITCH, ...RIG };
    B.deer = new THREE.Group(); B.deer.position.set(...HITCH); root.add(B.deer);
    this.off = {};
    for (const n of names) { const b = (B[n] = new THREE.Bone()), p = RIG[n][3], q = at[p]; b.position.set(RIG[n][0] - q[0], RIG[n][1] - q[1], RIG[n][2] - q[2]); this.off[n] = b.position.clone(); (p === 'root' ? root : B[p]).add(b); }
    this.updateMatrixWorld(true);
    this.mat = sledMaterial(kit.map);
    const sk = new THREE.Skeleton(names.map((n) => B[n]));
    root.position.z = DEER_Z; this.updateMatrixWorld(true); // (v0.151) 뼈 기준(역행렬)을 잡은 뒤에 옮김 — 먼저 옮기면 몸 그림은 제자리에 남고 레이서·줄만 1.9m 뒤로 밀림 (사용자 "레이서도 썰매 밖에 나가져있고")
    this.mesh = kit.geo.map((g) => { const m = new THREE.SkinnedMesh(g, this.mat); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = SPHERE.clone(); return m; });
    this.addLevel(this.mesh[0], 0, 0.06); this.addLevel(this.mesh[1], 60, 0.06);
    // 루돌프 코 불빛
    this.nose = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: new THREE.Color(2.2, 0.16, 0.1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.nose.position.set(...SLED_LOOK.nose).sub(_v.set(...RIG.head.slice(0, 3))); B.head.add(this.nose);
    this._ropes();
    this.models = [this]; this.userData.look = new SledLook(this);
    this.ph = Math.random(); this.h = 0; this._sky = 0; this._yaw = 0; this._roll = 0; this._pit = 0; this._t = Math.random() * 9; this._hit = 0; this._dead = 0;
    this.toe = Object.fromEntries(Object.keys(TOE).map((k) => [k, new V(...TOE[k]).sub(new V(...RIG[k + 2].slice(0, 3)))]));
    this.rider = null;
    this.drive(null, 0);
  }
  setRider(kit, lv) { if (!this.rider) { const r = (this.rider = new Rider(kit)); r.scale.setScalar(SLED_LOOK.rider); r.position.set(0, 0, -RIG.sled[2]); this.b.sled.add(r); this._sit(0, 0, 0); } this.rider.setColor(lv || this.lv); }
  setLodK(k) { this.levels[1].distance = (k * 4) / SLED_LOOK.farPx; }
  setDistances() {}
  setLivery(lv) { this.lv = lv; this.mat.userData.tint.value.set(lv.base); if (this.rider) this.rider.setColor(lv); }
  setWheels(spin, steer = 0) { this._steer = steer; }
  setLamps() {}

  // o: 보이는 상태 { u, sky, accLat, accLong, dmg … }
  drive(o, dt, time = 0) {
    const B = this.b, u = Math.abs(o ? o.wu ?? o.u ?? 0 : 0), dead = !!(o && o.dmg && o.dmg.dead), sky = o ? +o.sky || 0 : 0, K = (r) => 1 - Math.exp(-dt * r);
    this._t += dt; this._sky = sky; this._dead += ((dead ? 1 : 0) - this._dead) * K(6);
    if (dt > 0 && o) { const j = Math.abs(u - (this._u ?? u)); if (j > 3 && j < 60) this._hit = Math.min(1, j / 10); this._u = u; } this._hit *= 1 - K(3);
    const z = this.position.y, vz = dt > 0 && this._z !== undefined && Math.abs(z - this._z) < 2 ? (z - this._z) / dt : 0; this._z = z; this._vz = (this._vz || 0) + (vz - (this._vz || 0)) * K(8);
    const dr = (this.dp || (this.dp = new DriftPose())).update(o, dt, dead || sky > 0.15 || !!(o && o.cheer)), dk = Math.abs(dr); this._dr = dr; // (v0.145 드리프트)
    const go = ease(0.4, 9, u) * (1 - 0.35 * dk), hz = u < 0.3 ? 0 : mix(1.0, 2.55, ease(1, 30, u)) * (1 - 0.3 * dk), was = this.ph; this.ph += hz * dt;
    const steer = this._steer || 0, ac = o ? clamp(o.accLat || 0, -14, 14) : 0, al = o ? clamp(o.accLong || 0, -14, 14) : 0;
    // (v0.161 사용자 "루돌프 방향전환할 때 좀 회전하게 너무 안회전해") 꺾는 쪽으로 몸을 틂: 느릴 땐 핸들 각, 빠를 땐 옆으로 쏠리는 힘만큼 (빠르면 핸들이 몇 도만 꺾여서 예전엔 거의 안 돌았음)
    this._yaw += (clamp(clamp(steer * TURN.steer, -0.4, 0.4) + clamp(ac * TURN.lat, -0.4, 0.4), -TURN.max, TURN.max) * (1 - 0.4 * dk) - this._yaw) * K(TURN.rate); this._roll += (-ac * 0.006 - this._roll) * K(5); this._pit += (al * 0.004 + clamp(this._vz * 0.05, -0.2, 0.25) * Math.min(1, sky * 3) - this._pit) * K(5);
    const p = this.ph * 2 * Math.PI, breathe = Math.sin(this._t * 1.7) * (1 - go);
    // (v0.248 필살기 '빙판') 켜는 순간: 앞발을 번쩍 들어 몸을 세웠다가 땅을 내리찍음 → 그 자리부터 얼음이 퍼짐 (js/ult/ice.js). R 든 정도 · H 찍은 뒤 눌린 정도
    const ut = o && o.ut > 0 && o.ut < 0.9 && !dead ? o.ut : 0, R = ut ? ease(0, 0.06, ut) * (1 - ease(STAMP - 0.04, STAMP, ut)) : 0, H = ut > STAMP - 0.01 ? Math.exp(-(ut - STAMP) * 8) * ease(STAMP - 0.01, STAMP + 0.02, ut) : 0;
    const rot = (n, x, y = 0, zz = 0) => { const q = B[n].quaternion.setFromAxisAngle(AX, x); if (y) q.premultiply(_q.setFromAxisAngle(AY, y)); if (zz) q.premultiply(_q.setFromAxisAngle(AZ, zz)); };
    // 다리: 앞으로 뻗음(1) ↔ 뒤로 밂(0), 되돌아올 땐 접음
    for (const L of ['a', 'b', 'r', 'l']) {
      const t = ((this.ph - PHASE[L]) % 1 + 1) % 1, st = t < DUTY, k = st ? 1 - t / DUTY : ease(0, 1, (t - DUTY) / (1 - DUTY)), up = st ? 0 : Math.sin(Math.PI * Math.min(1, ((t - DUTY) / (1 - DUTY)) * 1.08)), hind = L < 'c';
      if (hind) { const s = L === 'b' ? 0.1 : 0; rot(L + 0, mix(STAND[L], mix(0.02, 1.2 + s, k), go)); rot(L + 1, mix(0, 0.15 * k - 0.95 * up, go)); rot(L + 2, mix(0, 0.1 - 0.5 * up, go)); }
      else { const s = L === 'l' ? -0.08 : 0, q = Math.max(R, H), f = R > H ? 1 : 0, w = L === 'l' ? 0.16 : 0; rot(L + 0, mix(mix(STAND[L], mix(-1.35 + s, 0.12, k), go), f ? 0.30 - w : STAND[L] + 0.12 - w, q)); rot(L + 1, mix(mix(0, 0.1 - 1.25 * up, go), f ? -1.15 + w : 0, q)); rot(L + 2, mix(mix(0, -0.15 - 0.6 * up, go), f ? -0.7 : 0, q)); }
      if (go > 0.2 && sky < 0.05 && !dead && dt > 0 && hz && Math.floor(this.ph - PHASE[L]) !== Math.floor(was - PHASE[L])) (this._st || (this._st = [])).push(L);
    }
    const D = this._dead, wave = Math.sin(p) * go;
    rot('hips', (-0.05 * wave * (1 - D) + 0.02 * breathe - 0.05 * go) * (1 - R) + 0.62 * R - 0.10 * H, -this._yaw * 0.12); rot('chest', 0.09 * wave * (1 - R) + 0.12 * R - 0.08 * H, this._yaw * 0.3); rot('neck', (-0.1 * wave + 0.1 * go) * (1 - R) + 0.02 * breathe + 0.55 * D + 0.10 * R - 0.34 * H, 0.09 + this._yaw * 0.28); rot('head', -0.03 * wave - 0.06 * go + 0.35 * D - 0.42 * R + 0.10 * H, 0.12 + this._yaw * 0.4 + 0.1 * Math.sin(this._t * 0.6) * (1 - go));
    rot('tail', 0.3 * go + 0.12 * Math.sin(p * 2) * go, 0.5 * Math.sin(this._t * 7) * (1 - go) * ease(0.6, 1, Math.sin(this._t * 0.9)));
    { const y = this._yaw * TURN.body - dr * 0.3, c = DEER_Z + HITCH[2]; B.deer.rotation.set(0, y, dr * 0.24 + this._yaw * TURN.lean); // (드리프트: 루돌프는 미끄러지는 쪽으로 머리를 틀고 안쪽으로 기욺)
      B.deer.position.set(HITCH[0] + Math.sin(y) * c * 0.8, HITCH[1], HITCH[2] - (1 - Math.cos(y)) * c * 0.8); } // (줄 고리가 아니라 제 몸 가운데쯤을 축으로 돎 — 몸이 옆으로 밀려나지 않게)
    // 몸 높이: 가장 낮은 발이 땅에 (하늘에선 가운데)
    B.hips.position.copy(this.off.hips); this.updateMatrixWorld(true);
    let lo = 9; for (const k in TOE) { _v.copy(this.toe[k]).applyMatrix4(B[k + 2].matrixWorld); this.worldToLocal(_v); lo = Math.min(lo, _v.y); }
    const want = mix(clamp(-lo, -0.3, 0.35) + 0.05 * go * Math.max(0, Math.sin(p + 2.2)), 0.12, Math.min(1, sky * 1.4)); this.h = dt > 0 && !(R + H > 0.02) ? this.h + (want - this.h) * K(go > 0.3 ? 9 : 14) : mix(this.h, want, clamp(R + H, 0, 1) * (dt > 0 ? 1 : 0) + (dt > 0 ? 0 : 1));
    B.hips.position.y += this.h;
    // 썰매: 날(바닥 8cm 위)을 땅에, 덜컹임·기욺
    const rough = go * (0.004 * Math.sin(this._t * 41) + 0.003 * Math.sin(this._t * 27.3)) * (1 - Math.min(1, sky * 2));
    // (v0.149) 썰매: 줄 끝의 따로 움직이는 자리 (o.tdx 앞·tdy 왼쪽·tdz 위·tdh 방향, 루돌프 기준). 없으면(고르기·시상대) 모델 그대로
    const tx = o && o.tdx !== undefined ? o.tdx : -(TOW.deer + TOW.rest + TOW.hook), ty = (o && o.tdy) || 0, th = (o && o.tdh) || 0, tz = (o && o.tdz) || 0, back = Math.max(0, -tx);
    const slw = clamp((th - (this._th ?? th)) / Math.max(dt, 1e-3), -3, 3); this._th = th; this._slw = dt > 0 ? (this._slw || 0) + (slw - (this._slw || 0)) * K(6) : this._slw || 0;
    this.root.position.z = o && o.tdx !== undefined ? DEER_Z : 0; // (v0.151) 게임: 루돌프가 차 가운데 · 고르기·시상대처럼 줄 자리가 없으면 예전처럼 모델 가운데
    B.sled.position.set(-ty, tz + back * Math.tan(clamp((o && o.pitch) || 0, -0.5, 0.5)) - 0.08 + rough * 2 + 0.05 * Math.sin(this._t * 2.1) * Math.min(1, sky), -tx - DEER_Z);
    rot('sled', rough + 0.1 * this._hit * Math.sin(this._t * 22) + al * 0.0015, th, clamp(-this._slw * 0.06, -0.15, 0.15) - this._roll * 0.6 + 0.03 * Math.sin(this._t * 1.6) * sky + 0.32 * D); // (옆으로 쓸릴 땐 바깥으로 기욺)
    this.root.rotation.set(this._pit, 0, this._roll * Math.min(1, sky * 3) * 3);
    if (this._st && this._st.length) { const L = this.userData.look; for (const k of this._st) if (L.steps.length < 4) L.steps.push(new V().setFromMatrixPosition(B[k + 2].matrixWorld).setY(this.position.y)); this._st.length = 0; }
    const g = 0.16 + 0.04 * Math.sin(this._t * 5) + 0.5 * Math.min(1, sky * 1.5) + 0.25 * (o && o.shine || 0); this.nose.scale.setScalar(g * (1 - 0.9 * D)); this.nose.material.opacity = 0.55 + 0.45 * Math.min(1, sky);
    if (this.rider) this._sit(steer, al, (o && o.cheer) || 0);
    this._rope(go, dt);
    if (this.dp.puff(dt)) { const L = this.userData.look, sd = dr > 0 ? 0.42 : -0.42; (L.slide || (L.slide = [])).push(new V(sd - RIG.sled[0], 0.1, (Math.random() - 0.5) * 1.6).applyMatrix4(B.sled.matrixWorld)); }
  }
  _ropes() {
    const g = new THREE.BufferGeometry(), n = ROPES.length * (RN + 1) * RS, idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    ROPES.forEach((_, r) => { for (let i = 0; i < RN; i++) for (let k = 0; k < RS; k++) { const a = (r * (RN + 1) + i) * RS, b = a + RS, q = (k + 1) % RS; idx.push(a + k, b + k, a + q, a + q, b + k, b + q); } });
    g.setIndex(idx); g.boundingSphere = SPHERE.clone();
    this.rope = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5a0d10, roughness: 0.55, side: THREE.DoubleSide })); this.rope.castShadow = true; this.add(this.rope);
    // (v0.149) 줄마다 길이 = 모델의 두 고리 사이 + 늘어진 몫 (TOW.slack), 마디 자리(세상 좌표)·한 번 전 자리
    this.ropeL = ROPES.map(([, o0, n1, o1]) => { const e = RIG[n1] ? o1 : HAND(n1); return Math.hypot(e[0] - o0[0], e[1] - o0[1], e[2] - o0[2]) + TOW.slack + (RIG[n1] ? 0 : ROPE.reins); });
    this.ropeL0 = this.ropeL.slice(); this.ropeP = ROPES.map(() => new Float32Array((RN + 1) * 3)); this.ropeQ = ROPES.map(() => new Float32Array((RN + 1) * 3)); this.ropeOk = false;
  }
  // (v0.149) 줄 물리: 양 끝(고리·손)은 뼈를 따라가고, 사이 마디는 관성·중력으로 움직이다 마디 길이를 지키게 여러 번 맞춤 → 늘어지면 처지고, 루돌프가 꺾으면 출렁이고, 팽팽하면 곧게
  _rope(go, dt = 0) {
    this.updateMatrixWorld(true);
    const P = this.rope.geometry.attributes.position, N = this.rope.geometry.attributes.normal, a = _a, b = _b, inv = this._inv || (this._inv = new THREE.Matrix4());
    const at = (n, o, out) => { if (RIG[n]) out.set(o[0] - RIG[n][0], o[1] - RIG[n][1], o[2] - RIG[n][2]).applyMatrix4(this.b[n].matrixWorld); else if (this.rider) out.set(...o).applyMatrix4(this.rider.b[n].matrixWorld); else { const h = HAND(n); out.set(h[0] - RIG.sled[0], h[1] - RIG.sled[1], h[2] - RIG.sled[2]).applyMatrix4(this.b.sled.matrixWorld); } return out; };
    const sky = this._sky || 0, floor0 = sky > 0.05 ? -1e9 : this.getWorldPosition(_v).y + 0.04, floor1 = sky > 0.05 ? -1e9 : _v.setFromMatrixPosition(this.b.sled.matrixWorld).y + 0.12; // (썰매 뼈는 바닥보다 8cm 아래)
    const steps = dt > 0 ? Math.min(4, Math.ceil(dt / ROPE.sub)) : 0, h = steps ? dt / steps : 0, g = ROPE.g * h * h;
    inv.copy(this.matrixWorld).invert();
    // (v0.152) 탈것과 같이 달리는 속도는 그대로 두고, 그에 대한 흔들림만 줄임 (예전엔 달리는 속도까지 깎아 줄이 바람에 날리듯 뒤·옆으로 휘었음)
    const wp = _v.setFromMatrixPosition(this.matrixWorld), mv = this._mv || (this._mv = new V()), ok = this._mp && dt > 0 && this._mp.distanceTo(wp) < 6;
    if (ok) mv.subVectors(wp, this._mp).multiplyScalar(1 / steps); else mv.set(0, 0, 0); (this._mp || (this._mp = new V())).copy(wp);
    let v = 0;
    ROPES.forEach(([n0, o0, n1, o1, r], j) => {
      at(n0, o0, a); at(n1, o1, b);
      const X = this.ropeP[j], Y = this.ropeQ[j], d0 = a.distanceTo(b), rein = !RIG[n1];
      // (v0.152 사용자 "썰매 줄이 살짝 이상한 거 다듬어둬") 고삐: 레이서가 늘어진 만큼 당겨 쥠 (예전엔 끄는 줄만큼 길어 땅에 끌림) · 줄이 셈한 길이보다 더 벌어지면(팽팽할 때 늘어남) 그만큼 늘여서 마디가 지그재그로 꺾이지 않게
      { const w = Math.min(this.ropeL0[j], d0 + (rein ? ROPE.reins : Math.min(ROPE.trace, d0 * 0.5))); /* 끄는 줄: 가까울수록 덜 늘어뜨려 좁은 V로 접히지 않게 */ this.ropeL[j] = this.ropeOk && dt > 0 ? this.ropeL[j] + (w - this.ropeL[j]) * Math.min(1, dt * 4) : w; }
      const L = Math.max(this.ropeL[j], d0 * 1.002), seg = L / RN;
      if (!this.ropeOk || Math.hypot(X[0] - a.x, X[1] - a.y, X[2] - a.z) > 4 || Math.hypot(X[RN * 3] - b.x, X[RN * 3 + 1] - b.y, X[RN * 3 + 2] - b.z) > 4) { // 처음·순간 이동: 처진 줄로 놓음
        const d = a.distanceTo(b), sag = d < L ? Math.sqrt((3 * d * (L - d)) / 8) : 0;
        for (let i = 0; i <= RN; i++) { const t = i / RN, k = i * 3; X[k] = Y[k] = a.x + (b.x - a.x) * t; X[k + 1] = Y[k + 1] = a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t); X[k + 2] = Y[k + 2] = a.z + (b.z - a.z) * t; }
      }
      for (let st = 0; st < steps; st++) {
        const f = (st + 1) / steps; // 끝은 이번 프레임 동안 고르게 옮김
        for (let i = 1; i < RN; i++) { const k = i * 3; for (let c = 0; c < 3; c++) { const x = X[k + c], m = c === 0 ? mv.x : c === 1 ? mv.y : mv.z, vx = m + (x - Y[k + c] - m) * ROPE.damp; Y[k + c] = x; X[k + c] = x + vx; } X[k + 1] -= g; }
        const e0x = X[0] + (a.x - X[0]) * f, e0y = X[1] + (a.y - X[1]) * f, e0z = X[2] + (a.z - X[2]) * f, e1x = X[RN * 3] + (b.x - X[RN * 3]) * f, e1y = X[RN * 3 + 1] + (b.y - X[RN * 3 + 1]) * f, e1z = X[RN * 3 + 2] + (b.z - X[RN * 3 + 2]) * f;
        for (let it = 0; it < ROPE.iter; it++) {
          X[0] = e0x; X[1] = e0y; X[2] = e0z; X[RN * 3] = e1x; X[RN * 3 + 1] = e1y; X[RN * 3 + 2] = e1z;
          for (let i = 0; i < RN; i++) {
            const p = i * 3, q = p + 3, dx = X[q] - X[p], dy = X[q + 1] - X[p + 1], dz = X[q + 2] - X[p + 2], d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - seg) / d;
            const wa = i === 0 ? 0 : i === RN - 1 ? 1 : 0.5, wb = i === RN - 1 ? 0 : i === 0 ? 1 : 0.5;
            X[p] += dx * k * wa; X[p + 1] += dy * k * wa; X[p + 2] += dz * k * wa; X[q] -= dx * k * wb; X[q + 1] -= dy * k * wb; X[q + 2] -= dz * k * wb;
          }
          for (let i = 1; i < RN; i++) { const fl = floor0 + (floor1 - floor0) * (i / RN), k = i * 3 + 1; if (X[k] < fl) { X[k] = fl; Y[k] = fl; } } // 땅을 뚫지 않음 (끌림)
        }
      }
      X[0] = a.x; X[1] = a.y; X[2] = a.z; X[RN * 3] = b.x; X[RN * 3 + 1] = b.y; X[RN * 3 + 2] = b.z;
      // 관 모양으로 (모델 좌표로 바꿔서)
      for (let i = 0; i <= RN; i++) {
        const p = Math.max(0, i - 1) * 3, q = Math.min(RN, i + 1) * 3; _q.set(0, 0, 0, 1);
        const tx = X[q] - X[p], ty = X[q + 1] - X[p + 1], tz = X[q + 2] - X[p + 2], tl = Math.hypot(tx, ty, tz) || 1;
        let sx = tz, sz = -tx; const sl = Math.hypot(sx, sz); if (sl < 1e-4) { sx = 1; sz = 0; } else { sx /= sl; sz /= sl; } // 옆 = 접선 × 위
        const ux = (ty * sz) / tl, uy = (tz * sx - tx * sz) / tl, uz = (-ty * sx) / tl; // 위쪽 = 옆 × 접선
        for (let k = 0; k < RS; k++, v++) {
          const ang = (k / RS) * 2 * Math.PI, c = Math.cos(ang), e = Math.sin(ang), nx = sx * c + ux * e, ny = uy * e, nz = sz * c + uz * e;
          _v.set(X[i * 3] + nx * r, X[i * 3 + 1] + ny * r, X[i * 3 + 2] + nz * r).applyMatrix4(inv); P.setXYZ(v, _v.x, _v.y, _v.z);
          _v.set(nx, ny, nz).transformDirection(inv); N.setXYZ(v, _v.x, _v.y, _v.z);
        }
      }
    });
    this.ropeOk = true;
    P.needsUpdate = N.needsUpdate = true;
  }
  // 레이서: 썰매 바닥에 앉아 발을 앞으로, 두 손으로 고삐 손잡이
  _sit(steer, al, cheer) {
    const r = this.rider, S = SLED_LOOK, k = S.rider, P = (x, y, z) => new V(x, y, z).divideScalar(k), I = new Q();
    const lean = 0.2 - 0.14 * ease(6, 30, Math.abs(this._u || 0)) + al * 0.006, sway = clamp(-(this._roll || 0) * 2.2, -0.25, 0.25) + 0.34 * (this._dr || 0), w = 0.012 * Math.sin(this.ph * 4 * Math.PI) * ease(1, 12, Math.abs(this._u || 0));
    I.setFromAxisAngle(AZ, sway);
    r.torso(P(S.hip[0], S.hip[1] + w, S.hip[2]), I, lean, lean * 0.6, lean * 0.1 - 0.05, -0.06, -0.05, clamp(steer * 0.8, -0.4, 0.4));
    for (const sd of [-1, 1]) {
      const q = sd < 0 ? 'l' : 'r', T = P(0.1 + sd * S.hand[0], S.hand[1], S.hand[2] + sd * steer * 0.12);
      if (cheer && sd > 0) { const C = r.b.chest.position; T.lerp(new V(C.x + 0.34 + 0.1 * Math.sin(this._t * 8), C.y + 0.78, C.z - 0.1), cheer); }
      r.limb('arm' + q, 'fore' + q, 'hand' + q, T, new V(sd * 0.8, -0.8, 0.2), r.L.arm, r.L.fore); r.b['hand' + q].quaternion.copy(r.b['fore' + q].quaternion);
      r.limb('leg' + q, 'shin' + q, 'foot' + q, P(sd * S.foot[0], S.foot[1], S.foot[2]), new V(sd * 0.3, 1, -0.2), r.L.leg, r.L.shin); r.b['foot' + q].quaternion.setFromAxisAngle(AX, 0.5);
    }
  }
}
