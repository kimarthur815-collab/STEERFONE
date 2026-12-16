// 클래식: 세단 + 로봇 + 변신 (v0.076). setT(t): 0 차 ~ 1 로봇
import * as THREE from 'three';
import { buildSedan } from './sedan.js';
import { robotMaterials, ALL_BONES, ALL_ASM, HIDE, basisQuat, buildInnerParts, ROBOT_X, PIVOT } from './robot.js';

const D2R = Math.PI / 180;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2); // 천천히-빠르게-천천히
const easeBack = (x) => { const c = 1.25; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; }; // 끝에 살짝 넘었다 돌아옴
const win = (t, w, back = false) => { const x = clamp01((t - w[0]) / (w[1] - w[0])); return back ? (x <= 0 ? 0 : easeBack(x)) : ease(x); };

export function buildClassic() {
  const car = buildSedan();
  const R = robotMaterials(car.M);
  const root = new THREE.Group(); root.name = 'classic';
  root.add(car.root);
  // ---------- 뼈 ----------
  const bones = {}, B = [];
  const skel = new THREE.Group(); skel.name = 'skeleton'; root.add(skel);
  for (const [name, parent, rp, rr, cp, cr, w] of ALL_BONES) {
    const o = new THREE.Object3D(); o.name = name;
    const toQ = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * D2R, e[1] * D2R, e[2] * D2R));
    o.userData = { rp: new THREE.Vector3(...rp), rq: toQ(rr), cp: new THREE.Vector3(...cp), cq: toQ(cr), w };
    bones[name] = o; B.push(o);
    (parent ? bones[parent] : skel).add(o);
  }
  // 엉덩이: ① [0.04, 0.32] 뒤 차축을 축으로 차가 일어섬 (뒷바퀴는 땅에) ② [0.28, 0.62] 로봇 자리로 (살짝 넘었다 돌아옴)
  const WH = [0.04, 0.32], ST = [0.28, 0.62], qz = new THREE.Quaternion(), vz = new THREE.Vector3(0, 0, 1), tmp = new THREE.Vector3();
  const setBones = (t) => {
    for (const o of B) {
      const u = o.userData;
      if (o.name === 'hips') {
        const e1 = win(t, WH), e2 = win(t, ST, true), th = (Math.PI / 2) * e1;
        qz.setFromAxisAngle(vz, th);
        tmp.set(u.cp.x - PIVOT[0], u.cp.y - PIVOT[1], 0).applyQuaternion(qz).add(new THREE.Vector3(PIVOT[0], PIVOT[1], 0));
        o.position.lerpVectors(tmp, u.rp, e2);
        o.quaternion.copy(u.cq).premultiply(qz);
        o.quaternion.slerp(u.rq, Math.min(1.05, e2));
        continue;
      }
      const e = win(t, u.w, true);
      o.position.lerpVectors(u.cp, u.rp, e);
      o.quaternion.slerpQuaternions(u.cq, u.rq, Math.min(1.05, e));
    }
    skel.updateMatrixWorld(true);
  };
  const inner = buildInnerParts(bones, R);
  // 뼈의 '뼈대(skel) 기준' 행렬: 뼈대에서 그 뼈까지 제 자리 행렬을 곱함
  const rel = (o, out = new THREE.Matrix4()) => { out.identity(); let n = o; while (n && n !== skel) { n.updateMatrix(); out.premultiply(n.matrix); n = n.parent; } return out; };
  // ---------- 패널 묶음 ----------
  setBones(0);
  root.updateMatrixWorld(true);
  const asms = [];
  for (const a of ALL_ASM) {
    const list = a.parts.map((n) => car.parts[n]).filter(Boolean);
    if (!list.length) continue;
    const box = new THREE.Box3();
    for (const p of list) box.expandByObject(p);
    const c = box.getCenter(new THREE.Vector3());
    const G = new THREE.Group(); G.name = a.name;
    G.position.copy(c);
    root.add(G);
    G.updateMatrixWorld(true);
    for (const p of list) G.attach(p);
    const carM = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z);
    const boneM = rel(bones[a.bone]);
    const localCar = boneM.clone().invert().multiply(carM);
    const lp = new THREE.Vector3(), lq = new THREE.Quaternion(), ls = new THREE.Vector3();
    localCar.decompose(lp, lq, ls);
    G.matrixAutoUpdate = false;
    asms.push({ G, a, lp, lq, rp: new THREE.Vector3(...a.pos), rq: basisQuat(a.x, a.z), arc: new THREE.Vector3(...a.arc), wheels: list.filter((p) => p.userData.wheel).map((p) => p.userData.wheel) });
  }
  const hidden = HIDE.map((n) => car.parts[n]).filter(Boolean);
  // 거울: 변신을 시작하면 요즘 차처럼 뒤로 접힘 (경첩 = 묶음 원점)
  const mirrors = ['mirror_r', 'mirror_l'].map((n) => car.parts[n]).filter(Boolean).map((m) => ({ m, q0: m.quaternion.clone(), s: m.userData.fold }));
  const qf = new THREE.Quaternion(), qi = new THREE.Quaternion(), vy = new THREE.Vector3(0, 1, 0);
  // ---------- 한 순간 ----------
  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), L = new THREE.Matrix4(), A = new THREE.Vector3(), BM = new THREE.Matrix4();
  let lastT = -1;
  function setT(t, time = 0) {
    t = clamp01(t);
    // 들썩: 시작할 때 차가 살짝 떴다 내려앉음
    skel.position.y = 0.05 * Math.sin(Math.PI * clamp01(t / 0.12));
    setBones(t);
    // 로봇으로 서 있을 땐 숨쉬듯 가슴이 오르내리고 고개를 천천히 돌림
    const idle = smoothstep(0.9, 1, t);
    if (idle > 0) {
      const br = Math.sin(time * 1.7);
      bones.hips.position.y += 0.008 * br * idle;
      bones.chest.quaternion.multiply(qi.setFromAxisAngle(vz, -0.014 * br * idle));
      bones.head.quaternion.multiply(qi.setFromAxisAngle(vy, 0.16 * Math.sin(time * 0.43) * idle));
      for (const S of ['R', 'L']) bones['shoulder' + S].quaternion.multiply(qi.setFromAxisAngle(vz, 0.02 * br * idle));
      skel.updateMatrixWorld(true);
    }
    for (const s of asms) {
      const e = win(t, s.a.win), eb = win(t, s.a.win, true);
      P.lerpVectors(s.lp, s.rp, eb);
      A.copy(s.arc).multiplyScalar(Math.sin(Math.PI * e));
      P.add(A);
      Q.slerpQuaternions(s.lq, s.rq, Math.min(1.04, eb));
      L.compose(P, Q, S1);
      skel.updateMatrix();
      s.G.matrix.multiplyMatrices(rel(bones[s.a.bone], BM), L);
      s.G.matrix.premultiply(skel.matrix);
      s.G.matrixWorldNeedsUpdate = true;
    }
    // 밑판: 변신을 시작하자마자 치움 (차 밑이라 안 보일 때 — 줄이며 치우면 바닥에 검은 점이 남음)
    for (const h of hidden) h.visible = t < 0.03;
    const fold = smoothstep(0.015, 0.1, t);
    for (const o of mirrors) o.m.quaternion.copy(o.q0).multiply(qf.setFromAxisAngle(vy, -o.s * 1.2 * fold));
    // 로봇 속 부품: 차일 땐 숨김 (차 속에 있지만 틈으로 비치지 않게)
    // (머리·목은 후드가 비켜난 뒤 — 그 전엔 머리 볏이 후드를 뚫고 보임)
    for (const m of inner.meshes) m.visible = t > m.userData.showAt;
    // 눈·가슴 빛, 손가락 쥐기, 바퀴 돌기
    R.eye.emissiveIntensity = 5 * smoothstep(0.84, 0.94, t);
    R.core.emissiveIntensity = 3 * smoothstep(0.66, 0.86, t);
    const grip = smoothstep(0.62, 0.9, t);
    for (const h of inner.hands) for (const f of h.userData.fingers) f.rotation.z = -f.userData.curl * (0.3 + 0.7 * grip); // 접혀 있다가 주먹 쥐듯
    const spin = t * 9;
    for (const s of asms) for (const w of s.wheels) w.rotation.z = -spin;
    lastT = t;
  }
  setT(0);
  let tris = 0;
  root.traverse((o) => { if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  // standK: 차가 뒷바퀴로 서 있는 동안 1 (미리보기 카메라가 따라 올려다봄)
  const standK = () => smoothstep(0.08, 0.2, lastT) * (1 - smoothstep(0.3, 0.52, lastT));
  return { root, car, bones, tris: Math.round(tris), setT, robotK: () => smoothstep(0.25, 0.75, lastT), standK, robotX: ROBOT_X };
}
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
