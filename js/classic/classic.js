// 클래식 (v0.077): 트리포로 만든 흰 세단 ↔ 트리포로 만든 로봇 변신. setT(t): 0 차 ~ 1 로봇
// 사용자 결정: 차·로봇 모델은 트리포로 (사용자가 만들어 줌), 차 크기는 스포츠카와 비슷하게, 로봇은 클수록 OK,
//   "부품이 안에서 생겨도 되니 멋있게", 변신 방식은 Claude 마음대로
// 변신: 거울 접힘·등 깜빡 → 차가 펄쩍 뛰며 꼬리로 섬(로봇 키만큼) — 그 속엔 로봇이 작게 웅크리고 있음
//   → 아래(차 뒤)부터 차 패널이 안쪽으로 접혀 들어가며 줄고, 그 틈으로 로봇 부품이 차 속에서 밀려 나와 문처럼 젖혀지며 제자리(발 → 머리)
//   (v0.077 사용자 "부품이 공중에서 나오는데" → 공중에서 생기거나 사라지는 부품 없이: 생기고 사라지는 건 다 차·로봇 몸 속에서)
import * as THREE from 'three';
import { loadGLB, partsOf, tripoMaterial } from './tripo.js';
import { VERSION } from '../version.js';

export const CLASSIC = {
  carUrl: '../assets/classic/car.glb', robotUrl: '../assets/classic/robot.glb',
  carLength: 4.5, // 스포츠카(4.5m)와 비슷하게 — 바퀴 지름 64cm, 축간 2.66m
  robotHeight: 4.6, // 서 있는 차(4.5m)와 비슷한 키
  flip: [0.07, 0.3], // 차가 뛰어올라 꼬리로 서는 때
  fly: [0.31, 0.45, 0.2], // 부품 바꾸기: 시작 = fly[0] + fly[1] × (로봇 부품 높이 / 키), 길이 fly[2]
  // 차 속에 웅크린 로봇: 로봇 부품 자리를 가운데 쪽으로 모으고(x·z) 작게 — 서 있는 차 껍데기 안에 다 들어감
  inside: { x: -0.2, sx: 0.35, sz: 0.55, y0: 0.1, sy: 0.93, s: 0.5, swing: 0.6, fold: 0.9 },
};
// 차 부품 종류 (트리포 부품 이름 — 이 차 모델에만 맞음; 모델을 바꾸면 다시 봐야 함)
const CAR = {
  wheel: [2, 3, 4, 5, 6, 8, 11, 22, 16, 40, 44], // 타이어·휠 (돎)
  tire: [2, 3, 4, 5],
  trim: [0, 28, 64, 45, 54, 36, 31, 38, 18, 37, 39, 34, 58, 61, 52, 49, 29, 60, 65], // 검은 플라스틱 (그릴·밑·창틀)
  head: [35, 53], tail: [51, 62], // 앞등·뒷등 (깜빡임)
  mirror: { 19: 1, 20: -1 }, // 거울 (값 = 오른쪽(+z) +1 / 왼쪽 −1; 트리포 x → 게임 −z)
};
const ROBOT = { tire: [10, 11], head: [62, 16, 57, 27, 28] }; // 종아리 바퀴, 머리 (가만히 설 때 고개 돌림)
const num = (name) => +name.replace(/\D+/g, '');

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const backOut = (x) => { const c = 1.6; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; }; // 살짝 넘었다 돌아옴

// 헝가리안 배정: cost[n][m] (n ≤ m) → 줄마다 열 번호 (합이 가장 작게)
function hungarian(cost) {
  const n = cost.length, m = cost[0].length, INF = 1e18;
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), p = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(m + 1).fill(INF), used = new Uint8Array(m + 1);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = INF, j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) { if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta; }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Int32Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1;
  return out;
}

