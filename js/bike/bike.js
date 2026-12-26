// 오토바이: 사용자가 트리포로 만든 빨간 스포츠 바이크 (tools/bike/로 다듬음 — 490만 → 4.2만 삼각형, 길이 2.1m) + 지금 있는 레이서 (js/horse/rider.js)
// scene.js가 자리·방향·바퀴·색을 넣고 drive()를 부름 (RC카·말과 같은 자리)
//   그물 하나 (부품마다 뼈 하나): 몸통·핸들+앞 포크·앞 흙받이·옆 덮개 둘·앞유리·거울 둘·배기통·번호판·바퀴 둘 → 부품은 떨어짐
//   눕기(코너) · 윌리(앞바퀴 들기) · 발차기 · 사고: 오토바이는 옆으로 쓰러져 미끄러지고 레이서는 튕겨 나가 구름(RiderRag) → 다시 올라탐
import * as THREE from 'three';
import { loadGLB } from '../classic/tripo.js';
import { once } from '../assets.js';
import { PART, PARTS } from '../carmodel/partlist.js';
import { RULES, LOOSE, OFF } from '../damage.js';
import { MeshBuilder } from '../carmodel/mesh.js';
import { box, lathe, basisFor } from '../carmodel/geom.js';
import { DriftPose } from '../driftpose.js';
import { Rider, RiderRag } from '../horse/rider.js';
import { VERSION } from '../version.js';
import { ejectLook, stickReach } from '../ult/bike.js'; // (필살기 '오토바이 날리기')

