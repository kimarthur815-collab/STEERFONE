// 클래식 (v0.077): 트리포로 만든 흰 세단 ↔ 트리포로 만든 로봇 변신. setT(t): 0 차 ~ 1 로봇
// 사용자 결정: 차·로봇 모델은 트리포로 (사용자가 만들어 줌), 차 크기는 스포츠카와 비슷하게, 로봇은 클수록 OK,
//   "부품이 안에서 생겨도 되니 멋있게", 변신 방식은 Claude 마음대로
// 변신 (5초): 거울 접힘·등 깜빡 → 급브레이크처럼 코를 땅에 대고 뒤가 들려 코로 섬(로봇 키만큼) — 그 속엔 로봇이 웅크려 있음
//   → 아래(차 앞)부터 차 패널이 딸깍 떨어져 모로 서며 짝 로봇 부품 속으로 들어가고, 로봇 부품은 크기 그대로 미끄러져 나와 문처럼 젖혀지며 제자리(발 → 머리)
//   (v0.078 사용자 "부품이 공중에서 나오는데", v0.079 "차가 뛰어오르는 것·패널이 작아지는 것·로봇 부품이 커지는 것이 부자연스러움, 더 빠르게")
import * as THREE from 'three';
import { loadGLB, partsOf, tripoMaterial } from './tripo.js';
import { VERSION } from '../version.js';

export const CLASSIC = {
  carUrl: '../assets/classic/car.glb', robotUrl: '../assets/classic/robot.glb',
  carLength: 4.5, // 스포츠카(4.5m)와 비슷하게 — 바퀴 지름 64cm, 축간 2.66m
  robotHeight: 4.6, // 서 있는 차(4.5m)와 비슷한 키
  flip: [0.04, 0.3], // 차가 코로 서는 때
  fly: [0.3, 0.46, 0.22], // 부품 바꾸기: 시작 = fly[0] + fly[1] × (로봇 부품 높이 / 키), 길이 fly[2]
  // 차 속에 웅크린 로봇: 부품 자리를 가운데로 모으고(앞뒤 sx·좌우 sz) 위아래로 눌러(y0 + y × sy) 서 있는 차 몸(실내 쪽) 안에, 크기 s0 (나오며 1로 — 거의 그대로)
  // swing: 나올 때 젖혀지는 각(라디안), fold: 패널이 안으로 꺾이는 각, pop: 패널이 딸깍 떨어질 때 밖으로, squash: 붙으러 가며 조금 작아짐, footFold: 발끝 접힘
  inside: { dx: 0.05, sx: 0.5, sz: 0.6, y0: 1.25, sy: 0.65, s0: 0.9, swing: 0.45, fold: 0.5, pop: 0.05, squash: 0.22, footY: 0.75, footFold: 1.2, show: 0.08 },
};
// 차 부품 종류 (트리포 부품 이름 — 이 차 모델에만 맞음; 모델을 바꾸면 다시 봐야 함)
const CAR = {
  wheel: [2, 3, 4, 5, 6, 8, 11, 22, 16, 40, 44], // 타이어·휠 (돎)
  tire: [2, 3, 4, 5],
  trim: [0, 28, 64, 45, 54, 36, 31, 38, 18, 37, 39, 34, 58, 61, 52, 49, 29, 60, 65], // 검은 플라스틱 (그릴·밑·창틀)
  head: [35, 53], tail: [51, 62], // 앞등·뒷등 (깜빡임)
  mirror: { 19: 1, 20: -1 }, // 거울 (값 = 오른쪽(+z) +1 / 왼쪽 −1; 트리포 x → 게임 −z)
  plain: [43], // 번호판 (차 색을 바꿔도 흰색 그대로)
};
const ROBOT = { tire: [10, 11], head: [62, 16, 57, 27, 28] }; // 종아리 바퀴, 머리 (가만히 설 때 고개 돌림)
const num = (name) => +name.replace(/\D+/g, '');

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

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

