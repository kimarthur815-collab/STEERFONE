// 말 (v0.095 사용자 요청 "새 탈것 '말' 추가"): 게임 속 말 한 마리 — 클래식(js/classic/game.js ClassicCar)과 같은 자리 (scene.js가 자리·방향을 넣고 drive()를 부름)
// 모양: 사용자가 트리포(Tripo AI)로 만든 갈색 말 (tools/horse/ 로 다듬음: 털결·갈기 올 명암, 뼈 32개로 정리, 길이 2.9m) → 가까운·먼 GLB
// 동작: js/horse/motion.js (걷기·질주·점프) · 세게 부딪히면 힘없이 쓰러짐(레그돌, 아래 Ragdoll) → 2.6초 뒤 일어나 다시 달림
import * as THREE from 'three';
import { DriftPose } from '../driftpose.js';
import { loadGLB } from '../classic/tripo.js';
import { once } from '../assets.js';
import { HorseMotion, LEGS } from './motion.js';
import { Verlet } from './verlet.js';
import { Rider } from './rider.js';
import { HorseDance, HDANCE } from './hdance.js';
import { Operator } from '../rc/operator.js';
import { PARTS } from '../carmodel/partlist.js';
import { VERSION } from '../version.js';

export const HORSE_LOOK = {
  urls: ['assets/horse/horse.glb', 'assets/horse/horse-far.glb'],
  farPx: 110, // 말 길이가 화면에서 이만큼(픽셀) 밑으로 작아지면 먼 모양
  getUp: 0.8, // 일어나는 데 걸리는 시간 (초 — car.js HORSE.up과 같게)
  stumble: 2.4, // 한순간에 빠르기가 이만큼(m/s) 넘게 바뀌면 비틀거림
};
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 3.4);
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);

const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const loadHorseKit = once(() => buildKit());

// 털: 색 그림의 알파 = 거칠기 (눈은 반짝, 털은 은은하게) — 텍스처 한 장을 아낌
function horseMaterial(src) {
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;\n#ifdef USE_MAP\n roughnessFactor *= texture2D( map, vMapUv ).a;\n#endif');
  };
  m.customProgramCacheKey = () => 'horse1';
  return m;
}

async function buildKit() {
  const [near, far] = await Promise.all(HORSE_LOOK.urls.map((u) => loadGLB(`${u}?v=${VERSION}`)));
  const meshOf = (g) => { let m = null; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isSkinnedMesh) m = o; }); return m; };
  const a = meshOf(near), b = meshOf(far);
  const names = a.skeleton.bones.map((q) => q.name), parent = a.skeleton.bones.map((q) => names.indexOf(q.parent && q.parent.name));
  const rest = Object.fromEntries(a.skeleton.bones.map((q) => [q.name, q.getWorldPosition(new THREE.Vector3()).toArray()]));
  return { geo: [a.geometry, b.geometry], inv: [a.skeleton.boneInverses, b.skeleton.boneInverses], bind: [a.bindMatrix.clone(), b.bindMatrix.clone()], mat: horseMaterial(a.material), names, parent, rest };
}

