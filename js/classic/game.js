// 클래식 게임 속 (v0.080 사용자 결정: "딴건 다 스포츠카랑 같고 부스트만 로봇으로 변하기로" — 변신 1.5초, 로봇은 뛰어서 달림,
//   AI도 대마다 반반, 자리마다 다른 색, 부서지면 부품도 떨어짐). 물리·소리·손상 규칙은 스포츠카 그대로, 모습만 다름
// 모양: tools/tripo-game.mjs가 만든 가까운·먼 GLB (부품 텍스처는 아틀라스 한 장) → 부품마다 뼈 하나로 묶어 재질 종류마다 한 번씩 그림
// 차 한 대 = THREE.LOD (스포츠카 CarLOD처럼 scene.js가 자리·방향·바퀴·색·등을 넣음) + drive()로 변신·부서짐
import * as THREE from 'three';
import { loadGLB, partsOf } from './tripo.js';
import { once } from '../assets.js';
import { CLASSIC, tagParts, classicMaterial, makeTransform } from './classic.js';
import { PART, PARTS } from '../carmodel/partlist.js';
import { RULES, LOOSE, OFF } from '../damage.js';
import { VERSION } from '../version.js';
import { Dance } from './dance.js';
import { DriftPose } from '../driftpose.js';
import { ThrowPose, poseMix } from '../ult/throwpose.js'; // (필살기 '던지기')
import { fixLamps } from './lampfix.js';
import { buildGuts } from './guts.js';
import { buildArm } from './armshape.js'; // (v0.245 '로봇 팔')

export const GAME = {
  urls: ['assets/classic/game-car.glb', 'assets/classic/game-car-far.glb', 'assets/classic/game-robot.glb', 'assets/classic/game-robot-far.glb', 'assets/classic/robot-run.glb'],
  // 달리기 빠르기 배율 [가장 느리게, 가장 빠르게, 제 속도보다 빠를 때 늘어나는 정도] — 제 속도(시속 약 48km, 1초에 3.2걸음)까지는 속도대로,
  //   그보다 빠르면 1 + c·ln(속도 ÷ 제 속도)로 아주 조금만 (v0.083 사용자 "달릴 때 다리 너무 빨라서 부자연스러워": 예전엔 3배까지 — 1초에 9.6걸음).
  //   대신 빠를수록 보폭을 크게(stride: 다리·팔 흔들기를 가장 빠를 때 이만큼 더 — 제 속도의 strideK배에서 가장 크게), 발은 미끄러짐
  run: [0.5, 1.2, 0.12],
  stride: 0.3, strideK: 4,
  legOut: 0.25, // 달리기 다리 벌림 (rad, 엉덩이에서 바깥으로 약 14°) — 사용자 "달리기에 다리 겹치는 거": 믹사모 달리기는 발이 한 줄로 떨어져 두꺼운 로봇 다리가 서로 겹침
  lean: [0.012, 0.2], // 로봇이 도는 쪽으로 기울기 (옆 가속도 1m/s²마다 rad, 최대)
  morph: 1.2, // 변신 시간 (초) — 필살기가 켜져 있는 동안 로봇 쪽으로, 꺼지면 같은 빠르기로 되돌아옴 (1.5였음 · v0.248 컷신에 맞춰 조금 빠르게)
  quick: 0.44, // 필살기로 뛰어드는 동안의 변신 시간 (초)
  back: 0.083, // 모델을 이만큼 뒤로: 뒷바퀴 축이 물리(스포츠카) 뒷바퀴 자리(가운데에서 1.4m 뒤)에 오게
  idle: [0.8, 3, 0.35], // (v0.093 사용자 "로봇 상태에서 가만히 있으면 멈추게") 초속 idle[0]m 밑이면 똑바로 서고 idle[1]m부터 달리기, 바뀌는 데 idle[2]초쯤
  farPx: 90, // 차 길이가 화면에서 이만큼(픽셀) 밑으로 작아지면 먼 모양
};
// (v0.083) 보폭을 키우는 뼈: 넓적다리·무릎·위팔·아래팔
const SWING_JOINTS = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].map((n) => 'mixamorig' + n);
// 달리기 한 바퀴의 평균 자세 (뼈마다 지역 돌림, 반구를 맞춰 더한 뒤 정규화)
function meanPose(mixer, dur, joints, n = 24) {
  const sum = joints.map(() => new THREE.Vector4());
  for (let i = 0; i < n; i++) {
    mixer.setTime((i / n) * dur);
    joints.forEach((J, j) => {
      const q = J.quaternion, a = sum[j], sg = i > 0 && a.x * q.x + a.y * q.y + a.z * q.z + a.w * q.w < 0 ? -1 : 1;
      a.x += sg * q.x; a.y += sg * q.y; a.z += sg * q.z; a.w += sg * q.w;
    });
  }
  return sum.map((a) => new THREE.Quaternion(a.x, a.y, a.z, a.w).normalize());
}
// q를 평균 m에서 벗어난 돌림 각의 f배로 (q = m · d → m · d^f)
const _d = new THREE.Quaternion();
function amplify(q, m, f) {
  _d.copy(m).invert().multiply(q);
  if (_d.w < 0) _d.set(-_d.x, -_d.y, -_d.z, -_d.w);
  const s = Math.sqrt(Math.max(0, 1 - _d.w * _d.w));
  if (s < 1e-6) return;
  const h = Math.acos(Math.min(1, _d.w)) * f, r = Math.sin(h) / s;
  _d.set(_d.x * r, _d.y * r, _d.z * r, Math.cos(h));
  q.copy(m).multiply(_d);
}