// 부품 종류 (차·로봇 부품 기록에 kind·side·head를 붙임 — 미리보기·게임 같이 씀)
export function tagParts(car, robot) {
  for (const p of car.parts) {
    const n = num(p.name);
    p.n = n;
    p.mat = CAR.tire.includes(n) ? 'tire' : CAR.wheel.includes(n) ? 'wheel' : CAR.trim.includes(n) ? 'trim' : CAR.head.includes(n) ? 'head' : CAR.tail.includes(n) ? 'tail' : CAR.plain.includes(n) ? 'plain' : 'paint';
    p.kind = CAR.wheel.includes(n) ? 'wheel' : CAR.mirror[n] ? 'mirror' : 'body';
    p.side = CAR.mirror[n] || 0;
  }
  for (const p of robot.parts) { p.n = num(p.name); p.mat = ROBOT.tire.includes(p.n) ? 'tire' : 'armor'; p.head = ROBOT.head.includes(p.n); }
}

// 재질 (종류마다): 미리보기는 부품마다 제 텍스처, 게임은 아틀라스 한 장
export function classicMaterial(kind, map, tint = null) {
  switch (kind) {
    case 'tire': return tripoMaterial(map, { rough: 0.5, cc: 0, dark: { metal: 0, rough: 0.88, cc: 0 } });
    case 'wheel': return tripoMaterial(map, { rough: 0.28, cc: 0.4, dark: { metal: 0.6, rough: 0.45, cc: 0 } });
    case 'trim': return tripoMaterial(map, { rough: 0.42, cc: 0.3, dark: { metal: 0, rough: 0.55, cc: 0.15 } });
    case 'head': case 'tail': return tripoMaterial(map, { rough: 0.15, cc: 1, ccRough: 0.03, dark: { metal: 0, rough: 0.12, cc: 1 }, emissive: kind === 'head' ? 0xfff4e0 : 0xff2a1a });
    case 'rtire': return tripoMaterial(map, { rough: 0.3, cc: 0.4, dark: { metal: 0.15, rough: 0.72, cc: 0 } });
    case 'armor': return tripoMaterial(map, { rough: 0.36, cc: 0.7, ccRough: 0.1, dark: { metal: 0.62, rough: 0.4, cc: 0.1 }, tint }); // 흰 갑옷 + 짙은 쇠
    default: return tripoMaterial(map, { rough: 0.3, cc: 1, ccRough: 0.05, dark: { metal: 0, rough: 0.16, cc: 0.9 }, tint: kind === 'paint' ? tint : null }); // 페인트 (짙은 곳은 유리처럼)
  }
}

