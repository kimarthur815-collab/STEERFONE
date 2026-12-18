// 루돌프 썰매 (v0.142): 사용자가 트리포로 만든 모델 (tools/sled/sled.py로 다듬고 뼈를 심음) — 루돌프부터 썰매 끝까지 6m, 레이서가 썰매에 앉아 고삐를 쥠
//   클래식·말과 같은 자리: scene.js가 자리·방향·색을 넣고 drive()를 부름. 달리기 동작은 셈으로 만듦 (네 다리 질주 + 발이 땅에 닿게 몸 높이를 맞춤)
//   능력 '하늘 날기': 물리(js/car.js)가 높이를 올리고, 여기선 몸 기울기·코 불빛만
import * as THREE from 'three';
import { DriftPose } from '../driftpose.js';
import { loadGLB } from '../classic/tripo.js';
import { PARTS } from '../carmodel/partlist.js';
import { Rider } from '../horse/rider.js';
import { VERSION } from '../version.js';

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
export const SLED_LOOK = { url: 'assets/sled/sled.glb', farPx: 70, nose: [-0.245, 1.43, -2.95], hip: [0, 1.0, 1.93], foot: [0.17, 0.98, 1.16], hand: [0.11, 1.2, 1.43], rider: 0.93 };
// 줄 (모델의 뭉개진 줄을 떼고 새로): [시작 뼈, 자리, 끝 뼈, 자리, 굵기(반지름 m), 처짐] — 끄는 줄 둘(고리 → 썰매 앞 고리) · 고삐 둘(고리 → 레이서 손)
const ROPES = [
  ['hips', [-0.305, 0.935, -0.8], 'sled', [-0.39, 0.685, 0.2], 0.021, 0.035], ['hips', [0.445, 0.89, -0.8], 'sled', [0.375, 0.675, 0.2], 0.021, 0.035],
  ['hips', [-0.25, 1.045, -0.86], 'handl', [0, -0.02, -0.03], 0.0105, 0.1], ['hips', [0.45, 1.02, -0.86], 'handr', [0, -0.02, -0.03], 0.0105, 0.1],
];
const RN = 12, RS = 6; // 줄 하나의 마디·둘레 칸
const SPHERE = new THREE.Sphere(new V(0, 1, 0), 3.6), AX = new V(1, 0, 0), AY = new V(0, 1, 0), AZ = new V(0, 0, 1), _q = new Q(), _v = new V(), _a = new V(), _b = new V();
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

