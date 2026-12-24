// RC카 (v0.131): 사용자가 트리포로 만든 빨간 버기 (tools/tripo-rc.mjs로 다듬음) — 길이 1m. 클래식(js/classic/game.js)과 같은 자리: scene.js가 자리·방향·바퀴·색을 넣고 drive()를 부름
//   그물 하나 (부품마다 뼈 하나) · 부품이 떨어지면 속(모터·배터리·수신기)이 보임 · 안테나 휘청임 · 거대해질 때 퍼지는 고리 (RcWave)
//   레이서(주인)는 js/rc/operator.js — 레이스에선 출발점에, 고르기 무대·시상대에선 차 옆에 섬 (showOp)
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { once } from '../assets.js';
import { PART, PARTS } from '../carmodel/partlist.js';
import { RULES, LOOSE, OFF } from '../damage.js';
import { MeshBuilder } from '../carmodel/mesh.js';
import { box, lathe, tube, basisFor, smoothPath } from '../carmodel/geom.js';
import { VERSION } from '../version.js';
import { Operator } from './operator.js';
import { poseVolt } from '../ult/pack.js'; // (필살기 '배터리 과충전')

export const RC_LOOK = {
  urls: ['assets/rc/rc.glb', 'assets/rc/rc-far.glb'],
  farPx: 70, // 길이가 화면에서 이만큼(픽셀) 밑이면 먼 모양
  wheelR: 0.11,
  op: [-0.95, 0, 0.35, 0.28], // 무대·시상대에서 레이서가 서는 자리 (차 좌표 x·y·z) · 도는 각
};
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.25, 0), 0.75);
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const WHEEL = { wheel_fl: 1, wheel_fr: 1, wheel_rl: 2, wheel_rr: 2 }; // 1 = 조향
// 덜렁: 축·경첩(부품 상자의 어느 끝, −0.5~0.5)·벌어짐·떨림
const SWING = {
  hood: { ax: AX, at: [0, 0.5, 0.5], base: 0.1, amp: 0.05, f: 17 }, trunk: { ax: AX, at: [0, 0.5, -0.5], base: 0.12, amp: 0.06, f: 15 },
  door_l: { ax: AY, at: [0, 0, -0.5], base: -0.14, amp: 0.05, f: 13 }, door_r: { ax: AY, at: [0, 0, -0.5], base: 0.14, amp: 0.05, f: 13 },
  wing: { ax: AZ, at: [0.5, -0.5, 0], base: 0.14, amp: 0.07, f: 19 }, bumperF: { ax: AZ, at: [0.5, 0, 0], base: 0.07, amp: 0.04, f: 18 }, bumperR: { ax: AZ, at: [-0.5, 0, 0], base: 0.08, amp: 0.04, f: 16 },
};
const LOOK_IDS = [...new Set(RULES.map((r) => r.id))];

export const loadRcKit = once(() => buildKit());

// 칠: 그림의 알파 = 빨간 칠이었던 정도 → 자리 색으로. 유리·검은 플라스틱·타이어는 어두운 만큼·뼈 번호로 거칠기를 나눔
function rcMaterial(map, tires) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
  m.userData.tint = { value: new THREE.Color(0.6, 0.02, 0.03) }; m.userData.zap = { value: new THREE.Vector4(0, 1, 0, 0) }; m.userData.zapC = { value: new THREE.Color(0.66, 0.78, 1) }; // (zap: 번개가 비추는 쪽 xyz(카메라 기준)·세기 — 필살기 '배터리 과충전')
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = m.userData.tint; s.uniforms.uZap = m.userData.zap; s.uniforms.uZapC = m.userData.zapC;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTire;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vTire = skinIndex.x > ${(tires[0] - 0.5).toFixed(1)} && skinIndex.x < ${(tires[1] + 0.5).toFixed(1)} ? 1.0 : 0.0;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTire; uniform vec3 uTint; uniform vec4 uZap; uniform vec3 uZapC; float rcK; float rcD;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if ( uZap.w > 0.0 ) { float zd = max( 0.0, dot( normal, uZap.xyz ) ), zr = pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 2.0 ); totalEmissiveRadiance += uZapC * uZap.w * ( diffuseColor.rgb * ( 0.25 + 1.6 * zd ) + 0.10 * zr + 0.05 * zd ); }')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 rt = texture2D( map, vMapUv ); rcK = clamp( ( rt.a - 0.16 ) / 0.78, 0.0, 1.0 ) * ( 1.0 - 0.6 * vTire ); rcD = 1.0 - smoothstep( 0.02, 0.2, rt.g );\n vec3 rp = uTint * ( 0.35 + 0.95 * rt.r ) * smoothstep( 0.0, 0.25, rt.r );\n diffuseColor.rgb *= mix( rt.rgb * ( 1.0 + 0.8 * vTire ) + vec3( 0.006 ), rp, rcK );\n#endif')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( 0.4, 0.5, rcD ), 0.36, rcK ); roughnessFactor = mix( roughnessFactor, 0.86, vTire );')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n #ifdef USE_CLEARCOAT\n material.clearcoat *= mix( 0.35, 1.0, rcK ) * ( 1.0 - vTire );\n #endif');
  };
  m.customProgramCacheKey = () => 'rc2';
  return m;
}