// 전부 임시값 (모델 좌표 m: 앞 −z · 오른쪽 +x)
const HANDTO = { k: 0, p: [0, 0, 0] };
export const BIKE_LOOK = {
  urls: ['assets/bike/bike.glb', 'assets/bike/bike-far.glb'],
  farPx: 90, // 길이가 화면에서 이만큼(픽셀) 밑이면 먼 모양
  front: [0, 0.311, -0.739], rear: [0, 0.33, 0.718], // 바퀴 가운데
  head: [0, 0.86, -0.43], rake: 0.42, // 핸들이 도는 축: 지나는 점 · 뒤로 누운 각 (rad)
  lean: 0.9, leanMax: 0.82, // 코너에서 눕는 정도 (1 = 실제로 균형이 맞는 각) · 가장 많이 (rad)
  wheelie: 0.62, climb: 0.5, // 앞바퀴 드는 각 · 밟고 넘을 때 더해지는 각 한도 (rad)
  lie: 1.32, getUp: 0.7, // 쓰러져 누운 각 · 다시 타는 초 (car.js BIKE.upT와 같게)
  hip: [0, 0.99, 0.34], grip: [0.34, 0.965, -0.36], peg: [0.2, 0.5, 0.33], // 레이서: 엉덩이 · 손 · 발목
  kick: 0.5, // 발차기 초
  flip: { c: [0, 0.74, 0.02], up: 0.5, in: 0.12, rest: 13 }, // (v0.162 공중 회전) 도는 가운데 · 거꾸로일 때 더 뜨는 m (머리가 땅·앞차에 안 닿게) · 뒷바퀴 축 ↔ 가운데 축으로 넘어가는 초 · 덜 돌고 내려앉으면 마저 도는 빠르기 rad/s
  shade: { w: 0.78, l: 2.5, k: 0.72 }, // (v0.162) 바퀴 밑 그늘: 너비·길이 m · 진하기
};
const V = THREE.Vector3, Q = THREE.Quaternion, AX = new V(1, 0, 0), AY = new V(0, 1, 0), AZ = new V(0, 0, 1), SPHERE = new THREE.Sphere(new V(0, 0.7, 0), 2.2);
const _v = new V(), _w = new V(), _q = new Q(), _q2 = new Q(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const NONE = {};
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const STEER_AX = new V(0, Math.cos(BIKE_LOOK.rake), Math.sin(BIKE_LOOK.rake)); // 위로 갈수록 뒤로
const ON_FORK = { steer: 1, splitter: 1, wheel_f: 1 };
// 땅에 닿을 수 있는 점 (누웠을 때 몸이 땅속으로 안 들어가게)
const HULL = [[0.045, 0.012, -0.739], [-0.045, 0.012, -0.739], [0.06, 0.014, 0.718], [-0.06, 0.014, 0.718], [0.39, 0.93, -0.34], [-0.39, 0.93, -0.34], [0.27, 0.42, -0.3], [-0.27, 0.42, -0.3], [0.25, 0.4, 0.25], [-0.25, 0.4, 0.25], [0.2, 0.86, 0.75], [-0.2, 0.86, 0.75]].map((p) => new V(...p));
// 덜렁: 축·경첩(부품 상자의 어느 끝, −0.5~0.5)·벌어짐·떨림
const SWING = {
  splitter: { ax: AX, at: [0, 0.5, 0.2], base: 0.1, amp: 0.05, f: 17 }, hood: { ax: AX, at: [0, -0.5, -0.5], base: -0.14, amp: 0.07, f: 19 },
  door_l: { ax: AY, at: [0, 0, -0.5], base: -0.1, amp: 0.05, f: 13 }, door_r: { ax: AY, at: [0, 0, -0.5], base: 0.1, amp: 0.05, f: 13 },
  skirt_r: { ax: AX, at: [0, -0.5, -0.5], base: 0.14, amp: 0.05, f: 16 }, bumperR: { ax: AX, at: [0, 0.5, 0], base: 0.3, amp: 0.2, f: 15 },
  mirror_l: { ax: AZ, at: [0.5, -0.5, 0], base: 0.4, amp: 0.15, f: 18 }, mirror_r: { ax: AZ, at: [-0.5, -0.5, 0], base: -0.4, amp: 0.15, f: 18 },
};
const NAMES = ['body', 'steer', 'splitter', 'door_l', 'door_r', 'hood', 'mirror_l', 'mirror_r', 'skirt_r', 'bumperR', 'wheel_f', 'wheel_r'], LOOK_IDS = [...new Set(RULES.map((r) => r.id))];
const FALLS = new Set(['splitter', 'door_l', 'door_r', 'hood', 'mirror_l', 'mirror_r', 'skirt_r', 'bumperR']);

export const loadBikeKit = once(() => buildKit());

// 칠: 그림의 알파 = 빨간 칠이었던 정도 → 자리 색으로. 타이어는 무광
const PAINT = '#ifdef USE_MAP\n vec4 rt = texture2D( map, vMapUv ); float bkK = clamp( ( rt.a - 0.19 ) / 0.78, 0.0, 1.0 );\n diffuseColor.rgb *= mix( rt.rgb * 1.1, uTint * ( 0.5 + 0.62 * rt.r ) * smoothstep( 0.0, 0.24, rt.r ), bkK );\n#endif';
function bikeMaterial(src, tires) {
  const m = new THREE.MeshPhysicalMaterial({ map: src.map, normalMap: src.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.07, side: THREE.DoubleSide });
  m.userData.tint = { value: new THREE.Color(0.8, 0.02, 0.02) }; m.userData.fp = { value: 0 }; // (fp: 1인칭으로 보는 동안 핸들·앞유리·거울은 안 그림 — js/ult/eyes.js가 새로 그림)
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = m.userData.tint; s.uniforms.uFp = m.userData.fp;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTire, vFp;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vTire = skinIndex.x > ${(tires - 0.5).toFixed(1)} ? 1.0 : 0.0; vFp = ( abs( skinIndex.x - 6.0 ) < 1.5 || ( abs( skinIndex.x - 1.0 ) < 0.5 && position.y > 0.80 ) ) ? 1.0 : 0.0;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTire, vFp; uniform vec3 uTint; uniform float uFp; float bkP;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if ( uFp * vFp > 0.5 ) discard;')
      .replace('#include <map_fragment>', `${PAINT}\n#ifdef USE_MAP\n bkP = bkK;\n#endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( 0.46, 0.36, bkP ), 0.82, vTire );')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n #ifdef USE_CLEARCOAT\n material.clearcoat *= mix( 0.16, 1.0, bkP ) * ( 1.0 - vTire );\n #endif');
  };
  m.customProgramCacheKey = () => 'bike2';
  return m;
}
function plainMaterial(map, tint) { // 떨어진 조각 (뼈 없음)
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uTint = tint; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;').replace('#include <map_fragment>', PAINT); };
  m.customProgramCacheKey = () => 'bikep1';
  return m;
}

// 가까운·먼 GLB (그물 이름 = 부품) → 부품마다 뼈 하나인 그물 하나
function bake(gltf) {
  const pos = [], nor = [], uv = [], si = [], idx = [], boxes = {}, cut = {}, ms = {}, v = new V();
  gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh) ms[o.name] = o; });
  NAMES.forEach((n, bi) => {
    const m = ms[n]; if (!m) return;
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, M = m.matrixWorld, N3 = new THREE.Matrix3().getNormalMatrix(M), b0 = pos.length / 3, i0 = idx.length, bb = (boxes[n] = new THREE.Box3());
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); bb.expandByPoint(v); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); nor.push(v.x, v.y, v.z); uv.push(U.getX(i), U.getY(i)); si.push(bi, 0, 0, 0); }
    const I = g.index; for (let i = 0; i < I.count; i++) idx.push(b0 + I.getX(i));
    cut[n] = [b0, pos.length / 3, i0, idx.length];
  });
  const geo = new THREE.BufferGeometry(), n = pos.length / 3, sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setIndex(idx); geo.boundingSphere = SPHERE.clone();
  return { geo, boxes, cut };
}
async function buildKit() {
  const [a, b] = await Promise.all(BIKE_LOOK.urls.map((u) => loadGLB(`${u}?v=${VERSION}`))), near = bake(a), far = bake(b);
  let src = null; a.scene.traverse((o) => { if (o.isMesh && o.material.map) src = o.material; }); src.map.anisotropy = 8;
  const rest = NAMES.map((n) => near.boxes[n].getCenter(new V())), at = (n, p) => rest[NAMES.indexOf(n)].set(...p);
  at('wheel_f', BIKE_LOOK.front); at('wheel_r', BIKE_LOOK.rear); at('steer', BIKE_LOOK.head); at('body', [0, 0, 0]);
  // (v0.161) 배기통 뒤 끝 가운데 (불꽃이 나오는 자리)
  const P = near.geo.attributes.position, cut = near.cut.skirt_r, ex = new V(); let mz = -9, en = 0; for (let i = cut[0]; i < cut[1]; i++) mz = Math.max(mz, P.getZ(i)); for (let i = cut[0]; i < cut[1]; i++) if (P.getZ(i) > mz - 0.03) { ex.x += P.getX(i); ex.y += P.getY(i); en++; }
  return { exTip: [ex.x / en, ex.y / en, mz], names: NAMES, near, far, src, rest, tires: NAMES.indexOf('wheel_f'), guts: buildGuts(), debris: {}, idOf: NAMES.map((n) => (FALLS.has(n) ? PART[n] : -1)) };
}
// 속: 엔진·라디에이터·프레임 (옆 덮개·앞유리가 떨어지면 보임 — 부서졌을 때만 그림)
function buildGuts() {
  const mb = new MeshBuilder(), M = 'm', B = (x, y, z, w, h, l, col) => box(mb, M, 0, [x, y, z], [w, h, l], undefined, col), cyl = (c, ax, r, len, col, seg = 14) => lathe(mb, M, 0, [[0, 0], [r, 0], [r, len], [0, len]], { c, ...basisFor(ax) }, seg, { smooth: false, col });
  const K = { blk: [0.02, 0.02, 0.022], alu: [0.36, 0.37, 0.39], gry: [0.1, 0.1, 0.11], brn: [0.22, 0.12, 0.06] };
  B(0, 0.56, -0.12, 0.3, 0.3, 0.34, K.gry); B(0, 0.36, -0.08, 0.26, 0.16, 0.46, K.alu); for (let k = 0; k < 6; k++) B(0, 0.47 + k * 0.04, -0.12, 0.34, 0.012, 0.36, K.alu); // 엔진 · 식힘 날개
  B(0, 0.58, -0.38, 0.32, 0.3, 0.04, K.blk); for (let k = 0; k < 9; k++) B(0, 0.45 + k * 0.032, -0.404, 0.3, 0.008, 0.006, K.alu); // 라디에이터
  for (const s of [-1, 1]) { B(s * 0.15, 0.78, -0.2, 0.035, 0.07, 0.6, K.blk); cyl([s * 0.1, 0.5, -0.33], [0, -1, 0], 0.02, 0.25, K.brn, 10); } B(0, 0.24, 0.0, 0.12, 0.08, 0.5, K.brn); // 프레임 · 배기관
  const g = mb.build()[M], geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3)); geo.setAttribute('color', new THREE.BufferAttribute(g.color, 3)); geo.setIndex(new THREE.BufferAttribute(g.index, 1)); geo.computeBoundingSphere();
  return { geo, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }) };
}

// ---------- 부서진 모습 (scene.js·wreck.js가 DamageLook처럼 씀) ----------
class BikeLook {
  constructor(car) { this.car = car; this.small = this.bike = true; this.state = new Uint8Array(PARTS.length); this.color = [1, 0, 0]; this.phase = Math.random() * 10; this.reset(); }
  reset() { this.state.fill(0); this.ver = -1; this.fire = 0; this.boomT = -1e9; this.flatT = 0; }
  sync(d) { if (d.ver === this.ver) return; this.ver = d.ver; for (const id of LOOK_IDS) this.state[id] = d.parts[id]; }
  animate(dt, kmh, t) { this.kmh = kmh; this.t = t; }
  partAt(id) { const i = this.car.kit.idOf.indexOf(id); this.car.updateMatrixWorld(true); return i > 0 ? new V().setFromMatrixPosition(this.car.bones[i].matrixWorld) : this.car.getWorldPosition(new V()); }
  detach(debris, id, vel, scene) {
    const K = this.car.kit, i = K.idOf.indexOf(id); if (i <= 0) return;
    const n = K.names[i], g = K.debris[n] || (K.debris[n] = cutGeo(K.near.geo, K.near.cut[n]));
    this.car.updateMatrixWorld(true);
    debris.add([{ geo: g, mat: this.car.plain() }], K.rest[i], this.car.bones[i].matrixWorld, this.car.getWorldPosition(new V()), false, vel, scene);
  }
  // 이름으로 아무 부품이나 (필살기: 터진 오토바이의 바퀴·핸들)
  loose(debris, n, vel, scene) { const K = this.car.kit, i = K.names.indexOf(n), g = K.debris[n] || (K.debris[n] = cutGeo(K.near.geo, K.near.cut[n])); this.car.updateMatrixWorld(true); return debris.add([{ geo: g, mat: this.car.plain() }], K.rest[i], this.car.bones[i].matrixWorld, this.car.getWorldPosition(new V()), n.startsWith('wheel'), vel, scene); }
}
function cutGeo(src, [v0, v1, i0, i1]) {
  const g = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(src.attributes[k].array.slice(v0 * n, v1 * n), n));
  g.setIndex(Array.from(src.index.array.slice(i0, i1), (v) => v - v0)); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// 바퀴 밑 그늘 (v0.162): 가운데가 진하고 앞뒤 바퀴 자리가 더 진한 부드러운 얼룩 — 해가 낮아 그림자가 길게 빠져도 땅에 붙어 보이게
const SHADE_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let shadeTex = null;
function shadeMat() {
  if (!shadeTex) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
    const blob = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.5, `rgba(255,255,255,${a * 0.62})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); };
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 128); blob(32, 64, 30, 62, 0.5); for (const y of [27, 101]) blob(32, y, 15, 19, 0.85); // (alphaMap은 초록 값을 씀)
    shadeTex = new THREE.CanvasTexture(c); shadeTex.colorSpace = THREE.NoColorSpace;
  }
  return new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: shadeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