// ---------- 레그돌: 관절마다 점, 뼈마다 길이 — 몸통은 단단하게, 다리·목·꼬리는 흐늘흐늘 ----------
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
class Ragdoll extends Verlet {
  constructor(kit) {
    super();
    const R = kit.rest, P = (this.names = []), pts = (this.rest = []), add = (n, p, r) => { P.push(n); pts.push(new THREE.Vector3(...p)); this.rad.push(r); };
    this.rad = [];
    for (const n of ['hl0', 'hr0', 'fl0', 'fr0']) add(n, R[n], 0.13);
    add('croup', [0, 1.6, 0.5], 0.06); add('withers', [0, 1.62, -0.6], 0.06); add('belly', [0, 0.98, 0], 0.05);
    this.core = P.length;
    add('neck2', R.neck2, 0.13); add('head', R.head, 0.12); add('nose', [0, 1.62, -1.6], 0.08);
    for (const L of LEGS) { for (const k of [1, 2, 3]) add(L + k, R[L + k], k === 1 ? 0.09 : 0.055); add(L + 't', [R[L + 4][0], 0.03, R[L + 4][2] - 0.03], 0.03); }
    for (const k of [1, 2, 3, 4]) add('tail' + k, R['tail' + k], 0.05);
    add('tailt', [0, 0.25, R.tail4[2] + 0.02], 0.04);
    const I = (this.I = Object.fromEntries(P.map((n, i) => [n, i])));
    this.x = pts.map((p) => p.clone()); this.o = pts.map((p) => p.clone());
    this.con = []; // [a, b, 길이, 종류 0 = 그대로 · 1 = 이보다 안 짧게 · 2 = 이보다 안 길게, 세기]
    const c = (a, b, kind = 0, k = 1, f = 1) => this.con.push([I[a], I[b], pts[I[a]].distanceTo(pts[I[b]]) * f, kind, k]);
    for (let i = 0; i < this.core; i++) for (let j = i + 1; j < this.core; j++) this.con.push([i, j, pts[i].distanceTo(pts[j]), 0, 1]);
    c('withers', 'neck2'); c('fl0', 'neck2', 0, 0.12); c('fr0', 'neck2', 0, 0.12); c('neck2', 'head'); c('head', 'nose'); c('neck2', 'nose', 1, 1, 0.9); c('neck2', 'nose', 2, 1, 1.12); c('withers', 'head', 1, 1, 0.9);
    for (const n of ['fl0', 'fr0']) { c(n, 'head', 1, 0.6, 0.82); c(n, 'head', 2, 0.6, 1.16); c(n, 'nose', 1, 0.6, 0.8); c(n, 'neck2', 1, 1, 0.85); } // (목이 완전히 꺾이지 않게)
    for (const L of LEGS) {
      c(L + 0, L + 1); c(L + 1, L + 2); c(L + 2, L + 3); c(L + 3, L + 't');
      c(L + 0, L + 2, 1, 1, 0.62); c(L + 1, L + 3, 1, 1, 0.5); c(L + 2, L + 't', 1, 1, 0.8); // (관절이 완전히 접히지 않게)
      const o = L[0] + (L[1] === 'l' ? 'r' : 'l'); c(L + 2, o + 2, 1, 1, 0.55); c(L + 1, 'belly', 1, 1, 0.75);
      c(L + 1, (L[0] === 'h' ? 'f' : 'h') + L[1] + 0, 1, 1, 0.6);
    }
    c('croup', 'tail1'); for (const k of [1, 2, 3]) c('tail' + k, 'tail' + (k + 1)); c('tail4', 'tailt');
  }
  // 지금 자세(car의 뼈)에서 시작. v0: 부딪히기 전 빠르기, v1: 지금 빠르기 (화면 좌표 m/s)
  start(car, v0, v1) {
    car.updateMatrixWorld(true);
    const ext = { croup: 'pelvis', withers: 'chest', belly: 'spine2', nose: 'head', tailt: 'tail4' }, K = car.kit;
    this.names.forEach((n, i) => {
      const bn = ext[n] || (n.endsWith('t') ? n.slice(0, 2) + '4' : n), b = car.bone[bn], r = K.rest[bn];
      this.x[i].copy(this.rest[i]).sub(_v.fromArray(r)).applyMatrix4(b.matrixWorld);
    });
    // 높은 곳일수록 부딪히기 전 빠르기로 (앞으로 고꾸라짐) + 옆으로 넘어지는 돎
    const side = Math.random() < 0.5 ? 1 : -1, right = _v3.set(1, 0, 0).applyQuaternion(car.getWorldQuaternion(_q)), gy = car.position.y;
    const h = 1 / 120;
    this.x.forEach((p, i) => {
      const k = Math.min(1, Math.max(0, (p.y - gy) / 1.7)), v = _v.copy(v1).lerp(v0, 0.35 + 0.35 * k).addScaledVector(right, side * 2.6 * k);
      v.y += 0.5 * k + (Math.random() - 0.5) * 0.4; v.x += (Math.random() - 0.5) * 0.5; v.z += (Math.random() - 0.5) * 0.5;
      this.o[i].copy(p).addScaledVector(v, -h);
    });
    this.side = side; this.acc = 0; this.t = 0; (this.cp || (this.cp = new THREE.Vector3())).copy(car.position); (this.cv || (this.cv = new THREE.Vector3())).copy(v1);
  }
  // 점 → 뼈 돌림 (화면 좌표). 결과를 car._rq[뼈 차례]·car._rp(골반 자리)에
  pose(car) {
    const X = this.x, I = this.I, R = this.rest, K = car.kit, Q = car._rq;
    const at = (n) => X[I[n]], hl = at('hl0'), hr = at('hr0'), fl = at('fl0'), fr = at('fr0');
    const zAx = _v.copy(hl).add(hr).sub(fl).sub(fr).normalize(); // 뒤쪽 (+z)
    const xAx = _v2.copy(hr).sub(hl).add(fr).sub(fl); xAx.addScaledVector(zAx, -xAx.dot(zAx)).normalize();
    const yAx = _v3.crossVectors(zAx, xAx);
    const z0 = (R[I.hl0].z + R[I.hr0].z - R[I.fl0].z - R[I.fr0].z), y0 = (R[I.hl0].y + R[I.hr0].y - R[I.fl0].y - R[I.fr0].y);
    const body = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(xAx, yAx, zAx)); // (어깨가 엉덩이보다 낮은 만큼 되돌림)
    body.multiply(_q.setFromAxisAngle(AX, Math.atan2(y0, z0)));
    const set = (n, q) => Q[K.names.indexOf(n)].copy(q);
    for (const n of ['pelvis', 'spine1', 'spine2', 'chest']) set(n, body);
    // 뼈 n: 관절 a → b 방향이 쉰 자세에서 돈 만큼 (몸통 돌림 위에 가장 짧게)
    const aim = (n, a, b) => {
      const pa = at(a), pb = at(b), d0 = _v.copy(R[I[b]]).sub(R[I[a]]).normalize().applyQuaternion(body), d1 = _v2.copy(pb).sub(pa).normalize();
      set(n, _q2.setFromUnitVectors(d0, d1).multiply(body));
    };
    aim('neck1', 'withers', 'neck2'); aim('neck2', 'neck2', 'head'); aim('head', 'head', 'nose');
    for (const L of LEGS) { aim(L + 0, L + 0, L + 1); aim(L + 1, L + 1, L + 2); aim(L + 2, L + 2, L + 3); aim(L + 3, L + 3, L + 't'); set(L + 4, Q[K.names.indexOf(L + 3)]); }
    aim('tail0', 'croup', 'tail1'); for (const k of [1, 2, 3]) aim('tail' + k, 'tail' + k, 'tail' + (k + 1)); aim('tail4', 'tail4', 'tailt');
    // 골반 자리: 양 엉덩이 가운데 + 쉰 자세 차이
    const mid = _v.copy(R[I.hl0]).add(R[I.hr0]).multiplyScalar(0.5), pel = _v2.fromArray(K.rest.pelvis).sub(mid).applyQuaternion(body);
    car._rp.copy(hl).add(hr).multiplyScalar(0.5).add(pel);
  }
}