// 가까운·먼 GLB (그물 이름 = 부품) → 부품마다 뼈 하나인 그물 하나
function bake(gltf, names) {
  const pos = [], nor = [], uv = [], si = [], idx = [], boxes = {}, cut = {};
  gltf.scene.updateMatrixWorld(true);
  const ms = {}; gltf.scene.traverse((o) => { if (o.isMesh) ms[o.name] = o; });
  names.forEach((n, bi) => {
    const m = ms[n]; if (!m) return;
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, M = m.matrixWorld, N3 = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), b0 = pos.length / 3, i0 = idx.length, bb = (boxes[n] = new THREE.Box3());
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); bb.expandByPoint(v); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); nor.push(v.x, v.y, v.z);
      uv.push(U.getX(i), U.getY(i)); si.push(bi, 0, 0, 0);
    }
    const I = g.index; for (let i = 0; i < I.count; i++) idx.push(b0 + I.getX(i));
    cut[n] = [b0, pos.length / 3, i0, idx.length];
  });
  const geo = new THREE.BufferGeometry(), n = pos.length / 3, sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(idx); geo.boundingSphere = SPHERE.clone();
  return { geo, boxes, cut };
}

async function buildKit() {
  const [a, b] = await Promise.all(RC_LOOK.urls.map((u) => loadGLB(`${u}?v=${VERSION}`)));
  const names = ['body', 'hood', 'door_l', 'door_r', 'trunk', 'wing', 'bumperF', 'bumperR', 'mirror_l', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
  const near = bake(a, names), far = bake(b, names);
  let map = null; a.scene.traverse((o) => { if (o.isMesh && o.material.map) map = o.material.map; });
  map.anisotropy = 8;
  const rest = names.map((n) => near.boxes[n].getCenter(new THREE.Vector3()));
  const ant = near.boxes.mirror_l; rest[names.indexOf('mirror_l')].y = ant.min.y + 0.03; // (안테나는 밑동에서 휘청임)
  for (const n in WHEEL) rest[names.indexOf(n)].y = RC_LOOK.wheelR;
  return { names, near, far, map, rest, tires: [names.indexOf('wheel_fl'), names.indexOf('wheel_rr')], guts: buildGuts(), debris: {}, idOf: names.map((n) => (n === 'body' ? -1 : PART[n])) };
}

// 속: 모터 · 배터리 · 속도 조절기 · 수신기 · 서보 · 기어 상자 (뚜껑이 떨어지면 보임 — 부서졌을 때만 그림)
function buildGuts() {
  const mb = new MeshBuilder(), M = 'm', B = (x, y, z, w, h, l, col) => box(mb, M, 0, [x, y, z], [w, h, l], undefined, col);
  const cyl = (c, ax, r, len, col, seg = 14) => lathe(mb, M, 0, [[0, 0], [r, 0], [r, len], [0, len]], { c, ...basisFor(ax) }, seg, { smooth: false, col });
  const wire = (p, col) => tube(mb, M, 0, smoothPath(p, 3), 0.0045, 5, col);
  const K = { blk: [0.02, 0.02, 0.022], alu: [0.4, 0.41, 0.43], blue: [0.02, 0.09, 0.4], yel: [0.6, 0.42, 0.02], red: [0.45, 0.02, 0.02], grn: [0.02, 0.2, 0.07], gry: [0.1, 0.1, 0.11] };
  B(0, 0.082, 0.0, 0.3, 0.01, 0.5, K.blk); B(0, 0.082, -0.33, 0.2, 0.01, 0.2, K.blk); B(0, 0.09, 0.33, 0.2, 0.012, 0.2, K.blk); // 밑판 (밑으로 길이 안 보이게)
  B(0, 0.112, 0.02, 0.16, 0.012, 0.46, K.gry); // 부품 판
  B(-0.045, 0.145, 0, 0.062, 0.05, 0.27, K.blue); B(-0.045, 0.171, 0.02, 0.05, 0.003, 0.15, K.yel); // 배터리
  for (const z of [-0.08, 0.08]) B(-0.045, 0.146, z, 0.068, 0.056, 0.014, K.blk); // 묶는 띠
  cyl([0.012, 0.16, 0.17], [1, 0, 0], 0.04, 0.085, K.alu, 18); cyl([0.097, 0.16, 0.17], [1, 0, 0], 0.03, 0.008, K.red, 14); // 모터
  for (let k = 0; k < 4; k++) cyl([0.022 + k * 0.018, 0.16, 0.17], [1, 0, 0], 0.044, 0.006, K.gry, 18); // 식힘 날개
  B(0.05, 0.14, 0.05, 0.05, 0.035, 0.07, K.gry); for (let k = -2; k <= 2; k++) B(0.05 + k * 0.01, 0.165, 0.05, 0.003, 0.018, 0.066, K.alu); // 속도 조절기
  B(0.05, 0.137, -0.04, 0.042, 0.03, 0.055, K.blk); B(0.05, 0.153, -0.04, 0.03, 0.002, 0.04, K.grn); // 수신기
  B(0.0, 0.15, -0.2, 0.05, 0.045, 0.03, K.blk); cyl([0, 0.172, -0.2], [0, 1, 0], 0.012, 0.008, K.alu, 10); B(0, 0.182, -0.19, 0.06, 0.004, 0.01, K.alu); // 조향 서보
  B(0, 0.14, 0.26, 0.09, 0.07, 0.08, K.blk); cyl([0, 0.12, -0.14], [0, 0, 1], 0.007, 0.36, K.alu, 8); // 기어 상자 · 구동축
  wire([[-0.045, 0.16, 0.13], [-0.02, 0.19, 0.12], [0.04, 0.18, 0.09]], K.red); wire([[-0.055, 0.16, 0.13], [-0.03, 0.2, 0.14], [0.045, 0.18, 0.1]], K.blk);
  wire([[0.05, 0.16, 0.08], [0.06, 0.2, 0.11], [0.05, 0.2, 0.16]], K.yel); wire([[0.05, 0.155, -0.06], [0.04, 0.19, -0.12], [0.01, 0.17, -0.19]], K.gry);
  const g = mb.build()[M], geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3)); geo.setAttribute('color', new THREE.BufferAttribute(g.color, 3));
  geo.setIndex(new THREE.BufferAttribute(g.index, 1)); geo.computeBoundingSphere();
  return { geo, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }) };
}