// ---------- 오토바이 한 대 ----------
export class BikeCar extends THREE.LOD {
  constructor(kit) {
    super();
    this.bike = true; this.kit = kit; this.rotation.order = 'YXZ';
    this.tilt = new THREE.Group(); this.add(this.tilt); // 눕기·윌리·쓰러짐 (레이서도 이만큼 같이)
    this.bones = kit.rest.map((p) => { const b = new THREE.Bone(); b.position.copy(p); this.tilt.add(b); return b; });
    this.updateMatrixWorld(true);
    this.mat = bikeMaterial(kit.src, kit.tires);
    const sk = new THREE.Skeleton(this.bones);
    this.mesh = [kit.near.geo, kit.far.geo].map((g) => { const m = new THREE.SkinnedMesh(g, this.mat); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = SPHERE.clone(); return m; });
    this.addLevel(this.mesh[0], 0, 0.06); this.addLevel(this.mesh[1], 45, 0.06);
    this.guts = new THREE.Mesh(kit.guts.geo, kit.guts.mat); this.guts.receiveShadow = true; this._gw = 4; this.tilt.add(this.guts); // (처음 몇 장은 그려서 셰이더를 미리)
    this.models = [this]; this.userData.look = new BikeLook(this);
    this._spin = 0; this._steer = 0; this.lean = 0; this.wh = 0; this.fall = 0; this.side = 1; this.yaw = 0; this._yv = 0; this.up = 1; this.down = false; this.kickT = 9; this.kickS = 1; this.tuck = 0; this.hang = 0;
    this._hist = []; this.dp = new DriftPose(); this.rider = null; this.ej = {};
    this.flA = 0; this.flK = 0; this.flM = 0; // (v0.162 공중 회전) 돈 각 (0 ~ 2π) · 도는 중 세기 0~1 (거꾸로일 때 1)
    this.shade = new THREE.Mesh(SHADE_GEO, shadeMat()); this.shade.name = 'ao'; this.shade.renderOrder = 1; this._sh = 1; this.add(this.shade); // (v0.162 사용자 결정: 바퀴 밑 그늘 — 예전엔 떠 보였음)
    this.drive(null, 0);
  }
  plain() { return this._plain || (this._plain = plainMaterial(this.kit.src.map, this.mat.userData.tint)); }
  headAt(out) { return this.rider ? this.rider.headAt(out) : null; }
  setRider(kit, lv) { if (!this.rider) { this.rider = new Rider(kit); this.add(this.rider); this._sit(0, {}); } this.rider.setColor(lv || this.lv); }
  setLodK(k) { this.levels[1].distance = (k * 2.1) / BIKE_LOOK.farPx; }
  setDistances() {}
  setLivery(lv) { this.lv = lv; this.mat.userData.tint.value.set(lv.base); if (this.rider) this.rider.setColor(lv); }
  setWheels(spin, steer = 0) { this._spin += spin - (this._sp0 ?? spin); this._sp0 = spin; this._steer = steer; }
  setLamps() {}