// ---------- 변신 (미리보기·게임 같이): 부품 기록(c 가운데·size 크기, 게임 좌표)으로 짝·차례를 한 번 정하고, apply(t)가 손잡이(부품마다 position·quaternion·scale·visible)를 움직임 ----------
export function makeTransform(car, robot) {
  // ---------- 차 자세: 급브레이크처럼 코(앞범퍼 아래 모서리)를 땅에 댄 채 뒤가 들려 올라가 코로 섬 (지붕이 앞(+x)을 봄) ----------
  // (v0.079 사용자 "차가 뛰어올라 서는 게 부자연스러움" → 뛰기·옆으로 구르기 없이 땅에서 굴러 섬, 끝에 살짝 넘었다 돌아와 균형)
  const ext = car.box.getSize(new THREE.Vector3()).multiplyScalar(0.5), cc = car.box.getCenter(new THREE.Vector3());
  const F = new THREE.Vector3(car.box.max.x, car.box.min.y, 0); // 코 아래 모서리 (돌 때 미끄러지지 않는 점)
  const qCar = new THREE.Quaternion(), vz = new THREE.Vector3(0, 0, 1), vy = new THREE.Vector3(0, 1, 0);
  const ONE = new THREE.Vector3(1, 1, 1), _k = new THREE.Vector3(), _p = new THREE.Vector3(), TF = new THREE.Matrix4().makeTranslation(-F.x, -F.y, 0);
  const standAngle = (t) => { // 0 → 1 (= 90°), 끝에 6° 넘었다 돌아옴
    const u = clamp01((t - CLASSIC.flip[0]) / (CLASSIC.flip[1] - CLASSIC.flip[0]));
    return ease(u) + 0.07 * Math.sin(Math.PI * smooth(0.55, 1, u));
  };
  const carPose = (t, out = new THREE.Matrix4()) => {
    qCar.setFromAxisAngle(vz, -(Math.PI / 2) * standAngle(t));
    // 코 모서리 F는 x 그대로, 차에서 가장 낮은 점(모서리 8개 중)이 땅에 닿게 높이 맞춤 (처음엔 앞바퀴, 곧 코 모서리)
    let low = Infinity;
    for (let i = 0; i < 8; i++) { _k.set(cc.x + (i & 1 ? ext.x : -ext.x), cc.y + (i & 2 ? ext.y : -ext.y), i & 4 ? ext.z : -ext.z).sub(F).applyQuaternion(qCar); low = Math.min(low, _k.y); }
    _p.set(F.x, -low, 0);
    return out.compose(_p, qCar, ONE).multiply(TF);
  };
  // ---------- 로봇: 서 있는 차 한가운데에 섬. 차가 서면 그 속에 웅크려 있음 (크기 그대로, 가운데로 모이고 위아래로 눌려서) ----------
  // (v0.079 사용자 "로봇 부품이 커지며 나오는 게 부자연스러움" → 크기는 안 바뀌고 미끄러지며 젖혀져 나옴: 다리는 아래로 뻗고 팔은 밖으로)
  const stand = carPose(1);
  const vb = new THREE.Box3();
  for (const p of car.parts) vb.expandByPoint(_k.copy(p.c).applyMatrix4(stand));
  const AX = (vb.min.x + vb.max.x) / 2 + CLASSIC.inside.dx; // 로봇 가운데 x (서 있는 차 가운데)
  const IN = CLASSIC.inside, H = CLASSIC.robotHeight, T0 = CLASSIC.flip[1];
  robot.parts.forEach((r) => {
    r.c = r.c.clone(); r.c.x += AX; // (로봇 자리 — 게임은 그 자리를 다시 차 가운데로 옮김)
    r.p0 = new THREE.Vector3(AX + (r.c.x - AX) * IN.sx, IN.y0 + r.c.y * IN.sy, r.c.z * IN.sz);
    const out = new THREE.Vector3(r.c.x - r.p0.x, 0, r.c.z - r.p0.z);
    r.q0 = new THREE.Quaternion();
    if (out.lengthSq() > 1e-6) r.q0.setFromAxisAngle(out.normalize().cross(vy).normalize(), IN.swing); // (윗부분이 안쪽으로 기울어 있음)
    // 발·발목: 발끝을 위로 접고 있다가 나오며 땅으로 펴짐 (길쭉한 발이 차 밖으로 삐져나오지 않게)
    if (r.c.y < IN.footY) r.q0.premultiply(new THREE.Quaternion().setFromAxisAngle(vz, IN.footFold));
  });
  // ---------- 짝 짓기: 서 있는 차의 패널 ↔ 가까운 로봇 부품 (패널은 그 부품에 붙어 그 속으로 들어감) ----------
  const cs = car.parts.map((p) => p.c.clone().applyMatrix4(stand)), diag = (v) => v.length();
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
  robot.parts.forEach((r, i) => {
    const jit = ((i * 37) % 11) / 11 - 0.5; // 조금씩 어긋나게 (같은 높이 부품이 한꺼번에 안 나오게)
    r.win = CLASSIC.fly[0] + CLASSIC.fly[1] * clamp01(r.c.y / H) + 0.015 * jit;
  });
  // 차 패널: 짝 로봇 부품이 나오기 조금 전에 딸깍 떨어져(밖으로 살짝) 안으로 조금 꺾이며 그 부품 쪽으로 붙어 그 속으로 들어감
  car.parts.forEach((c, i) => {
    const r = c.to;
    c.win = (r ? r.win : CLASSIC.fly[0] + CLASSIC.fly[1] * clamp01(cs[i].y / H)) - 0.02;
    c.sink = r ? r.c.clone().add(new THREE.Vector3(-0.08, 0, 0)) : new THREE.Vector3(AX - 0.2, cs[i].y, cs[i].z * 0.4);
    const out = cs[i].clone().sub(new THREE.Vector3(AX, cs[i].y, 0)); out.y = 0;
    c.out = out.lengthSq() > 1e-6 ? out.normalize() : new THREE.Vector3(1, 0, 0);
    c.foldAxis = c.out.clone().cross(vy).normalize(); // (바깥 방향 × 위: 이 축으로 돌면 판 위쪽이 안으로 꺾임)
  });
  const neck = new THREE.Vector3(AX, 0.885 * H, 0);
  // ---------- 한 순간 ----------
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), HG = new THREE.Vector3();
  const P0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), TW = new THREE.Quaternion(), QI = new THREE.Quaternion(), TP = new THREE.Vector3();
  let poseT = NaN;
  const NO_DRIVE = { spin: 0, steer: 0 };
  // 차에 붙어 있는 부품의 자리·돌림 (바퀴 돎·거울 접힘 포함). drive: 달릴 때 바퀴 (게임) — spin 굴린 각(누적), steer 앞바퀴 각(+ 왼쪽)
  const carAt = (p, t, outP, outQ, drive) => {
    if (t !== poseT) { carPose(t, M); poseT = t; }
    const lq = Q2.identity();
    outP.copy(p.c);
    if (p.kind === 'wheel') {
      lq.setFromAxisAngle(vz, -drive.spin - 9 * clamp01((t - 0.04) / 0.4) ** 1.5); // (뒤가 들리면 헛돎)
      if (p.c.x > 0 && drive.steer) lq.premultiply(Q3.setFromAxisAngle(vy, drive.steer));
    } else if (p.kind === 'mirror') {
      const a = -p.side * 1.2 * smooth(0.01, 0.07, t), hinge = HG.set(p.c.x, p.c.y, p.c.z - p.side * p.size.z * 0.45);
      lq.setFromAxisAngle(vy, a);
      outP.sub(hinge).applyQuaternion(lq).add(hinge);
    }
    outP.applyMatrix4(M);
    outQ.copy(qCar).multiply(lq);
  };
  const hide = (o) => { o.visible = false; o.scale.setScalar(0); };
  // carT[i] · robotT[j]: car.parts · robot.parts 차례대로의 손잡이 (미리보기 = 부품 그룹, 게임 = 뼈)
  // pose (게임 v0.080 달리기): 로봇 부품마다 서 있을 자리·돌림 { pos[j] (로봇을 옮기기 전 좌표), quat[j] } — 없으면 차렷 (+ 고개 돌림)
  function apply(t, time, carT, robotT, drive = NO_DRIVE, pose = null) {
    t = clamp01(t);
    const d = CLASSIC.fly[2];
    // 차 패널: 제 차례 전엔 차에 붙어 있음 → 딸깍 떨어져 안으로 꺾이며 짝 로봇 부품 속으로 (조금만 작아지다가 다 들어갈 즈음에야 줄어듦)
    car.parts.forEach((c, i) => {
      const o = carT[i], u = clamp01((t - c.win) / d);
      if (u <= 0) { carAt(c, t, P, Q, drive); o.position.copy(P); o.quaternion.copy(Q); o.scale.setScalar(1); o.visible = true; return; }
      const s = (1 - IN.squash * smooth(0.15, 0.6, u)) * (1 - smooth(0.62, 0.9, u));
      if (s <= 0.002) { hide(o); return; }
      o.visible = true;
      carAt(c, c.win, P0, Q0, drive); // (그땐 차가 서 있음)
      const e = ease(smooth(0.1, 0.85, u));
      o.position.lerpVectors(P0, c.sink, e).addScaledVector(c.out, IN.pop * Math.sin(Math.PI * smooth(0, 0.35, u)));
      o.quaternion.copy(Q0).premultiply(TW.setFromAxisAngle(c.foldAxis, -IN.fold * e));
      o.scale.setScalar(s);
    });
    // 로봇 부품: 차가 다 서면 차 속에 웅크려 있음 → 제 차례에 미끄러져 나오며 문처럼 젖혀져 제자리 (크기 그대로)
    robot.parts.forEach((r, j) => {
      const o = robotT[j];
      if (t < Math.max(T0, r.win - IN.show)) { hide(o); return; } // (제 차례 조금 전부터 — 그 전엔 차 속에 숨어 있음)
      o.visible = true;
      const tp = pose ? TP.copy(pose.pos[j]).setX(pose.pos[j].x + AX) : r.c, tq = pose ? pose.quat[j] : QI;
      const k = smooth(0, 0.9, clamp01((t - r.win) / d));
      if (k >= 1) { o.position.copy(tp); o.quaternion.copy(tq); o.scale.setScalar(1); return; }
      const e = ease(k);
      o.position.lerpVectors(r.p0, tp, e);
      o.quaternion.slerpQuaternions(r.q0, tq, e);
      o.scale.setScalar(IN.s0 + (1 - IN.s0) * e);
    });
    // 가만히 선 로봇: 고개를 천천히 좌우로
    const idle = pose ? 0 : smooth(0.96, 1, t);
    if (idle > 0) {
      Q.setFromAxisAngle(vy, 0.22 * Math.sin(time * 0.45) * idle);
      robot.parts.forEach((r, j) => { const o = robotT[j]; if (r.head && o.visible) { o.position.copy(r.c).sub(neck).applyQuaternion(Q).add(neck); o.quaternion.copy(Q); } });
    }
  }
  return {
    apply, robotX: AX,
    robotK: (t) => smooth(0.35, 0.85, t), // 로봇 쪽 (카메라가 올려다봄)
    standK: (t) => smooth(0.06, 0.26, t) * (1 - smooth(0.6, 0.85, t)), // 차가 코로 서 있는 동안
  };
}