// 손상 부품(스포츠카 부품 이름) → 클래식 차 부품 번호 (트리포 부품, 트리포 x > 0 = 왼쪽). 스포츠카에만 있는 것(리어 윙)은 비움
const DMG_PARTS = {
  bumperF: [23, 25, 46, 54, 52, 58, 61, 43, 78, 79], splitter: [36, 31], hood: [1],
  head_l: [35], head_r: [53], mirror_l: [20], mirror_r: [19],
  door_l: [10], win_l: [48], door_r: [24, 59], win_r: [41],
  skirt_l: [30], skirt_r: [33], bumperR: [7, 64], diffuser: [28], trunk: [21], wing: [],
  tail_l: [62, 82], tail_r: [51, 83],
  wheel_fl: [70, 71], wheel_fr: [72, 73], wheel_rl: [74, 75], wheel_rr: [76, 77], // (v0.084 새 바퀴)
};
// 덜렁 (스포츠카 SWING과 같은 값): 경첩 축(게임 좌표 x 앞·y 위·z 오른쪽)·경첩 자리(부품 상자의 어느 끝)·벌어짐
const SWING = {
  hood: { ax: 'z', at: [-0.5, 0.5, 0], base: 0.07, lift: 0.2, amp: 0.05, f: 9 }, // 경첩이 앞유리 쪽: 앞이 들림
  trunk: { ax: 'z', at: [0.5, 0.5, 0], base: -0.1, lift: -0.12, amp: 0.05, f: 8 },
  door_l: { ax: 'y', at: [0.5, 0, 0], base: -0.16, lift: 0.1, amp: 0.06, f: 6 }, // 앞 경첩: 빠르면 바람이 도로 닫음
  door_r: { ax: 'y', at: [0.5, 0, 0], base: 0.16, lift: -0.1, amp: 0.06, f: 6 },
  bumperF: { ax: 'x', at: [0, 0, 0], base: 0.07, amp: 0.025, f: 11, drop: 0.035, side: true },
  bumperR: { ax: 'x', at: [0, 0, 0], base: 0.07, amp: 0.025, f: 10, drop: 0.035, side: true },
  splitter: { ax: 'z', at: [0, 0, 0], base: 0.035, amp: 0.02, f: 15, drop: 0.035 },
  diffuser: { ax: 'z', at: [0, 0, 0], base: -0.05, amp: 0.02, f: 14, drop: 0.03 },
  skirt_l: { ax: 'x', at: [0, 0, 0], base: 0.03, amp: 0.015, f: 12, drop: 0.04 },
  skirt_r: { ax: 'x', at: [0, 0, 0], base: -0.03, amp: 0.015, f: 12, drop: 0.04 },
};
const LOOK_IDS = [...new Set([...RULES.map((r) => r.id), ...RULES.flatMap((r) => r.with)])];
const CAR_KINDS = ['paint', 'plain', 'trim', 'wheel', 'tire', 'head', 'tail'], ROBOT_KINDS = ['armor', 'rtire'];
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 2, -0.5), 6.5); // 차·변신·로봇을 다 감쌈 (그릴지 판단)
const STAND = new THREE.Quaternion();
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth01 = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };

// ---------- 모든 클래식이 같이 쓰는 것 (한 번만 불러옴) ----------
export const loadClassicKit = once(() => buildKit());

// 부품들을 뼈 하나씩에 묶은 그물 하나 (재질 종류마다 묶음). rig: 클래식 좌표 → 차 모양 좌표 (뼈 쉰 자세와 같은 자리)
function bake(lod, recs, kinds, kindOf, rig, debris = null) {
  const idx = new Map(recs.map((p, i) => [p.name, i]));
  const by = kinds.map(() => []);
  for (const p of lod.parts) { const i = idx.get(p.name); if (i !== undefined) by[kinds.indexOf(kindOf(recs[i]))].push([p, i]); }
  let nv = 0, ni = 0;
  for (const list of by) for (const [p] of list) { const g = p.mesh.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), index = new Uint32Array(ni);
  const geo = new THREE.BufferGeometry(), M = new THREE.Matrix4(), MC = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3();
  let ov = 0, oi = 0;
  by.forEach((list, k) => {
    const i0 = oi;
    for (const [p, bi] of list) {
      const g = p.mesh.geometry, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, n = P.count, base = ov;
      MC.makeTranslation(p.pivot.position.x, p.pivot.position.y, p.pivot.position.z).multiply(p.mesh.matrix); // 클래식 좌표
      M.multiplyMatrices(rig, MC); N3.getNormalMatrix(M);
      for (let j = 0; j < n; j++, ov++) {
        v.fromBufferAttribute(P, j).applyMatrix4(M); pos.set([v.x, v.y, v.z], ov * 3);
        v.fromBufferAttribute(Nn, j).applyMatrix3(N3).normalize(); nor.set([v.x, v.y, v.z], ov * 3);
        uv[ov * 2] = U.getX(j); uv[ov * 2 + 1] = U.getY(j);
        si[ov * 4] = bi; sw[ov * 4] = 1;
      }
      const I = g.index;
      for (let j = 0, m = I ? I.count : n; j < m; j++) index[oi++] = base + (I ? I.getX(j) : j);
      if (debris) debris[bi] = { geo: p.mesh.geometry, m: MC.clone() }; // 떨어지는 조각: 클래식 좌표 그대로 (뼈 쉰 자세 = 부품 가운데)
    }
    if (oi > i0) geo.addGroup(i0, oi - i0, k);
  });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.boundingSphere = SPHERE.clone();
  return geo;
}