export async function buildClassic(onProgress = () => {}, { carUrl = `${CLASSIC.carUrl}?v=${VERSION}`, robotUrl = `${CLASSIC.robotUrl}?v=${VERSION}` } = {}) {
  const got = [0, 0], tot = [1, 1];
  const prog = (k) => (e) => { if (e.total) { got[k] = e.loaded; tot[k] = e.total; } onProgress((got[0] + got[1]) / (tot[0] + tot[1])); };
  const [cg, rg] = await Promise.all([loadGLB(carUrl, prog(0)), loadGLB(robotUrl, prog(1))]);
  const car = partsOf(cg, { length: CLASSIC.carLength });
  const robot = partsOf(rg, { height: CLASSIC.robotHeight });
  const root = new THREE.Group(); root.name = 'classic';
  const has = (list, p) => list.includes(num(p.name));
  // ---------- 재질 ----------
  const lights = [];
  for (const p of car.parts) {
    const map = p.mesh.material.map, n = num(p.name);
    let mat;
    if (has(CAR.tire, p)) mat = tripoMaterial(map, { rough: 0.5, cc: 0, dark: { metal: 0, rough: 0.88, cc: 0 } });
    else if (has(CAR.wheel, p)) mat = tripoMaterial(map, { rough: 0.28, cc: 0.4, dark: { metal: 0.6, rough: 0.45, cc: 0 } });
    else if (has(CAR.trim, p)) mat = tripoMaterial(map, { rough: 0.42, cc: 0.3, dark: { metal: 0, rough: 0.55, cc: 0.15 } });
    else if (has(CAR.head, p) || has(CAR.tail, p)) { mat = tripoMaterial(map, { rough: 0.15, cc: 1, ccRough: 0.03, dark: { metal: 0, rough: 0.12, cc: 1 }, emissive: has(CAR.head, p) ? 0xfff4e0 : 0xff2a1a }); lights.push(mat); }
    else mat = tripoMaterial(map, { rough: 0.3, cc: 1, ccRough: 0.05, dark: { metal: 0, rough: 0.16, cc: 0.9 } }); // 페인트 (짙은 곳은 유리처럼)
    p.mesh.material.dispose(); p.mesh.material = mat;
    p.kind = has(CAR.wheel, p) ? 'wheel' : CAR.mirror[n] ? 'mirror' : 'body';
    p.side = CAR.mirror[n] || 0;
    root.add(p.pivot);
  }
  for (const p of robot.parts) {
    const map = p.mesh.material.map;
    const mat = has(ROBOT.tire, p)
      ? tripoMaterial(map, { rough: 0.3, cc: 0.4, dark: { metal: 0.15, rough: 0.72, cc: 0 } })
      : tripoMaterial(map, { rough: 0.36, cc: 0.7, ccRough: 0.1, dark: { metal: 0.62, rough: 0.4, cc: 0.1 } }); // 흰 갑옷 + 짙은 쇠
    p.mesh.material.dispose(); p.mesh.material = mat;
    p.head = has(ROBOT.head, p);
    p.pivot.visible = false;
    root.add(p.pivot);
  }
  // ---------- 차 자세: 펄쩍 뛰며 앞이 들리고 반 바퀴 옆으로 구르며(지붕이 앞을 보게) 꼬리(뒤범퍼)로 섬 ----------
  const hy = (car.box.max.y - car.box.min.y) / 2, ext = car.box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const qCar = new THREE.Quaternion(), qRoll = new THREE.Quaternion(), vz = new THREE.Vector3(0, 0, 1), vx = new THREE.Vector3(1, 0, 0), vy = new THREE.Vector3(0, 1, 0);
  const ONE = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(), _k = new THREE.Vector3(), DOWN = new THREE.Matrix4().makeTranslation(0, -hy, 0);
  const carPose = (t, out = new THREE.Matrix4()) => {
    const e = ease(clamp01((t - CLASSIC.flip[0]) / (CLASSIC.flip[1] - CLASSIC.flip[0])));
    qCar.setFromAxisAngle(vz, (Math.PI / 2) * e).multiply(qRoll.setFromAxisAngle(vx, Math.PI * smooth(0.15, 0.85, e)));
    // 가운데 높이: 어느 모서리도 땅 밑으로 안 가게 + 펄쩍 뜀
    let low = 0;
    for (let i = 0; i < 8; i++) { _k.set(i & 1 ? ext.x : -ext.x, i & 2 ? ext.y : -ext.y, i & 4 ? ext.z : -ext.z).applyQuaternion(qCar); low = Math.max(low, -_k.y); }
    const yc = Math.max(hy, low + 0.04 * e) + 0.35 * Math.sin(Math.PI * e);
    return out.compose(_y.set(0, yc, 0), qCar, ONE).multiply(DOWN);
  };
  // ---------- 로봇 부품의 처음 자리: 서 있는 차 속 (가운데로 모으고 작게) — 나오는 방향 반대로 기울어 있다가 젖혀지며 나옴 ----------
  const IN = CLASSIC.inside;
  robot.parts.forEach((r) => {
    r.p0 = new THREE.Vector3(IN.x + r.c.x * IN.sx, IN.y0 + r.c.y * IN.sy, r.c.z * IN.sz);
    const out = new THREE.Vector3(r.c.x - r.p0.x, 0, r.c.z - r.p0.z);
    r.q0 = new THREE.Quaternion();
    if (out.lengthSq() > 1e-6) r.q0.setFromAxisAngle(out.normalize().cross(vy).normalize(), IN.swing); // (윗부분이 안쪽으로 기울어 있음)
  });
  // ---------- 짝 짓기: 서 있는 차의 부품 ↔ 그 부품이 접혀 들어갈 로봇 부품 (차 속 처음 자리가 가깝고 크기도 비슷하게) ----------
  const stand = carPose(1);
  const cs = car.parts.map((p) => p.c.clone().applyMatrix4(stand)), diag = (s) => s.length();
  const flip = car.parts.length > robot.parts.length;
  const A = flip ? robot.parts : car.parts, B = flip ? car.parts : robot.parts;
  const posA = flip ? robot.parts.map((p) => p.p0) : cs, posB = flip ? cs : robot.parts.map((p) => p.p0);
  const cost = A.map((a, i) => B.map((b, j) => posA[i].distanceTo(posB[j]) + 0.6 * Math.abs(Math.log((diag(a.size) + 0.15) / (diag(b.size) + 0.15)))));
  const asg = hungarian(cost);
  for (const p of robot.parts) p.from = null;
  asg.forEach((j, i) => {
    if (j < 0) return;
    const c = flip ? B[j] : A[i], r = flip ? A[i] : B[j];
    r.from = c; c.to = r;
  });
  const H = CLASSIC.robotHeight, T0 = CLASSIC.flip[1];
  robot.parts.forEach((r, i) => {
    const jit = ((i * 37) % 11) / 11 - 0.5; // 조금씩 어긋나게 (같은 높이 부품이 한꺼번에 안 나오게)
    r.win = CLASSIC.fly[0] + CLASSIC.fly[1] * clamp01(r.c.y / H) + 0.02 * jit;
  });
  // 차 패널: 짝 로봇 부품이 나올 때 같이, 그 부품의 차 속 처음 자리로 접혀 들어가며 줄어듦 (짝 없으면 같은 높이 가운데로)
  car.parts.forEach((c, i) => {
    const r = c.to;
    c.win = r ? r.win : CLASSIC.fly[0] + CLASSIC.fly[1] * clamp01(cs[i].y / H);
    c.sink = r ? r.p0.clone() : new THREE.Vector3(IN.x, cs[i].y, 0);
    const inn = c.sink.clone().sub(cs[i]); inn.y = 0;
    c.foldAxis = inn.lengthSq() > 1e-6 ? inn.normalize().cross(vy).normalize() : vz.clone();
  });
  const neck = new THREE.Vector3(0, 0.885 * H, 0);
  // ---------- 한 순간 ----------
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), HG = new THREE.Vector3();
  const P0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), TW = new THREE.Quaternion(), QI = new THREE.Quaternion();
  const carAt = (p, t, outP, outQ) => { // 차에 붙어 있는 부품의 자리·돌림 (바퀴 돎·거울 접힘 포함)
    carPose(t, M);
    const lq = Q2.identity();
    outP.copy(p.c);
    if (p.kind === 'wheel') lq.setFromAxisAngle(vz, -16 * clamp01((t - 0.03) / 0.35) ** 1.5);
    else if (p.kind === 'mirror') {
      const a = -p.side * 1.2 * smooth(0.01, 0.07, t), hinge = HG.set(p.c.x, p.c.y, p.c.z - p.side * p.size.z * 0.45);
      lq.setFromAxisAngle(vy, a);
      outP.sub(hinge).applyQuaternion(lq).add(hinge);
    }
    outP.applyMatrix4(M);
    outQ.copy(qCar).multiply(lq);
  };
  let lastT = -1;
  function setT(t, time = 0) {
    t = clamp01(t);
    const d = CLASSIC.fly[2];
    // 차 패널: 제 차례 전엔 차에 붙어 있음 → 차례가 되면 안쪽으로 접히며(위가 안으로) 차 속으로 들어가 줄어듦
    for (const c of car.parts) {
      const u = clamp01((t - c.win) / d);
      if (u <= 0) { carAt(c, t, P, Q); c.pivot.position.copy(P); c.pivot.quaternion.copy(Q); c.pivot.scale.setScalar(1); c.pivot.visible = true; continue; }
      const s = 1 - smooth(0.12, 0.7, u);
      c.pivot.visible = s > 0.002;
      if (!c.pivot.visible) continue;
      carAt(c, c.win, P0, Q0); // (그땐 차가 서 있음)
      const e = ease(clamp01(u / 0.75));
      c.pivot.position.lerpVectors(P0, c.sink, e);
      c.pivot.quaternion.copy(Q0).premultiply(TW.setFromAxisAngle(c.foldAxis, -IN.fold * e));
      c.pivot.scale.setScalar(s);
    }
    // 로봇 부품: 차가 다 서면 차 속에 작게 웅크려 있음 → 제 차례에 밖으로 밀려 나오며 커지고 문처럼 젖혀져 제자리 (끝에 살짝 넘었다 딸깍)
    for (const r of robot.parts) {
      if (t < T0) { r.pivot.visible = false; continue; }
      r.pivot.visible = true;
      const k = smooth(0.1, 1, clamp01((t - r.win) / d));
      if (k >= 1) { r.pivot.position.copy(r.c); r.pivot.quaternion.identity(); r.pivot.scale.setScalar(1); continue; }
      const e = ease(k);
      r.pivot.position.lerpVectors(r.p0, r.c, e);
      r.pivot.quaternion.slerpQuaternions(r.q0, QI, e);
      r.pivot.scale.setScalar(IN.s + (1 - IN.s) * backOut(k));
    }
    // 가만히 선 로봇: 고개를 천천히 좌우로
    const idle = smooth(0.96, 1, t);
    if (idle > 0) {
      Q.setFromAxisAngle(vy, 0.22 * Math.sin(time * 0.45) * idle);
      for (const r of robot.parts) if (r.head && r.pivot.visible) { r.pivot.position.copy(r.c).sub(neck).applyQuaternion(Q).add(neck); r.pivot.quaternion.copy(Q); }
    }
    // 등 깜빡 (변신 시작 신호) · 다 되면 다시 한 번
    const blink = Math.max(Math.sin(Math.PI * clamp01(t / 0.05)), Math.sin(Math.PI * clamp01((t - 0.06) / 0.05)));
    for (const m of lights) m.emissiveIntensity = 2.2 * blink;
    lastT = t;
  }
  setT(0);
  const tris = [...car.parts, ...robot.parts].reduce((s, p) => s + p.tris, 0);
  return {
    root, car, robot, tris: Math.round(tris), setT,
    robotK: () => smooth(0.35, 0.85, lastT), // 로봇 쪽 (카메라가 올려다봄)
    standK: () => smooth(0.08, 0.24, lastT) * (1 - smooth(0.6, 0.85, lastT)), // 차가 꼬리로 서 있는 동안
    robotX: 0,
  };
}