export async function buildClassic(onProgress = () => {}, { carUrl = `${CLASSIC.carUrl}?v=${VERSION}`, robotUrl = `${CLASSIC.robotUrl}?v=${VERSION}` } = {}) {
  const got = [0, 0], tot = [1, 1];
  const prog = (k) => (e) => { if (e.total) { got[k] = e.loaded; tot[k] = e.total; } onProgress((got[0] + got[1]) / (tot[0] + tot[1])); };
  const [cg, rg] = await Promise.all([loadGLB(carUrl, prog(0)), loadGLB(robotUrl, prog(1))]);
  const car = partsOf(cg, { length: CLASSIC.carLength });
  const robot = partsOf(rg, { height: CLASSIC.robotHeight });
  const root = new THREE.Group(); root.name = 'classic';
  tagParts(car, robot);
  // ---------- 재질 (부품마다 제 텍스처) ----------
  const lights = [];
  for (const p of car.parts) {
    const mat = classicMaterial(p.mat, p.mesh.material.map);
    if (p.mat === 'head' || p.mat === 'tail') lights.push(mat);
    p.mesh.material.dispose(); p.mesh.material = mat;
    root.add(p.pivot);
  }
  for (const p of robot.parts) {
    const mat = classicMaterial(p.mat === 'tire' ? 'rtire' : 'armor', p.mesh.material.map);
    p.mesh.material.dispose(); p.mesh.material = mat;
    p.pivot.visible = false;
    root.add(p.pivot);
  }
  const tf = makeTransform(car, robot);
  const carT = car.parts.map((p) => p.pivot), robotT = robot.parts.map((p) => p.pivot);
  let lastT = 0;
  function setT(t, time = 0) {
    t = clamp01(t);
    tf.apply(t, time, carT, robotT);
    // 등 깜빡 (변신 시작 신호)
    const blink = Math.max(Math.sin(Math.PI * clamp01(t / 0.05)), Math.sin(Math.PI * clamp01((t - 0.06) / 0.05)));
    for (const m of lights) m.emissiveIntensity = 2.2 * blink;
    lastT = t;
  }
  setT(0);
  const tris = [...car.parts, ...robot.parts].reduce((s, p) => s + p.tris, 0);
  return {
    root, car, robot, tris: Math.round(tris), setT,
    robotK: () => tf.robotK(lastT), // 로봇 쪽 (카메라가 올려다봄)
    standK: () => tf.standK(lastT), // 차가 코로 서 있는 동안
    robotX: tf.robotX, // 로봇이 서는 곳 (서 있는 차 가운데 — 차 앞쪽)
  };
}