async function buildKit() {
  const [cn, cf, rn, rf, rr] = await Promise.all(GAME.urls.map((u) => loadGLB(`${u}?v=${VERSION}`)));
  const car = partsOf(cn, { length: CLASSIC.carLength }), robot = partsOf(rn, { height: CLASSIC.robotHeight });
  const carF = partsOf(cf, null, car.base), robotF = partsOf(rf, null, robot.base);
  fixLamps(car); fixLamps(carF); // (v0.161 앞등에 묻은 차 색)
  tagParts(car, robot);
  { const M = rr.scene.userData.classicRig.map; for (const p of robot.parts) { const n = M[p.name] || ''; p.seat = /ForeArm/.test(n) ? 4.05 : /Hand/.test(n) ? 4.3 : /Shoulder|Arm/.test(n) ? 3.75 : /Head|Neck/.test(n) ? 4.6 : undefined; } } // (v0.248 팔은 어깨부터 손끝으로 — 예전엔 높이만 보고 짜서, 몸통이 다 올라오기 전에 팔이 공중에 먼저 떠 있었음)
  const carRest = car.parts.map((p) => p.c.clone()), robotRest = robot.parts.map((p) => p.c.clone()); // (변신 셈이 로봇 자리를 옮기기 전)
  const tf = makeTransform(car, robot);
  const rig = new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0, 0, GAME.back)); // 클래식(앞 +x·오른쪽 +z) → 차 모양(앞 −z·오른쪽 +x)
  const carMap = car.parts[0].mesh.material.map, robotMap = robot.parts[0].mesh.material.map; // (아틀라스: 먼 모양도 이걸로 — 밉맵이 알아서 흐리게)
  const debris = [];
  const kit = {
    tf, rig, debris, guts: buildGuts(GAME.back), // (v0.130 부품이 떨어지면 보이는 속)
    car: { parts: car.parts, rest: carRest, kinds: CAR_KINDS, map: carMap, near: bake(car, car.parts, CAR_KINDS, (p) => p.mat, rig, debris), far: bake(carF, car.parts, CAR_KINDS, (p) => p.mat, rig) },
    robot: { parts: robot.parts, rest: robotRest, kinds: ROBOT_KINDS, map: robotMap, near: bake(robot, robot.parts, ROBOT_KINDS, (p) => (p.mat === 'tire' ? 'rtire' : 'armor'), rig), far: bake(robotF, robot.parts, ROBOT_KINDS, (p) => (p.mat === 'tire' ? 'rtire' : 'armor'), rig) },
    mats: Object.fromEntries(['plain', 'trim', 'wheel', 'tire', 'head', 'tail'].map((k) => [k, classicMaterial(k, carMap)])),
    dmg: {}, // 손상 부품 번호 → 차 부품 차례들
  };
  kit.mats.rtire = classicMaterial('rtire', robotMap);
  const at = new Map(car.parts.map((p, i) => [p.n, i]));
  for (const [name, list] of Object.entries(DMG_PARTS)) kit.dmg[PART[name]] = list.map((n) => at.get(n)).filter((i) => i !== undefined);
  // 경첩 (클래식 좌표): 그 부품들 상자의 at 끝
  kit.hinge = {};
  for (const [name, S] of Object.entries(SWING)) {
    const ids = kit.dmg[PART[name]];
    if (!ids || !ids.length) continue;
    const b = new THREE.Box3();
    for (const i of ids) { const p = car.parts[i]; b.expandByPoint(p.c.clone().addScaledVector(p.size, -0.5)); b.expandByPoint(p.c.clone().addScaledVector(p.size, 0.5)); }
    const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    kit.hinge[name] = new THREE.Vector3(c.x + S.at[0] * s.x, c.y + S.at[1] * s.y, c.z + S.at[2] * s.z);
  }
  // 로봇 달리기 (사용자가 트리포에서 리깅 — tools/tripo-rig.mjs): 부품마다 붙는 뼈, 뼈의 쉰 자세 (게임 로봇 좌표)
  const RG = rr.scene.userData.classicRig, s = RG.fit.s, t = RG.fit.t;
  const A = robot.base.clone().multiply(new THREE.Matrix4().makeScale(1 / s[0], 1 / s[1], 1 / s[2])).multiply(new THREE.Matrix4().makeTranslation(-t[0], -t[1], -t[2])); // 리깅 좌표 → 게임 로봇 좌표
  const qG = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(robot.base));
  rr.scene.updateMatrixWorld(true);
  const jn = robot.parts.map((p) => THREE.PropertyBinding.sanitizeNodeName(RG.map[p.name] || 'mixamorig:Hips'));
  const p0 = [], q0i = [], _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  for (const name of jn) { rr.scene.getObjectByName(name).matrixWorld.decompose(_p, _q, _s); p0.push(_p.clone().applyMatrix4(A)); q0i.push(_q.clone().invert()); }
  const scale = new THREE.Vector3().setFromMatrixColumn(A, 0).length();
  const feet = ['mixamorigLeftToeBase', 'mixamorigRightToeBase'];
  kit.run = { scene: rr.scene, clip: rr.animations[0], A, qG, qGi: qG.clone().invert(), jn, p0, q0i, v0: (RG.stride * scale) / RG.dur, feet, footRest: feet.map((n) => _p.setFromMatrixPosition(rr.scene.getObjectByName(n).matrixWorld).applyMatrix4(A).y) };
  kit.arm = buildArm(kit); kit.roof = [at.get(12), at.get(63)]; // (v0.245 '로봇 팔': 팔의 그물 · 뒤로 밀리는 지붕 판과 안테나)
  // 등 (모든 클래식이 같이): 주간등·미등은 늘 조금, 해 지면 밝게
  kit.setLamps = (a) => { kit.mats.head.emissiveIntensity = 0.5 + 1.6 * a; kit.mats.tail.emissiveIntensity = 0.7 + 1.8 * a; };
  kit.setLamps(0);
  return kit;
}