  // o: 보이는 상태 { u, v, accLat, boost·whl(윌리), kicks·kkS(발차기), air, flip(공중 회전 각), down, dmg … }
  drive(o, dt) {
    const S = BIKE_LOOK, K = (r) => 1 - Math.exp(-dt * r), u = o ? o.wu ?? o.u ?? 0 : 0, vl = o ? o.v || 0 : 0, down = !!(o && (o.down || (o.dmg && o.dmg.dead))), air = !!(o && o.air);
    const px = this._px || (this._px = this.position.clone()), hop = px.distanceToSquared(this.position) > 64; px.copy(this.position);
    const z = this.position.y, vz = dt > 0 && this._z !== undefined && Math.abs(z - this._z) < 2 ? (z - this._z) / dt : 0; this._z = z; this._vz = (this._vz || 0) + (vz - (this._vz || 0)) * K(14);
    // 부딪히기 전 빠르기 (레이서가 그대로 튕겨 나감)
    const now = new V(-vl, 0, -u).applyQuaternion(_q.setFromAxisAngle(AY, this.rotation.y)); this._hist.push(now); if (this._hist.length > 9) this._hist.shift();
    if (hop) { this._hist.length = 0; this._hist.push(now); this.up = 1; this.fall = 0; this.yaw = this._yv = 0; this.down = false; this.flA = this.flM = 0; }
    if (down && !this.down) { // 쓰러짐: 누워 있던 쪽 (아니면 아무 쪽)으로
      this.side = Math.abs(this.lean) > 0.08 ? Math.sign(this.lean) : Math.random() < 0.5 ? 1 : -1; this._yv = (hop ? 0 : 1) * -this.side * clamp(Math.hypot(u, vl) * 0.16 + 1, 1, 5); this.up = 0;
      this.rag = { side: this.side }; this._rag = true; // (RiderRag: 넘어지는 반대쪽으로 튕김)
    }
    if (!down && this.down) this.up = 1e-4; // 다시 세우기 시작
    this.down = down; if (!down && this.up < 1) this.up = Math.min(1, this.up + dt / S.getUp);
    const lieK = down ? 1 : this.up < 1 ? 1 - ease(0, 0.6, this.up) : 0;
    this.fall += (lieK - this.fall) * (down ? K(9) : 1); if (dt === 0) this.fall = lieK;
    if (down) { this.yaw += this._yv * dt; this._yv *= 1 - K(1.5); } else this.yaw = this.up < 1 ? this.yaw * (1 - K(9)) : 0;
    // 눕기: 옆으로 받는 힘만큼 안쪽으로 (드리프트는 조금 더), 윌리 땐 덜
    const dr = this.dp.update(o, dt, air || down || this.up < 1), want = down ? 0 : clamp(Math.atan((o ? o.accLat || 0 : 0) / 9.81) * S.lean, -S.leanMax, S.leanMax) * ease(1, 7, Math.abs(u)) * (air ? 0.3 : 1) + dr * 0.14;
    this.lean += (want - this.lean) * K(7);
    const whl = o && !down && this.up >= 1 ? (o.whl !== undefined ? o.whl : o.boost && u > 1) : false;
    this.wh += ((whl ? 1 : 0) - this.wh) * K(whl ? 8 : 6); const bob = this.wh * 0.03 * Math.sin((this._t = (this._t || 0) + dt) * 5.1);
    if (o && o.kicks !== undefined) { if (this._kn !== undefined && o.kicks > this._kn) { this.kickT = 0; this.kickS = o.kkS || 1; } this._kn = o.kicks; } this.kickT += dt;
    const pit = this.wh * (S.wheelie + bob) + (air ? clamp(this._vz * 0.07, -0.25, S.climb) : 0) + (o && o.rear ? o.rear : 0);
    // (v0.162 공중 윌리: 뒤로 한 바퀴) o.flip = 돈 각 (js/car.js). 끝나면(0) 가까운 쪽으로 마저 — 덜 돌고 내려앉아도 저절로 바로 섬. 처음과 끝은 천천히, 거꾸로일 때 빠르게
    //   (v0.163 여러 바퀴: 각이 2π를 넘어 이어짐 — 천천히 시작하고 끝나는 건 js/car.js가 이미 넣은 각) flM = 몸 가운데 축으로 넘어간 몫
    const F = S.flip, fw = o && !down ? o.flip || 0 : 0;
    if (fw > 0) this.flA = fw % (2 * Math.PI); else if (this.flA > 0) { this.flA = down ? 0 : this.flA > Math.PI ? this.flA + dt * F.rest : this.flA - dt * F.rest; if (this.flA >= 2 * Math.PI || this.flA <= 0) this.flA = 0; }
    this.flM = clamp((this.flM || 0) + (fw > 0 || this.flA > 0 ? dt : -dt) / F.in, 0, 1); if (down) this.flM = 0;
    const fp = this.flA / (2 * Math.PI), fa = this.flA, fm = this.flM * this.flM * (3 - 2 * this.flM); this.flK = Math.sin(Math.PI * fp) ** 2;
    // 윌리: 뒷바퀴 가운데를 축으로 → 눕기 → 가장 낮은 점이 땅에 닿게
    const T = this.tilt; T.quaternion.setFromEuler(_e.set(pit + fa, 0, this.lean * (1 - this.fall) + this.side * S.lie * this.fall)); if (this.yaw) T.quaternion.premultiply(_q.setFromAxisAngle(AY, this.yaw));
    const r = _w.set(...S.rear); T.position.copy(r).sub(_v.copy(r).applyQuaternion(T.quaternion)); T.position.x *= this.wh; T.position.z *= 1 - this.fall;
    let lo = 9; for (const p of HULL) lo = Math.min(lo, _v.copy(p).applyQuaternion(T.quaternion).y); T.position.y = -lo + 0.012;
    if (fm > 0) { _w.set(...F.c); _v.copy(_w).applyQuaternion(T.quaternion); _w.y += F.up * this.flK; T.position.lerp(_w.sub(_v), fm); } // (도는 동안은 몸 가운데를 축으로)
    // (필살기 '오토바이 날리기') 떠 있는 동안: 타던 것은 날아갔고, 새 오토바이가 뒤에서 달려와 밑의 길에 있음 (레이서만 위에)
    const ej = this.ej; ejectLook(o || NONE, ej); if (ej.on) { T.position.y += ej.y; T.position.z += ej.z; } this.mat.visible = !ej.away;
    { // 바퀴 밑 그늘: 뜨면 옅어지고, 누우면 그쪽으로 넓어짐
      const H = S.shade, hi = air ? 0 : 1; this._sh += (hi - this._sh) * (dt > 0 ? K(hi ? 16 : 9) : 1); const l = this.lean * (1 - this.fall) + this.side * 1.2 * this.fall, s = Math.sin(l);
      this.shade.visible = this._sh > 0.02 && !this.noShade; this.shade.material.opacity = H.k * this._sh; this.shade.position.set(-s * 0.36, 0.012, 0.0); this.shade.scale.set(H.w * (1 + Math.abs(s) * 0.9) * (2 - this._sh), 1, H.l * (1 - 0.18 * this.wh) * (2 - this._sh)); this.shade.position.z = 0.22 * this.wh; this.shade.rotation.y = this.yaw; if (ej.on) { this.shade.position.y += ej.y; this.shade.position.z += ej.z; if (ej.away) this.shade.visible = false; }
    }
    this._parts(); if (this._gw > 0 && dt > 0) this._gw--; const L = this.userData.look; this.guts.visible = !ej.away && (this._gw > 0 || ['door_l', 'door_r', 'hood'].some((n) => L.state[PART[n]] !== 0));
    if (this.rider) this._rider(o, dt, now, u);
    if (o && !down && this.dp.puff(dt)) { this.updateMatrixWorld(true); (L.slide || (L.slide = [])).push(new V(0, -0.3, 0).add(_w.set(...S.rear)).applyMatrix4(T.matrixWorld)); }
    if (down && Math.hypot(u, vl) > 3 && dt > 0 && Math.random() < dt * 26) { this.updateMatrixWorld(true); (L.slide || (L.slide = [])).push(new V(this.side * -0.25, 0.4, (Math.random() - 0.5) * 1.2).applyMatrix4(T.matrixWorld).setY(this.position.y + 0.05)); }
  }
  // 부품 뼈: 바퀴 돌림 · 핸들 · 덜렁거림
  _parts() {
    const K = this.kit, L = this.userData.look, B = this.bones, lt = L.t || 0, shake = Math.min(1, 0.2 + (L.kmh || 0) / 60), st = clamp(this._steer * 1.1, -0.45, 0.45) * (1 - this.fall) + this.side * 0.35 * this.fall, sq = _q2.setFromAxisAngle(STEER_AX, st), head = _w.set(...BIKE_LOOK.head).clone();
    K.names.forEach((n, i) => {
      const b = B[i], id = K.idOf[i], s = id >= 0 ? L.state[id] : 0, C = K.rest[i], w = SWING[n]; b.scale.setScalar(s === OFF ? 1e-4 : 1); b.position.copy(C); b.quaternion.identity();
      if (n === 'wheel_f' || n === 'wheel_r') b.quaternion.setFromAxisAngle(AX, -(this._spin * (n === 'wheel_r' ? 1 : 1.06)) % (2 * Math.PI)); // (바퀴 반지름 33cm · 31cm)
      else if (s === LOOSE && w) {
        const a = w.base + w.amp * shake * Math.sin(lt * w.f + L.phase + i) * (0.6 + 0.4 * Math.sin(lt * 5.3 + i)), bb = K.near.boxes[n], h = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z].map((q, k) => q * w.at[k]);
        b.quaternion.setFromAxisAngle(w.ax, a); b.position.set(-h[0], -h[1], -h[2]).applyQuaternion(b.quaternion); b.position.x += C.x + h[0]; b.position.y += C.y + h[1]; b.position.z += C.z + h[2];
      }
      if (ON_FORK[n]) { b.position.sub(head).applyQuaternion(sq).add(head); b.quaternion.premultiply(sq); }
    });
    this._sq = sq.clone();
  }

  // ---------- 레이서 ----------
  _rider(o, dt, vel, u) {
    const r = this.rider;
    if (this.down) { // 튕겨 나가 구름
      if (this._rag || !r.rag) { this._rag = false; if (!r.rag) r.rag = new RiderRag(r); r.rag.pull = 0.8; r.rag.drag = 1.1; r.rag.far = 11; r.rag.start(r, this, vel); r.rag.lift((o && o.hu || 0) * 0.85 - 2.4); }
      if (dt > 0) r.rag.step(this, dt); r.rag.pose(r, this);
      r.bones.forEach((b, i) => { r._sp[i].copy(b.position); r._sq[i].copy(b.quaternion); }); return;
    }
    this._sit(dt, o || {}, u); if (this.ej.k > 0) this._fly(this.ej, o); // (필살기: 떠 있는 자세)
    if (this.up < 1) { const k = ease(0.05, 1, this.up), a = Math.sin(Math.PI * k) * 0.7; r.bones.forEach((b, i) => { b.position.lerp(r._sp[i], 1 - k); b.position.y += a; b.quaternion.slerp(r._sq[i], 1 - k); }); } // 달려와 뛰어올라 탐
  }
  // 안장을 박차고 떠 있는 자세 (필살기): 두 팔을 벌리고 무릎을 당겼다가, 내려앉을 때 다리를 뻗어 안장을 찾음. e = { k 세기, q 뜬 동안의 몫 }
  _fly(e, o) {
    const r = this.rider, B = r.bones, t = (o && o.th) || 0, tk = Math.sin(Math.PI * clamp(e.q * 1.15, 0, 1)), dn = ease(0.62, 0.95, e.q), sw = Math.sin(t * 6.3), P = this._fp || (this._fp = B.map(() => new V())), R = this._fq || (this._fq = B.map(() => new Q())); B.forEach((b, i) => { P[i].copy(b.position); R[i].copy(b.quaternion); });
    const th = -(0.30 + 0.34 * tk - 0.12 * dn), hip = new V(0.02 * sw, 0.94, 0.34 + 0.05 * tk), K = new Q().setFromAxisAngle(AZ, 0.05 * sw), T = new V(), pole = new V(); r.torso(hip, K, th * 0.7, th * 0.9, th, th * 0.35, 0.10 + 0.25 * dn);
    for (const sd of [-1, 1]) {
      const q = sd < 0 ? 'l' : 'r', C = r.b['arm' + q].position; T.set(C.x + sd * (0.40 - 0.10 * dn), C.y + 0.12 * tk - 0.16 * dn + 0.03 * Math.sin(t * 5.1 + sd), C.z - 0.16 - 0.18 * dn); r.limb('arm' + q, 'fore' + q, 'hand' + q, T, pole.set(sd * 0.7, -0.8, 0.5), r.L.arm, r.L.fore); r.b['hand' + q].quaternion.copy(r.b['fore' + q].quaternion);
      T.set(sd * (0.17 + 0.09 * dn), hip.y - 0.52 - 0.26 * dn, hip.z + 0.12 - 0.05 * sd * tk); r.limb('leg' + q, 'shin' + q, 'foot' + q, T, pole.set(sd * 0.45, 0.35, -1), r.L.leg, r.L.shin); r.b['foot' + q].quaternion.setFromAxisAngle(AX, -0.55 * tk + 0.1);
    }
    if (e.k < 1) B.forEach((b, i) => { b.position.lerp(P[i], 1 - e.k); b.quaternion.slerp(R[i], 1 - e.k); });
  }
  // 타는 자세 (오토바이 좌표로 정한 뒤 눕기·윌리를 같이 입힘)
  _sit(dt, o, u = 0) {
    const r = this.rider, S = BIKE_LOOK, K = (a) => 1 - Math.exp(-dt * a), ch = o.cheer || 0, hb = o.inBrk || 0;
    this.tuck += ((ease(14, 45, Math.abs(u)) * (1 - 0.5 * Math.min(1, Math.abs(this.lean) * 1.6)) * (1 - this.wh) * (1 - 0.6 * hb)) - this.tuck) * K(4); this.hang += (clamp(this.lean / S.leanMax, -1, 1) - this.hang) * K(5);
    const kk = this.kickT < S.kick ? Math.sin(Math.PI * Math.pow(this.kickT / S.kick, 0.7)) : 0, ks = -this.kickS, t = this.tuck, hg = this.hang, wh = this.wh; // ks: 차는 쪽 x (왼쪽 = −)
    const th = -(0.82 + 0.36 * t + 0.1 * wh - 0.35 * ch), hip = new V(-0.17 * hg + 0.05 * -ks * kk, S.hip[1] - 0.02 * t, S.hip[2] + 0.1 * t - 0.05 * wh), B = new Q().setFromAxisAngle(AZ, 0.28 * hg + 0.16 * ks * kk);
    r.torso(hip, B, th * 0.72, th * 0.95, th * 1.12, th * 0.62, th * 0.1 + 0.02 - 0.2 * wh, clamp(this._steer * 0.6, -0.3, 0.3) + 0.12 * hg - ks * 0.5 * kk);
    const T = new V(), pole = new V(), head = new V(...S.head);
    for (const sd of [-1, 1]) {
      const q = sd < 0 ? 'l' : 'r', inn = Math.max(0, -sd * hg), k = sd === ks ? kk : 0;
      T.set(sd * S.grip[0], S.grip[1], S.grip[2]).sub(head).applyQuaternion(this._sq || _q2.identity()).add(head);
      if (sd < 0 && o.th > 0 && !this.ej.on) { const h = stickReach(o.th, HANDTO); if (h.k > 0) T.fromArray(h.p); } // (필살기: 왼손으로 시한폭탄을 연료통에 붙임)
      if (ch && sd > 0) { const C = r.b.chest.position; T.lerp(new V(C.x + 0.34 + 0.1 * Math.sin((this._t || 0) * 8), C.y + 0.78, C.z - 0.1), ch); }
      r.limb('arm' + q, 'fore' + q, 'hand' + q, T, pole.set(sd * 1, -0.75, 0.35), r.L.arm, r.L.fore); r.b['hand' + q].quaternion.copy(r.b['fore' + q].quaternion);
      T.set(sd * (S.peg[0] + 0.02), S.peg[1], S.peg[2]); if (k) T.lerp(_v.set(sd * 0.98, 0.62, 0.08), k);
      r.limb('leg' + q, 'shin' + q, 'foot' + q, T, pole.set(sd * (0.38 + 0.9 * inn), 0.5 - 0.2 * inn, -1), r.L.leg, r.L.shin);
      r.b['foot' + q].quaternion.copy(B).multiply(_q.setFromAxisAngle(AX, -0.45 * (1 - k))).multiply(_q2.clone().setFromAxisAngle(AZ, sd * 0.9 * k));
    }
    const M = this.tilt; for (const b of r.bones) { b.position.applyQuaternion(M.quaternion).add(M.position); b.quaternion.premultiply(M.quaternion); }
  }
}