// ---------- 부서진 모습 (scene.js·wreck.js가 DamageLook처럼 씀) ----------
class RcLook {
  constructor(car) { this.car = car; this.small = true; this.state = new Uint8Array(PARTS.length); this.color = [1, 0, 0]; this.phase = Math.random() * 10; this.reset(); }
  reset() { this.state.fill(0); this.ver = -1; this.fire = 0; this.boomT = -1e9; this.flatT = 0; }
  sync(d) { if (d.ver === this.ver) return; this.ver = d.ver; for (const id of LOOK_IDS) this.state[id] = d.parts[id]; }
  animate(dt, kmh, t) { this.kmh = kmh; this.t = t; }
  partAt(id) { const i = this.car.kit.idOf.indexOf(id); this.car.updateMatrixWorld(true); return i > 0 ? new THREE.Vector3().setFromMatrixPosition(this.car.bones[i].matrixWorld) : this.car.getWorldPosition(new THREE.Vector3()); }
  detach(debris, id, vel, scene) {
    const K = this.car.kit, i = K.idOf.indexOf(id); if (i <= 0) return;
    const n = K.names[i], g = K.debris[n] || (K.debris[n] = cutGeo(K.near.geo, K.near.cut[n]));
    this.car.updateMatrixWorld(true);
    debris.add([{ geo: g, mat: this.car.plain() }], K.rest[i], this.car.bones[i].matrixWorld, this.car.getWorldPosition(new THREE.Vector3()), false, vel, scene);
  }
}
function cutGeo(src, [v0, v1, i0, i1]) {
  const g = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(src.attributes[k].array.slice(v0 * n, v1 * n), n));
  g.setIndex(Array.from(src.index.array.slice(i0, i1), (v) => v - v0)); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// ---------- RC카 한 대 ----------