let kitP = null;
export function loadSledKit() { return kitP || (kitP = loadGLB(`${SLED_LOOK.url}?v=${VERSION}`).then((g) => {
  const m = {}; let map = null; g.scene.traverse((o) => { if (o.isMesh) { m[o.name] = o.geometry; map = o.material.map; } });
  map.anisotropy = 8; for (const k of ['hi', 'lo']) m[k].boundingSphere = SPHERE.clone();
  return { geo: [m.hi, m.lo], map };
})); }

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
    this._yaw += (clamp(steer * 0.55, -0.3, 0.3) - this._yaw) * K(6); this._roll += (-ac * 0.006 - this._roll) * K(5); this._pit += (al * 0.004 + clamp(this._vz * 0.05, -0.2, 0.25) * Math.min(1, sky * 3) - this._pit) * K(5);
    const p = this.ph * 2 * Math.PI, breathe = Math.sin(this._t * 1.7) * (1 - go);
    const rot = (n, x, y = 0, zz = 0) => { const q = B[n].quaternion.setFromAxisAngle(AX, x); if (y) q.premultiply(_q.setFromAxisAngle(AY, y)); if (zz) q.premultiply(_q.setFromAxisAngle(AZ, zz)); };
    // 다리: 앞으로 뻗음(1) ↔ 뒤로 밂(0), 되돌아올 땐 접음
    for (const L of ['a', 'b', 'r', 'l']) {
      const t = ((this.ph - PHASE[L]) % 1 + 1) % 1, st = t < DUTY, k = st ? 1 - t / DUTY : ease(0, 1, (t - DUTY) / (1 - DUTY)), up = st ? 0 : Math.sin(Math.PI * Math.min(1, ((t - DUTY) / (1 - DUTY)) * 1.08)), hind = L < 'c';
      if (hind) { const s = L === 'b' ? 0.1 : 0; rot(L + 0, mix(STAND[L], mix(0.02, 1.2 + s, k), go)); rot(L + 1, mix(0, 0.15 * k - 0.95 * up, go)); rot(L + 2, mix(0, 0.1 - 0.5 * up, go)); }
      else { const s = L === 'l' ? -0.08 : 0; rot(L + 0, mix(STAND[L], mix(-1.35 + s, 0.12, k), go)); rot(L + 1, mix(0, 0.1 - 1.25 * up, go)); rot(L + 2, mix(0, -0.15 - 0.6 * up, go)); }
      if (go > 0.2 && sky < 0.05 && !dead && dt > 0 && hz && Math.floor(this.ph - PHASE[L]) !== Math.floor(was - PHASE[L])) (this._st || (this._st = [])).push(L);
    }
    const D = this._dead, wave = Math.sin(p) * go;
    rot('hips', -0.05 * wave * (1 - D) + 0.02 * breathe - 0.05 * go, 0); rot('chest', 0.09 * wave); rot('neck', -0.1 * wave + 0.1 * go + 0.02 * breathe + 0.55 * D, 0.09 + this._yaw * 0.35); rot('head', -0.03 * wave - 0.06 * go + 0.35 * D, 0.12 + this._yaw * 0.6 + 0.1 * Math.sin(this._t * 0.6) * (1 - go));
    rot('tail', 0.3 * go + 0.12 * Math.sin(p * 2) * go, 0.5 * Math.sin(this._t * 7) * (1 - go) * ease(0.6, 1, Math.sin(this._t * 0.9)));
    B.deer.rotation.set(0, this._yaw - dr * 0.3, dr * 0.24); // (드리프트: 루돌프는 미끄러지는 쪽으로 머리를 틀고 안쪽으로 기욺)
    // 몸 높이: 가장 낮은 발이 땅에 (하늘에선 가운데)
    B.hips.position.copy(this.off.hips); this.updateMatrixWorld(true);
    let lo = 9; for (const k in TOE) { _v.copy(this.toe[k]).applyMatrix4(B[k + 2].matrixWorld); this.worldToLocal(_v); lo = Math.min(lo, _v.y); }
    const want = mix(clamp(-lo, -0.3, 0.35) + 0.05 * go * Math.max(0, Math.sin(p + 2.2)), 0.12, Math.min(1, sky * 1.4)); this.h = dt > 0 ? this.h + (want - this.h) * K(go > 0.3 ? 9 : 14) : want;
    B.hips.position.y += this.h;
    // 썰매: 날(바닥 8cm 위)을 땅에, 덜컹임·기욺
    const rough = go * (0.004 * Math.sin(this._t * 41) + 0.003 * Math.sin(this._t * 27.3)) * (1 - Math.min(1, sky * 2));
    B.sled.position.set(0, -0.08 + rough * 2 + 0.05 * Math.sin(this._t * 2.1) * Math.min(1, sky), RIG.sled[2]); rot('sled', rough + 0.1 * this._hit * Math.sin(this._t * 22) + al * 0.0015 + 0.012 * dk * Math.sin(this._t * 37), dr * 0.2, dr * 0.12 - this._roll * 1.2 + 0.03 * Math.sin(this._t * 1.6) * sky + 0.32 * D);
    this.root.rotation.set(this._pit, 0, this._roll * Math.min(1, sky * 3) * 3);
    if (this._st && this._st.length) { const L = this.userData.look; for (const k of this._st) if (L.steps.length < 4) L.steps.push(new V().setFromMatrixPosition(B[k + 2].matrixWorld).setY(this.position.y)); this._st.length = 0; }
    const g = 0.16 + 0.04 * Math.sin(this._t * 5) + 0.5 * Math.min(1, sky * 1.5) + 0.25 * (o && o.shine || 0); this.nose.scale.setScalar(g * (1 - 0.9 * D)); this.nose.material.opacity = 0.55 + 0.45 * Math.min(1, sky);
    if (this.rider) this._sit(steer, al, (o && o.cheer) || 0);
    this._rope(go);
    if (this.dp.puff(dt)) { const L = this.userData.look, sd = dr > 0 ? 0.42 : -0.42; (L.slide || (L.slide = [])).push(new V(sd - RIG.sled[0], 0.1, (Math.random() - 0.5) * 1.6).applyMatrix4(B.sled.matrixWorld)); }
  }
  _ropes() {
    const g = new THREE.BufferGeometry(), n = ROPES.length * (RN + 1) * RS, idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    ROPES.forEach((_, r) => { for (let i = 0; i < RN; i++) for (let k = 0; k < RS; k++) { const a = (r * (RN + 1) + i) * RS, b = a + RS, q = (k + 1) % RS; idx.push(a + k, b + k, a + q, a + q, b + k, b + q); } });
    g.setIndex(idx); g.boundingSphere = SPHERE.clone();
    this.rope = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5a0d10, roughness: 0.55, side: THREE.DoubleSide })); this.rope.castShadow = true; this.add(this.rope);
  }
  // 줄을 지금 뼈·손 자리에 맞춰 다시 그림 (가운데가 살짝 처지고 달릴 땐 잔떨림)
  _rope(go) {
    this.updateMatrixWorld(true);
    const P = this.rope.geometry.attributes.position, N = this.rope.geometry.attributes.normal, a = _a, b = _b;
    const at = (n, o, out) => { if (RIG[n]) { out.set(o[0] - RIG[n][0], o[1] - RIG[n][1], o[2] - RIG[n][2]).applyMatrix4(this.b[n].matrixWorld); } else if (this.rider) out.set(...o).applyMatrix4(this.rider.b[n].matrixWorld); else out.set((n === 'handl' ? -1 : 1) * 0.12 - RIG.sled[0], 1.2, 1.43 - RIG.sled[2]).applyMatrix4(this.b.sled.matrixWorld); return this.worldToLocal(out); };
    let v = 0;
    ROPES.forEach(([n0, o0, n1, o1, r, sag], j) => {
      at(n0, o0, a); at(n1, o1, b); const s = sag * (1 - 0.45 * go) + 0.012 * go * Math.sin(this._t * 23 + j * 1.7);
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, sx = dz / L, sz = -dx / L; // 옆 방향
      for (let i = 0; i <= RN; i++) {
        const t = i / RN, x = a.x + dx * t, y = a.y + (b.y - a.y) * t - s * 4 * t * (1 - t), z = a.z + dz * t;
        for (let k = 0; k < RS; k++, v++) { const q = (k / RS) * 2 * Math.PI, c = Math.cos(q), e = Math.sin(q); P.setXYZ(v, x + sx * c * r, y + e * r * 0.75, z + sz * c * r); N.setXYZ(v, sx * c, e, sz * c); }
      }
    });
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