// ---------- 손상 모습 자리 (scene.js·wreck.js): 말은 떨어질 부품·배기·불·찌그러짐이 없음 ----------
class HorseLook {
  constructor(car) {
    this.car = car; this.horse = true; this.state = new Uint8Array(PARTS.length); this.color = [0.2, 0.11, 0.06];
    this.steps = []; this.reset();
  }
  get noFx() { return true; } // 배기 불꽃·타이어 자국·빛 꼬리 없음
  reset() { this.ver = -1; this.fire = 0; this.boomT = -1e9; this.flatT = 0; }
  sync(d) { this.ver = d.ver; }
  animate() {}
  detach() {}
  partAt() { return this.car.getWorldPosition(new THREE.Vector3()); }
}

// ---------- 말 한 마리 ----------
export class HorseCar extends THREE.LOD {
  constructor(kit) {
    super();
    this.horse = true; this.kit = kit;
    this.rotation.order = 'YXZ';
    const bones = kit.names.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.bone = Object.fromEntries(bones.map((b) => [b.name, b])); this.bones = bones;
    const body = (this.body = new THREE.Group()); this.add(body);
    this.off = bones.map((b, i) => { const p = kit.parent[i], r = kit.rest[b.name], q = p >= 0 ? kit.rest[kit.names[p]] : [0, 0, 0]; (p >= 0 ? bones[p] : body).add(b); b.position.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]); return b.position.clone(); });
    this.mesh = kit.geo.map((g, i) => {
      const m = new THREE.SkinnedMesh(g, kit.mat);
      m.bind(new THREE.Skeleton(bones, kit.inv[i]), kit.bind[i]);
      m.castShadow = m.receiveShadow = true; m.boundingSphere = SPHERE.clone();
      return m;
    });
    this.addLevel(this.mesh[0], 0, 0.06); this.addLevel(this.mesh[1], 60, 0.06);
    this.models = [this];
    this.userData.look = new HorseLook(this);
    this.motion = new HorseMotion(kit.rest);
    this.rag = null; this.down = false; this.up = 1; // up: 일어나는 정도 0~1
    this._rq = bones.map(() => new THREE.Quaternion()); this._rp = new THREE.Vector3();
    this._rl = bones.map(() => new THREE.Quaternion()); this._rlp = new THREE.Vector3(); // 쓰러진 자세 (뼈마다 부모 기준)
    this._s = {}; this._v0 = new THREE.Vector3(); this._v1 = new THREE.Vector3(); this._hist = [];
    this.rider = null; // (기수 — 모양을 불러온 뒤 setRider)
    this.drive(null, 0);
  }
  setRider(kit, lv) { if (!this.rider) { this.rider = new Rider(kit); this.add(this.rider); } this.riderKit = kit; this.rider.setColor(lv || this.lv); }
  setLodK(k) { this.levels[1].distance = (k * 2.9) / HORSE_LOOK.farPx; }
  setDistances() {}
  setLivery(lv) { this.lv = lv; if (this.rider) this.rider.setColor(lv); if (this.fan) this.fan.setColor(lv); } // (말은 다 같은 갈색 — 사용자 결정 '사람 헬멧·옷만 자리 색')
  setWheels(spin, steer = 0) { this._steer = steer; }
  setLamps() {}

  // 매 프레임 (자리·방향을 넣은 뒤). o: 보이는 상태 { u, v, z, air, down, dmg, accLat, accLong }
  drive(o, dt) {
    const M = this.motion, s = this._s, L = this.userData.look;
    const u = o ? o.wu ?? o.u ?? 0 : 0, vl = o ? o.v || 0 : 0, down = !!(o && (o.down || (o.dmg && o.dmg.dead)));
    // 위로 빠르기 (그려지는 높이에서), 한순간에 빠르기가 바뀌면 비틀거림
    if (dt > 0) {
      const z = this.position.y, vz = this._z === undefined || Math.abs(z - this._z) > 3 ? 0 : (z - this._z) / dt;
      this._z = z; this._vz = (this._vz || 0) + (vz - (this._vz || 0)) * (1 - Math.exp(-dt * 25));
      const jump = Math.hypot(u - (this._u ?? u), vl - (this._vl ?? vl));
      if (jump > HORSE_LOOK.stumble && jump < 60 && !down && this.up >= 1) M.stumble(Math.min(1.3, jump / 5));
      this._u = u; this._vl = vl;
    }
    s.v = u; s.air = !!(o && o.air); s.vz = this._vz || 0; s.steer = (this._steer || 0) * 2.2; s.accLat = o ? o.accLat : 0; s.accLong = o ? o.accLong : 0;
    s.drift = (this.dp || (this.dp = new DriftPose())).update(o, dt, s.air || down || this.up < 1 || !!(o && (o.rear || o.dance != null))); // (v0.145)
    s.low = !down && this.up < 1 ? 0.8 * (1 - ease(0.3, 1, this.up)) : 0; // 일어날 때: 다리를 몸 밑에 접고 웅크렸다 펴며 섬
    s.rear = (o && o.rear) || 0; s.paw = (o && o.paw) || 0; s.cheer = (o && o.cheer) || 0; // (v0.115 시상대)
    if (o && o.ut > 0 && o.ut < 0.6 && !down && !s.air) { const g = ease(0, 0.09, o.ut) * (1 - ease(0.22, 0.44, o.ut)); s.rear = Math.max(s.rear, 0.92 * g); s.paw = o.ut * 2.4; s.cheer = Math.max(s.cheer, ease(0.01, 0.09, o.ut) * (1 - ease(0.36, 0.58, o.ut))); s.call = ease(0, 0.08, o.ut) * (1 - ease(0.36, 0.6, o.ut)); } else s.call = 0; // (v0.248 필살기 '말 떼'를 켜는 순간: 앞발을 들고 서고, 기수가 오른손을 번쩍 들어 말 떼를 부름)
    const P = M.update(dt, s);
    // 부딪히기 전 빠르기 (레그돌이 그 힘으로 날아감): 0.12초 전
    const q = _q.setFromAxisAngle(AY, this.rotation.y), now = new THREE.Vector3(-vl, 0, -u).applyQuaternion(q);
    this._hist.push(now); if (this._hist.length > 9) this._hist.shift();
    if (down && !this.down) { // 쓰러짐
      this._apply(P);
      if (!this.rag) this.rag = new Ragdoll(this.kit);
      const v0 = this._hist.reduce((a, b) => (b.lengthSq() > a.lengthSq() ? b : a)); if (s.air) now.y = Math.max(-9, Math.min(3, this._vz || 0)) * 1.5; this.rag.start(this, v0, now); this.hu = (o && o.hu) || 0; this.rag.lift(this.hu * 0.85); now.y = 0; this.up = 0; // (v0.242 뛰다가 신호등·천장에 눌린 만큼 아래로)
    }
    if (!down && this.down) this.up = 1e-4; // 일어나기 시작
    const px = this._px || (this._px = this.position.clone()), hop = px.distanceToSquared(this.position) > 64; px.copy(this.position);
    if (hop) { this.up = 1; this._hist.length = 0; if (down && this.rag) { this._apply(P); this.rag.start(this, now, now); } } // 순간 이동(복귀·리플레이)
    this.down = down;
    if (down) { if (dt > 0) this.rag.step(this, dt); this.rag.pose(this); this._local(); this._fromRag(0, P); }
    else if (this.up < 1) { this.up = Math.min(1, this.up + dt / HORSE_LOOK.getUp); this._fromRag(this.up, P); }
    else this._apply(P);
    if (Math.abs(s.drift) > 0.01 && !down) { // (v0.145) 드리프트: 기운 몸에서 가장 낮은 발굽이 땅에 닿게
      this.updateMatrixWorld(true); let lo = 9; for (const n of ['fl4', 'fr4', 'hl4', 'hr4']) lo = Math.min(lo, this.worldToLocal(_v.setFromMatrixPosition(this.bone[n].matrixWorld)).y - this.kit.rest[n][1]);
      this.body.position.y -= lo * Math.abs(P.lr || 0);
    }
    // (v0.132 시상대 1등) 두 발로 서서 사람처럼 춤 — 기수는 내려서 옆에서 만세
    const dn = o && o.dance != null && !down ? o.dance : null;
    if (dn !== null) { if (!this.dance) this.dance = new HorseDance(this); this.dance.pose(dn - HDANCE.up[1], ease(HDANCE.up[0], HDANCE.up[1], dn)); }
    if (dn !== null && this.riderKit && !this.fan) { this.fan = new Operator(this.riderKit, false); this.fan.position.set(1.28, 0, 0.35); this.fan.rotation.y = 0.25; this.fan.setColor(this.lv); this.add(this.fan); }
    if (this.fan) { this.fan.visible = dn !== null; if (dn !== null) { const a = -(o.spin || 0); this.fan.position.set(1.28 * Math.cos(a) + 0.35 * Math.sin(a), -(o.lift || 0), 0.35 * Math.cos(a) - 1.28 * Math.sin(a)); this.fan.rotation.y = 0.25 + a; } if (dn !== null) this.fan.tick(dt, { cheer: 1, look: 0.35 * Math.sin(dn * 0.9), down: 0 }); }
    if (this.rider) this.rider.mesh.forEach((m) => { m.layers.mask = dn !== null ? 0 : 1; }); // (말 위 기수는 잠깐 안 그림)
    if (this.rider && dn === null) this.rider.onHorse(this, M, s, dt, now);
    if (o && !down && this.dp.puff(dt)) { this.updateMatrixWorld(true); const n = (Math.random() < 0.5 ? 'h' : 'f') + (Math.random() < 0.5 ? 'l' : 'r'); (L.slide || (L.slide = [])).push(new THREE.Vector3().setFromMatrixPosition(this.bone[n + 4].matrixWorld)); }
    // 발 디딤 → 화면 좌표 (wreck.js가 먼지·발굽 소리)
    if (M.steps.length && !down && this.up >= 1 && dt > 0) {
      this.updateMatrixWorld(true);
      for (const n of M.steps) if (L.steps.length < 4) { const p = new THREE.Vector3().setFromMatrixPosition(this.bone[n + 4].matrixWorld); p.leg = n; L.steps.push(p); }
    }
  }

  // 동작(세상 각) → 뼈 (부모 기준)
  _apply(P, Q = null) {
    const K = this.kit, a = P.a, yaw = P.s;
    if (!Q) { this.body.rotation.set(0, 0, P.roll); this.body.position.set(0, 0, 0); }
    this.bones.forEach((b, i) => {
      const n = b.name, pi = K.parent[i], pa = pi >= 0 ? a[K.names[pi]] || 0 : 0, q = Q ? Q[i] : b.quaternion;
      q.setFromAxisAngle(AX, (a[n] || 0) - pa);
      if (P.lr && n.length === 3 && n[2] === '0' && /^[fh][lr]/.test(n)) q.premultiply(_q2.setFromAxisAngle(AZ, P.lr * (n[0] === 'f' ? 0.5 : 0.46))); // (드리프트: 네 다리를 바깥으로 버팀)
      if (yaw[n]) q.premultiply(_q2.setFromAxisAngle(n.startsWith('tail') ? AZ : AY, yaw[n]));
      if (!Q) { b.position.copy(this.off[i]); if (P.dz[n]) b.position.z += P.dz[n]; }
    });
    if (!Q) { const p = this.bone.pelvis.position; p.set(this.off[0].x, P.pel[0], P.pel[1]); }
  }
  // 레그돌 자세(화면 좌표) → 부모 기준
  _local() {
    const K = this.kit, gi = this.getWorldQuaternion(_q).invert();
    this.bones.forEach((b, i) => { const p = K.parent[i]; this._rl[i].copy(p >= 0 ? _q2.copy(this._rq[p]).invert() : gi).multiply(this._rq[i]); });
    this.updateMatrixWorld(true);
    this._rlp.copy(this._rp); this.worldToLocal(this._rlp);
  }
  // 쓰러진 자세와 동작을 섞음 (k: 0 쓰러짐 ~ 1 다 일어남): 앞다리·가슴이 먼저, 뒤가 나중
  _fromRag(k, P) {
    this._apply(P);
    const wl = ease(0, 0.45, k), wr = ease(0.04, 0.6, k), wo = ease(0.05, 0.8, k);
    this.body.rotation.z *= k;
    this.bones.forEach((b, i) => {
      const n = b.name, w = n === 'pelvis' ? wr : /^[fh][lr]/.test(n) ? wl : wo;
      b.quaternion.slerp(this._rl[i], 1 - w);
      if (n !== 'pelvis') b.position.lerp(this.off[i], 1 - w);
    });
    const p = this.bone.pelvis.position, y = p.y; p.lerp(this._rlp, 1 - ease(0, 0.85, k)); p.y = y + (this._rlp.y - y) * (1 - ease(0, 0.4, k));
    if (k > 0) this.bone.pelvis.quaternion.multiply(_q.setFromAxisAngle(AX, 0.22 * Math.sin(Math.PI * ease(0.1, 1, k)))); // 가슴부터 들림
  }
}