export class RcCar extends THREE.LOD {
  constructor(kit) {
    super();
    this.rc = true; this.big = 1; this.kit = kit; this.rotation.order = 'YXZ';
    this.bones = kit.rest.map((p) => { const b = new THREE.Bone(); b.position.copy(p); this.add(b); return b; });
    this.updateMatrixWorld(true);
    this.mat = rcMaterial(kit.map, kit.tires);
    const sk = new THREE.Skeleton(this.bones);
    this.mesh = [kit.near.geo, kit.far.geo].map((g) => { const m = new THREE.SkinnedMesh(g, this.mat); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = SPHERE.clone(); return m; });
    this.addLevel(this.mesh[0], 0, 0.06); this.addLevel(this.mesh[1], 30, 0.06);
    this.guts = new THREE.Mesh(kit.guts.geo, kit.guts.mat); this.guts.receiveShadow = true; this._gw = 4; this.add(this.guts); // (처음 몇 장은 그려서 셰이더를 미리)
    this.models = [this]; this.userData.look = new RcLook(this);
    this._spin = 0; this._steer = 0; this._ax = 0; this._av = 0; this._az = 0; this._azv = 0; this._q = new THREE.Quaternion();
    this.op = null; this.showOp = false;
    this.drive(null, 0);
  }
  // 떨어지는 조각은 뼈가 없으니 같은 색의 보통 재질로
  plain() {
    if (!this._plain) { const t = this.mat.userData.tint; this._plain = rcPlain(this.kit.map, t); }
    return this._plain;
  }
  setRider(kit, lv) { if (!this.op) { this.op = new Operator(kit); const o = RC_LOOK.op; this.op.position.set(o[0], o[1], o[2]); this.op.rotation.y = o[3]; this.op.visible = false; this.add(this.op); } this.op.setColor(lv || this.lv); }
  setLodK(k) { this.levels[1].distance = (k / RC_LOOK.farPx) * this.big; }
  setDistances() {}
  setLivery(lv) { this.lv = lv; this.mat.userData.tint.value.set(lv.base); if (this.op) this.op.setColor(lv); }
  setWheels(spin, steer = 0) { this._spin += (spin - (this._sp0 ?? spin)) * (0.33 / (RC_LOOK.wheelR * this.big)); this._sp0 = spin; this._steer = steer; } // (커지면 바퀴도 커서 천천히 돎)
  setLamps() {}