// 조각 그물: 압축된 점(정수)을 풀어 클래식 좌표 실수로
function floatGeo(src, M) {
  const P = src.attributes.position, Nn = src.attributes.normal, U = src.attributes.uv, n = P.count, N3 = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3();
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) {
    v.fromBufferAttribute(P, j).applyMatrix4(M); pos.set([v.x, v.y, v.z], j * 3);
    v.fromBufferAttribute(Nn, j).applyMatrix3(N3).normalize(); nor.set([v.x, v.y, v.z], j * 3);
    uv[j * 2] = U.getX(j); uv[j * 2 + 1] = U.getY(j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(src.index ? Array.from(src.index.array) : null);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// ---------- 부서진 모습 (scene.js·wreck.js가 DamageLook처럼 씀) ----------
class ClassicLook {
  constructor(car) {
    this.car = car;
    this.state = new Uint8Array(PARTS.length);
    this.color = [1, 1, 1]; // 부스러기 색 (차 색)
    this.side = 1;
    this.phase = Math.random() * 10;
    // 배기구 (차 모양 좌표: 오른쪽 x·위 y·뒤 z — 오른쪽 하나) · 후미등 빛 꼬리 (안쪽 끝 ~ 바깥 끝)
    this.exPt = [0.293, 0.234, 1.995];
    this.trailLamp = { x: [0.42, 0.86], z: [2.24, 2.12], y: 0.9, end: [0.55, 0.12], k: 0.5 };
    this.steps = []; // 로봇 발 디딤 (화면 좌표 — wreck.js가 먼지를 내고 비움)
    this.reset();
  }
  get noFx() { return this.car.k > 0.05; } // 변신 중·로봇: 배기 불꽃·빛 꼬리 없음
  reset() { this.state.fill(0); this.ver = -1; this.fire = 0; this.boomT = -1e9; this.flatT = 0; this.car._dirty = true; } // (다음 프레임에 모든 부품을 제자리로)
  sync(dmg) {
    if (dmg.ver === this.ver) return;
    this.ver = dmg.ver;
    for (const id of LOOK_IDS) this.state[id] = dmg.parts[id];
    let sx = 0;
    for (const d of dmg.dents) sx += d.x * d.d;
    this.side = sx < 0 ? -1 : 1;
  }
  animate(dt, kmh, t) { this.kmh = kmh; this.t = t; } // (덜렁이는 모습은 drive()에서 — 변신 자세 위에 얹음)
  // 그 손상 부품 자리 (화면 좌표 — 부스러기가 튀는 곳)
  partAt(id) {
    const ids = this.car.kit.dmg[id], out = new THREE.Vector3();
    this.car.updateMatrixWorld(true);
    return ids && ids.length ? out.setFromMatrixPosition(this.car.carBones[ids[0]].matrixWorld) : this.car.getWorldPosition(out);
  }
  // 떨어짐: 그 부품들을 한 조각으로 (wreck.js Debris)
  detach(debris, id, vel, scene) {
    const kit = this.car.kit, ids = kit.dmg[id];
    if (!ids || !ids.length) return;
    const meshes = [];
    for (const i of ids) {
      const d = kit.debris[i];
      if (!d) continue;
      const g = d.cut || (d.cut = floatGeo(d.geo, d.m)); // (클래식 좌표로 한 번만)
      meshes.push({ geo: g, mat: this.car.matOf(i) });
    }
    if (!meshes.length) return;
    const bone = this.car.carBones[ids[0]];
    this.car.updateMatrixWorld(true);
    debris.add(meshes, kit.car.rest[ids[0]], bone.matrixWorld, this.car.getWorldPosition(new THREE.Vector3()), false, vel, scene); // (바퀴도 그냥 조각처럼 — 구르는 셈은 스포츠카 바퀴 축(x)에 맞춰져 있어서)
  }
}

// 로봇의 눈 (v0.245): 눈썹판 밑 어두운 틈에 가늘게. at: [옆, 앞, 윗선, 아랫선] m (클래식 좌표, 왼쪽은 뒤집음) — 얼굴 겉면을 재서 그보다 조금 앞
const EYE = { part: 16, on: 0.78, col: [1.5, 1.85, 2.3], at: [[0.034, 0.326, 4.2555, 4.2465], [0.055, 0.315, 4.2645, 4.25], [0.075, 0.29, 4.273, 4.2535], [0.095, 0.256, 4.2815, 4.258], [0.112, 0.234, 4.2885, 4.2635], [0.124, 0.223, 4.292, 4.281]] };
function eyeGeo(kit) { const c = kit.robot.rest[EYE.part], P = [], I = []; for (const s of [1, -1]) EYE.at.forEach(([z, x, a, b], i) => { const n = P.length / 3; P.push(x - c.x, a - c.y, z * s - c.z, x - c.x, b - c.y, z * s - c.z); if (i) I.push(n - 2, n - 1, n, n, n - 1, n + 1); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }

// ---------- 차 한 대 ----------
export class ClassicCar extends THREE.LOD {
  constructor(kit) {
    super();
    this.classic = true;
    this.kit = kit;
    this.rotation.order = 'YXZ'; // 방향(yaw) 다음 앞뒤 기울기(pitch) — CarLOD와 같게
    const rig = new THREE.Group();
    rig.rotation.y = Math.PI / 2; rig.position.z = GAME.back;
    this.add(rig);
    this.rig = rig;
    const bones = (rest) => rest.map((c) => { const b = new THREE.Bone(); b.position.copy(c); rig.add(b); return b; });
    this.carBones = bones(kit.car.rest);
    this.robotBones = bones(kit.robot.rest);
    this.updateMatrixWorld(true);
    const cs = new THREE.Skeleton(this.carBones), rs = new THREE.Skeleton(this.robotBones);
    this.tint = new THREE.Color(1, 1, 1);
    this.paint = classicMaterial('paint', kit.car.map, this.tint);
    this.armor = classicMaterial('armor', kit.robot.map, this.tint);
    this.carMats = CAR_KINDS.map((k) => (k === 'paint' ? this.paint : kit.mats[k]));
    const robotMats = ROBOT_KINDS.map((k) => (k === 'armor' ? this.armor : kit.mats[k]));
    const sm = (geo, mats, sk) => { const m = new THREE.SkinnedMesh(geo, mats); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = SPHERE.clone(); return m; };
    this.carMesh = [sm(kit.car.near, this.carMats, cs), sm(kit.car.far, this.carMats, cs)];
    this.robotMesh = [sm(kit.robot.near, robotMats, rs), sm(kit.robot.far, robotMats, rs)];
    const L0 = new THREE.Group(), L1 = new THREE.Group();
    L0.add(this.carMesh[0], this.robotMesh[0]); L1.add(this.carMesh[1], this.robotMesh[1]);
    this.addLevel(L0, 0, 0.06); this.addLevel(L1, 60, 0.06);
    this.guts = new THREE.Mesh(kit.guts.geo, kit.guts.mat); this.guts.receiveShadow = true; this._gw = 4; // (처음 몇 장은 그려서 셰이더를 미리 — 온전한 차는 껍데기에 가려 안 보임)
    this.add(this.guts);
    this.eyes = new THREE.Mesh(kit.eyeGeo || (kit.eyeGeo = eyeGeo(kit)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); this.eyeT = 0; rig.add(this.eyes); // (v0.245 로봇의 눈: 다 일어서면 켜짐)
    this.models = [this]; // (wreck.car가 받는 '모양' 자리 — 조각은 look.detach가 만듦)
    this.userData.look = new ClassicLook(this);
    // 달리기: 뼈 묶음을 차마다 하나씩 (장면엔 안 넣고 움직임만 셈)
    const R = kit.run;
    this.rigRoot = R.scene.clone(true);
    this.mixer = new THREE.AnimationMixer(this.rigRoot);
    this.mixer.clipAction(R.clip).play();
    this.joints = R.jn.map((n) => this.rigRoot.getObjectByName(n));
    this.upLegs = ['mixamorigLeftUpLeg', 'mixamorigRightUpLeg'].map((n) => this.rigRoot.getObjectByName(n)).filter(Boolean);
    // (v0.083) 보폭 크게: 이 뼈들은 달리기 한 바퀴 평균 자세에서 벗어난 만큼을 더 크게 (평균은 키트에 한 번만 셈)
    this.swing = SWING_JOINTS.map((n) => this.rigRoot.getObjectByName(n)).filter(Boolean);
    if (!R.mean) R.mean = meanPose(this.mixer, R.clip.duration, this.swing);
    this.mixer.setTime(0);
    this.feet = R.feet.map((n) => ({ J: this.rigRoot.getObjectByName(n), min: Infinity, on: false, y: 0 })).filter((f) => f.J);
    this.steps = []; // 발 디딤 (클래식 좌표 + 로봇 자리) → drive()가 화면 좌표로 바꿔 look.steps에
    this._lean = 0; this._mv = 0; // (_mv: 0 서 있음 ~ 1 달리기)
    this.pose = { pos: kit.robot.parts.map(() => new THREE.Vector3()), quat: kit.robot.parts.map(() => new THREE.Quaternion()) };
    this.k = 0; // 변신 0 차 ~ 1 로봇
    this._drv = { spin: 0, steer: 0 };
    this._dirty = true;
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._v = new THREE.Vector3();
    this.drive(null, 0, 0);
  }
  matOf(i) { return this.carMats[CAR_KINDS.indexOf(this.kit.car.parts[i].mat)]; }
  setLodK(k) { this.levels[1].distance = (k * CLASSIC.carLength) / GAME.farPx; } // (scene.js _lodK: 1m가 1m 거리에서 몇 픽셀)
  setDistances() {} // (CarLOD와 같은 자리 — 거리는 setLodK로)
  // (필살기) 지금 자세의 발 가운데 (화면 좌표). i: 0 왼발 · 1 오른발
  footAt(i, out) { this.updateWorldMatrix(true, false); this.rig.updateWorldMatrix(false, false); out.setFromMatrixPosition(this.feet[i].J.matrixWorld).applyMatrix4(this.kit.run.A); out.x += this.kit.tf.robotX; out.y = Math.max(0, out.y - 0.15); return out.applyMatrix4(this.rig.matrixWorld); }
  // (v0.248 컷신) 머리 가운데 (화면 좌표)
  headAt(out) { this.updateWorldMatrix(true, false); this.rig.updateWorldMatrix(false, false); return out.copy(this.robotBones[EYE.part].position).applyMatrix4(this.rig.matrixWorld); }
  setLivery(lv) { this.tint.set(lv.base || '#ffffff'); this.userData.look.color = this.tint.toArray(); }
  setWheels(spin, steer = 0) { this._drv.spin = spin; this._drv.steer = steer; }
  setLamps(a) { this.kit.setLamps(a); }

  // (v0.245 '로봇 팔') 지붕이 살짝 들렸다가 뒷유리 위로 밀려 열림. k 0 닫힘 ~ 1 열림
  openRoof(k) {
    this.roofK = k; const c0 = this.kit.car.rest[this.kit.roof[0]], q = this._q.setFromAxisAngle(AX.z, 0.34 * k), up = 0.05 * Math.sin(Math.PI * Math.min(1, k * 1.6)); for (const i of this.kit.roof) { const b = this.carBones[i]; if (!b) continue; b.position.copy(this.kit.car.rest[i]).sub(c0).applyQuaternion(q).add(c0); b.position.x -= 1.0 * k; b.position.y += 0.02 * k + up; b.quaternion.copy(q); }
    this.guts.visible = k > 0 || this.guts.visible;
  }

  // 매 프레임 (자리·방향·바퀴를 넣은 뒤): o.robot(v0.081 변신 게이지로 켠 로봇) 쪽으로 변신, 부서진 부품, 로봇이면 똑바로 섬
  drive(o, dt, time) {
    const kit = this.kit, want = o && o.robot ? 1 : 0;
    const mt = o && o.th > 0 && want ? GAME.quick : GAME.morph; this.k += Math.max(-dt / mt, Math.min(dt / mt, want - this.k));
    const t = this.k;
    const run = t > 0.1 ? this._run(o, dt) : null; // (로봇이 일어나기 시작할 때부터 달림)
    if (t > 0 || this._dirty) { kit.tf.apply(t, time, this.carBones, this.robotBones, this._drv, run); this._dirty = t > 0; }
    else { // 차: 바퀴만 (굴림 + 앞바퀴 조향)
      const q = this._q, q2 = this._q2;
      kit.car.parts.forEach((p, i) => {
        if (p.kind !== 'wheel') return;
        q.setFromAxisAngle(AX.z, -this._drv.spin);
        if (p.c.x > 0 && this._drv.steer) q.premultiply(q2.setFromAxisAngle(AX.y, this._drv.steer));
        this.carBones[i].quaternion.copy(q);
      });
    }
    this._damage(t);
    const rk = kit.tf.robotK(t);
    this.rig.position.z = GAME.back + kit.tf.robotX * rk; // 로봇은 차 자리(가운데)에 섬
    this.rotation.x *= 1 - rk; this.rotation.z *= 1 - rk; // 로봇은 차가 기울어도 똑바로
    const lean = o ? Math.max(-GAME.lean[1], Math.min(GAME.lean[1], (o.accLat || 0) * GAME.lean[0])) : 0; // 도는 쪽으로 몸을 기울임 (달리는 사람처럼)
    this._lean += (lean - this._lean) * (1 - Math.exp(-dt * 5));
    this.rotation.z += this._lean * rk * (1 - Math.abs(this.dp ? this.dp.k : 0)); // (드리프트 자세는 몸이 따로 기욺)
    // 발 디딤 → 화면 좌표 (wreck.js가 먼지를 냄)
    const L = this.userData.look;
    if (this.steps.length) {
      if (t > 0.9) { this.updateMatrixWorld(true); for (const p of this.steps) if (L.steps.length < 4) L.steps.push(p.applyMatrix4(this.rig.matrixWorld)); }
      this.steps.length = 0;
    }
    if (this.slideAt && this.slideAt.length) { if (t > 0.9) { this.updateMatrixWorld(true); for (const p of this.slideAt) (L.slide || (L.slide = [])).push(p.setX(p.x + kit.tf.robotX).applyMatrix4(this.rig.matrixWorld)); } this.slideAt.length = 0; }
    const robotOn = t > 0.02, carOn = t < 0.995;
    for (const m of this.robotMesh) m.visible = robotOn;
    for (const m of this.carMesh) m.visible = carOn;
    this.eyeT = t > EYE.on ? this.eyeT + dt : 0; const ey = this.eyes, hb = this.robotBones[EYE.part]; ey.visible = this._gw > 0 || t > EYE.on; if (ey.visible) { ey.position.copy(hb.position); ey.quaternion.copy(hb.quaternion); ey.scale.setScalar(t > EYE.on ? hb.scale.x : 0); const e = this.eyeT, b = e < 0.05 ? 0 : e < 0.11 ? 1 : e < 0.17 ? 0.15 : 1 + 1.4 * Math.exp(-(e - 0.17) * 5); ey.material.color.setRGB(EYE.col[0] * b, EYE.col[1] * b, EYE.col[2] * b); }
    if (this._gw > 0 && dt > 0) this._gw--;
    this.guts.visible = t === 0 && (this._gw > 0 || this.roofK > 0 || LOOK_IDS.some((id) => L.state[id] !== 0));
  }

  // 달리기 한 순간: 속도에 맞춰 돌린 뒤, 부품마다 붙은 뼈가 쉰 자세에서 움직인 만큼 부품도 (통째로)
  _run(o, dt) {
    const R = this.kit.run, sp = o ? Math.hypot(o.wu ?? o.u ?? 0, o.v || 0) : 0, k = sp / R.v0, G = GAME.run, I = GAME.idle;
    const go = clamp01((sp - I[0]) / (I[1] - I[0]));
    this._mv += (go - this._mv) * (1 - Math.exp((-dt * 3) / I[2]));
    if (Math.abs(go - this._mv) < 0.003) this._mv = go;
    let mv = this._mv * this._mv * (3 - 2 * this._mv); const ut = o && o.dance == null && !(o.th > 0) ? o.ut || 0 : 0; if (ut > 0.62 && ut < 1.9) mv *= 1 - 0.8 * smooth01((ut - 0.62) / 0.3) * (1 - smooth01((ut - 1.45) / 0.45)); // (v0.248 막 일어선 로봇은 내려앉은 채 미끄러지다가 달리기 시작함 — 휘젓는 팔이 얼굴을 안 가리게)
    const dn = o && o.dance != null ? o.dance : null; // (v0.115 시상대) 춤추기 시작한 뒤 초 — 달리기 대신 춤 자세
    if (dn !== null) {
      if (!this.dance) this.dance = new Dance(R.scene, this.rigRoot);
      if (!this._dn) { this._dn = true; this._dk = 0; this.dance.save(); }
      this._dk = Math.min(1, this._dk + dt / 0.4); mv = this._dk * this._dk * (3 - 2 * this._dk);
      this.dance.pose(dn);
    } else if (this._dn) { this._dn = false; this.dance.restore(); }
    if (dn === null) this.mixer.update(dt * Math.min(1, this._mv * 2) * (k < 1 ? Math.max(G[0], k) : Math.min(G[1], 1 + G[2] * Math.log(k))));
    // 보폭: 제 속도부터 strideK배까지 점점 크게 (평균 자세에서 벗어난 돌림 각을 f배)
    const f = 1 + GAME.stride * Math.min(1, Math.max(0, (k - 1) / (GAME.strideK - 1)));
    if (f > 1.001 && dn === null) this.swing.forEach((J, j) => amplify(J.quaternion, R.mean[j], f));
    this.rigRoot.updateMatrixWorld(true);
    // 다리 벌림: 엉덩이에서 앞(리깅 +z) 축으로 바깥쪽으로 (왼다리·오른다리 반대로) → 발이 한 줄로 안 모여 다리가 안 겹침
    const hip = this._v2 || (this._v2 = new THREE.Vector3()), pq = this._q3 || (this._q3 = new THREE.Quaternion()), ax = this._ax || (this._ax = new THREE.Vector3());
    if (dn === null) for (const L of this.upLegs) {
      L.getWorldPosition(hip); const side = Math.sign(hip.x - L.parent.getWorldPosition(this._v).x) || 1;
      ax.set(0, 0, 1).applyQuaternion(L.parent.getWorldQuaternion(pq).invert());
      L.quaternion.premultiply(pq.setFromAxisAngle(ax, side * GAME.legOut));
    }
    if (this.upLegs.length) this.rigRoot.updateMatrixWorld(true);
    // (v0.145) 드리프트: 달리던 자세에서 미끄러지며 버티는 자세로 (뼈를 잠깐 바꿔 쓰고 되돌림 — 달리기 셈이 안 흐트러지게)
    const dk = (this.dp || (this.dp = new DriftPose())).update(o, dt, dn !== null), dA = Math.abs(dk), sl = dA > 0.01 && dn === null;
    if (sl) { if (!this.dance) this.dance = new Dance(R.scene, this.rigRoot); this._dt = (this._dt || 0) + dt; this.dance.slide(dA * dA * (3 - 2 * dA), dk, this._dt); this.rigRoot.updateMatrixWorld(true); }
    // (필살기) 앞차를 던지는 자세
    const tw = o && dn === null ? poseMix(o.th || 0) : 0; if (tw > 0) { if (!this.dance) this.dance = new Dance(R.scene, this.rigRoot); if (!this.thp) this.thp = new ThrowPose(this.dance, R.scene, this.rigRoot, R.A, GAME.back); if (sl) this.dance.restore(); this.thp.apply(o.th, o.tk, tw); this.rigRoot.updateMatrixWorld(true); mv = Math.max(mv, tw); }
    // 발 디딤: 발끝 뼈가 (지금까지 가장 낮았던 높이 + 18cm) 밑으로 내려오는 순간 (먼지 — wreck.js)
    if (dt > 0 && dn === null && dA < 0.4 && !(tw > 0)) for (const f of this.feet) {
      const p = this._fp || (this._fp = new THREE.Vector3());
      p.setFromMatrixPosition(f.J.matrixWorld).applyMatrix4(R.A);
      f.y = p.y; f.min = Math.min(f.min, p.y);
      const on = p.y < f.min + 0.18;
      if (on && !f.on && mv > 0.3 && this.steps.length < 4) this.steps.push(p.clone().setX(p.x + this.kit.tf.robotX));
      f.on = on;
    }
    const P = this._v, Q = this._q, S = this._s || (this._s = new THREE.Vector3()), rest = this.kit.robot.rest;
    this.joints.forEach((J, j) => {
      J.matrixWorld.decompose(P, Q, S);
      const q = this.pose.quat[j].copy(R.qG).multiply(Q).multiply(R.q0i[j]).multiply(R.qGi); // 리깅 좌표의 돌림을 게임 로봇 좌표로
      this.pose.pos[j].copy(rest[j]).sub(R.p0[j]).applyQuaternion(q).add(P.applyMatrix4(R.A));
      if (mv < 1) { this.pose.pos[j].lerpVectors(rest[j], this.pose.pos[j], mv); q.slerpQuaternions(STAND, q, mv); } // 서 있는 자세(차렷)와 섞음
    });
    if (tw > 0) this.dance.restore();
    else if (sl) { // 낮은 발이 땅에 닿게
      let lo = 9; this.feet.forEach((f, i) => { lo = Math.min(lo, P.setFromMatrixPosition(f.J.matrixWorld).applyMatrix4(R.A).y - R.footRest[i]); }); lo *= dA; this._slo = lo;
      for (const q of this.pose.pos) q.y -= lo;
    }
    if (sl && !(tw > 0)) { if (this.dp.puff(dt)) (this.slideAt || (this.slideAt = [])).push((this._sv || (this._sv = new THREE.Vector3())).setFromMatrixPosition(this.feet[dk > 0 ? 1 : 0].J.matrixWorld).applyMatrix4(R.A).clone()); this.dance.restore(); }
    return this.pose;
  }

  // 덜렁·떨어진 부품 (변신 자세 위에)
  _damage(t) {
    const L = this.userData.look, kit = this.kit;
    const fast = Math.min(1, ((L.kmh || 0) / 200) ** 2), shake = Math.min(1, 0.25 + (L.kmh || 0) / 40), lt = L.t || 0;
    for (const id of LOOK_IDS) {
      const st = L.state[id], ids = kit.dmg[id];
      if (!st || !ids) continue;
      if (st === OFF) { for (const i of ids) this.carBones[i].scale.setScalar(0); continue; }
      const name = PARTS[id].name, S = SWING[name];
      if (st !== LOOSE || !S || t > 0.02) continue;
      const a = (S.side ? L.side : 1) * (S.base + (S.lift || 0) * fast) + S.amp * shake * Math.sin(lt * S.f + L.phase + id) * (0.6 + 0.4 * Math.sin(lt * 2.3 + id));
      const h = kit.hinge[name], q = this._q.setFromAxisAngle(AX[S.ax], a), drop = S.drop ? S.drop * (0.7 + 0.3 * Math.sin(lt * S.f * 0.7 + id)) : 0;
      for (const i of ids) { // (차일 땐 부품 쉰 자세에서)
        const b = this.carBones[i];
        b.position.copy(kit.car.rest[i]).sub(h).applyQuaternion(q).add(h); b.position.y -= drop;
        b.quaternion.copy(q);
      }
    }
  }
}