  drive(o, dt, time = 0) {
    // (v0.135) 거대화: o.big이면 쑥 커졌다(살짝 넘쳤다 돌아옴) 끝나면 줄어듦
    if (dt > 0) { this._bt = Math.max(0, Math.min(1, (this._bt || 0) + (o && o.big ? dt : -dt) / 0.35)); const t = this._bt, e = o && o.big ? 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 : t * t; this.big = 1 + 5 * (t > 0 ? Math.max(0, e) : 0); this.scale.setScalar(this.big); this.userData.look.small = this.big < 3; }
    const K = this.kit, L = this.userData.look, B = this.bones, q = this._q, lt = L.t || 0, shake = Math.min(1, 0.2 + (L.kmh || 0) / 60);
    K.names.forEach((n, i) => {
      const b = B[i], w = WHEEL[n], id = K.idOf[i], st = id >= 0 ? L.state[id] : 0;
      b.scale.setScalar(st === OFF ? 1e-4 : 1);
      if (w) { b.quaternion.setFromAxisAngle(AX, -this._spin % (2 * Math.PI)); if (w === 1 && this._steer) b.quaternion.premultiply(q.setFromAxisAngle(AY, Math.max(-0.6, Math.min(0.6, this._steer * 1.4)))); return; }
      const S = SWING[n]; b.position.copy(K.rest[i]); b.quaternion.identity();
      if (st === LOOSE && S) {
        const a = S.base + S.amp * shake * Math.sin(lt * S.f + L.phase + i) * (0.6 + 0.4 * Math.sin(lt * 5.3 + i)), bb = K.near.boxes[n], c = K.rest[i], h = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z].map((s, k) => s * S.at[k]);
        b.quaternion.setFromAxisAngle(S.ax, a); b.position.set(-h[0], -h[1], -h[2]).applyQuaternion(b.quaternion); b.position.x += c.x + h[0]; b.position.y += c.y + h[1]; b.position.z += c.z + h[2];
      }
    });
    // 안테나: 가속·옆 힘에 끌려 휘청이는 용수철 + 바람에 뒤로
    if (o && dt > 0) {
      const tx = Math.max(-0.5, Math.min(0.5, 0.02 * (o.accLong || 0) + 0.00012 * (o.u || 0) ** 2)), tz = Math.max(-0.5, Math.min(0.5, -0.02 * (o.accLat || 0)));
      for (let t = Math.min(dt, 0.05); t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); this._av += ((tx - this._ax) * 900 - this._av * 7) * h; this._ax += this._av * h; this._azv += ((tz - this._az) * 900 - this._azv * 7) * h; this._az += this._azv * h; }
      this._ax = Math.max(-0.7, Math.min(0.9, this._ax)); this._az = Math.max(-0.7, Math.min(0.7, this._az));
      B[K.names.indexOf('mirror_l')].quaternion.setFromAxisAngle(AX, this._ax).premultiply(q.setFromAxisAngle(AZ, this._az));
    }
    const volt = poseVolt(this, o ? o.th || 0 : 0, time); // (필살기: 부푼 배터리가 뚜껑을 밀어 올림)
    if (this._gw > 0 && dt > 0) this._gw--;
    this.guts.visible = volt || this._gw > 0 || LOOK_IDS.some((id) => L.state[id] !== 0);
    if (this.op) { const p = RC_LOOK.op, s = this.big; this.op.scale.setScalar(1 / s); this.op.position.set((p[0] - 0.32 * (s - 1)) / s, p[1] / s, p[2]); this.op.visible = this.showOp; // (레이서는 안 커지고 옆으로 비켜 섬)
      if (this.showOp) this.op.tick(dt, { steer: this._steer, gas: o ? o.inGas || 0 : 0, look: 0.55, down: 0.35, cheer: (o && o.cheer) || 0, press: (o && o.press) || 0 }); }
  }
}
function rcPlain(map, tint) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = tint;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 rt = texture2D( map, vMapUv ); float rk = clamp( ( rt.a - 0.16 ) / 0.78, 0.0, 1.0 );\n diffuseColor.rgb *= mix( rt.rgb, uTint * ( 0.35 + 0.95 * rt.r ) * smoothstep( 0.0, 0.25, rt.r ), rk );\n#endif');
  };
  m.customProgramCacheKey = () => 'rcp1';
  return m;
}

// ---------- 거대화 (능력): 커지는 순간 바닥으로 퍼지는 고리 세 겹 ----------
export class RcWave {
  constructor(scene) {
    this.list = []; this.scene = scene;
    this.geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  }
  // 새 고리 하나 (max: 퍼지는 반지름 m, dur: 초)
  add(x, y, z, color, max = 80, dur = 0.8) {
    let w = this.list.find((q) => q.t >= q.dur);
    if (!w) {
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color() }, uR: { value: 1 } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: 'varying vec2 vP; uniform float uT; uniform float uR; uniform vec3 uC; void main(){ float r = length( vP ); float a = 0.0; for ( int i = 0; i < 3; i ++ ) { float h = uT * 1.25 - float( i ) * 0.13; if ( h > 0.0 ) { float w = uR > 20.0 ? 1.1 / uR + 0.006 : 0.02; float d = ( r - h ) / w; a += exp( - d * d ) * ( 1.0 - float( i ) * 0.25 ); } } a *= ( 1.0 - uT ) * ( 1.0 - smoothstep( 0.85, 1.0, r ) ); gl_FragColor = vec4( uC * a, 1.0 ); }' });
      w = { mesh: new THREE.Mesh(this.geo, mat) }; w.mesh.renderOrder = 30; w.mesh.frustumCulled = false; this.scene.add(w.mesh); this.list.push(w);
    }
    Object.assign(w, { t: 0, dur, max }); w.mesh.position.set(x, y + (max > 20 ? 0.7 : 0.35), z); w.mesh.visible = true;
    const c = new THREE.Color(color), k = 1 / Math.max(c.r, c.g, c.b, 0.02); w.mesh.material.uniforms.uC.value.setRGB(c.r * k * 0.9 + 0.35, c.g * k * 0.9 + 0.35, c.b * k * 0.9 + 0.35);
  }
  update(dt) { for (const w of this.list) { if (w.t >= w.dur) { w.mesh.visible = false; continue; } w.t += dt; const u = w.mesh.material.uniforms; u.uT.value = Math.min(1, w.t / w.dur); u.uR.value = w.max; w.mesh.scale.setScalar(w.max); } }
}
