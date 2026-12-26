// 맵 밖으로 떨어진 차의 3D 강체 (v0.038 사용자 요청 "가드레일 박고 땅에 떨어지면서 구를 때 너무 물리엔진을 무시하는 것 같고 부자연스러워")
// 예전엔 구르는 빠르기를 정해 두고 돌리다 땅에 닿으면 0·180°로 끌어당겼음 → 이젠 무게·관성·땅 닿는 점마다 충격·마찰로 저절로 구름
// 좌표: 게임 물리와 같음 (X 동, Y 북, Z 위, m). 몸 좌표 = (앞 f, 왼쪽 l, 위 u), 원점 = 무게중심
// 땅은 track.groundAt(x, y) — 무게중심 둘레 세 점으로 기운 평면을 만들어 씀. 0 아래(바다)는 물 위 0에서 뜨고 물에 막힘
// 순수 JS (three.js 없음: 물리·테스트가 같이 씀)

import { OVER, TOPS } from './over.js';

export const TUMBLE = {
  inertia: [560, 2200, 2400], // 몸 축 관성 (앞뒤 축으로 구름·옆 축으로 앞뒤 뒤집힘·위 축으로 돎, kg·m²) — 4.5×1.9×1.2m 상자 1350kg
  cg: 0.4, // 무게중심 높이 (바퀴 바닥에서, 물리 CAR.cgHeight)
  wheelK: 70000, wheelC: 6000, // 바퀴(서스펜션) 하나: 스프링 N/m · 댐퍼 N·s/m
  plow: 0.14, plowMax: 1.6, plowFrom: 5, // 흙·풀·모래에서 옆으로 초속 5m 넘게 미끄러지면 바퀴가 파고들어 마찰이 커짐 (1m/s마다 +0.14, 최대 +1.6) → 걸려 넘어감
  body: [0.45, 0.55, 0.6, 0.4, 0.65, 0.12, 0.5], // 몸통이 땅에 끌릴 때 마찰 (도로·풀·모래·물속·자갈)
  bounce: 0.22, bounceMin: 2, // 몸통이 땅에 부딪혀 튀는 정도 (초속 2m 밑은 안 튐 — 바닥에서 떨지 않게)
  drag: 0.45, spinDrag: 0.15, // 공기 (½ρC·A, 1/s) — 운전 중엔 차 값(CAR.drag)
  buoy: 2.0, waterLin: 40, waterQuad: 8, // 물: 점마다 잠긴 만큼(0.5m에 다) 뜨는 힘 (다 잠기면 무게의 2배 → 약 0.75m 깊이부터 뜸), 물 저항 N·s/m + N·s²/m²
  hitMin: 4, hitK: 1.25, // 몸통이 초속 4m 넘게 부딪히면 화면 흔들림·소리 (가드레일·벽·나무는 그 세기로 손상, 땅은 v0.046부터 잃은 에너지로 — car.js fly)
  lowU: -0.2, roofU: 0.7, // (v0.046) 몸 좌표 높이: 이보다 낮은 점 = 바닥 귀퉁이 (쾅 떨어질 때만 손상), 높은 점 = 지붕·윙 끝
  // (v0.050 사용자 요청 "사이드 드리프트할 때 빠르면 너무 굴러떨어지는데 좀 덜 하게" → 사용자 결정 '떨어져도 덜 구르게만', 가드레일은 그대로 뚫림)
  //   가드레일을 뚫고 나갈 때 처음 기울어짐: 바깥쪽으로 구르는 빠르기 rad/s = 0.06 + 속도(m/s)×0.006 (최대 0.45 — 예전 0.15 + ×0.015, 최대 1.2),
  //   앞이 숙여지는 빠르기 0.05 + ×0.002 (예전 0.1 + ×0.004), 튀어 오름 0.2 + ×0.01 m/s (예전 0.3 + ×0.015)
  exitRoll: [0.06, 0.006, 0.45], exitPitch: [0.05, 0.002], exitUp: [0.2, 0.01],
  //   떨어지는 공중(가드레일을 뚫고 나간 뒤 또는 0.3초 넘게 뜸)에선 구름·앞뒤 돎이 1초에 e^−2.2로 줄고, 기운 만큼(sin) 바로 서는 쪽으로 6 rad/s² 돌림 (돎은 그대로),
  //   가드레일을 뚫고 나간 뒤 exitT초 동안, 그리고 0.3초 넘게 떴다가 내려앉으면 landT초 동안: 옆으로 미끄러져도 바퀴가 25%만 파고들고,
  //   구름이 1초에 e^−landRoll로 줄고, 덜 기울었으면(위쪽이 아직 위를 보면) 바로 서는 쪽으로 landRight rad/s² 돌림
  //   (뚫고 나간 뒤 5초 안엔 옆으로 초속 6m 넘게 미끄러지는 동안 계속 — 떨어지며 옆으로 미끄러지는 게 끝날 때까지)
  airDamp: 2.2, airRight: 6, landAir: 0.3, landT: 0.8, exitT: 2.2, exitMax: 5, exitSlip: 6, landPlow: 0.25, landRoll: 3, landRight: 3,
  // v0.040 맵 밖 운전 (사용자 요청 "맵 나가도 어디 부딫히는거만 아니면 관찮게", 지름길): 바퀴마다 핸들·엔진·브레이크·사이드
  // (v0.043 사용자 질문 "맵 밖에서 커브 불편" → 도로 물리와 같은 타이어 모양·자세 보조: 미끄럼 각 peak에서 가장 세고 넘으면 조금 빠짐)
  peak: [0.12, 0.11], shape: 1.2, // 앞·뒤 타이어 힘이 최대가 되는 미끄럼 각 (rad), 모양 (CAR와 같음)
  assist: 6, assistSlip: 4, // 자세 보조 (CAR와 같음): 뒤가 4° 넘게 미끄러지며 핸들보다 더 돌면 되돌림 (1/s)
  slide: [5, 14, 25], // (v0.209 드리프트) 바라는 각으로 가는 빠르기 1/s, 도는 힘 1/s (최대 rad/s²)
  circle: 0.25, // 운전 중 가속·제동이 옆 접지를 줄이는 정도 (CAR.frictionCircle과 같음 — 예전엔 원 전체라 가속하면 뒤가 쉽게 빠졌음)
  mu: [1.35, 0.8, 0.62, 0.55, 0.5, 0.5, 0.62], // 접지 (도로·풀·모래·물속 모래·자갈 — v0.044 서킷 자갈밭)
  rollRes: [0.015, 0.035, 0.11, 0.08, 0.18, 0.012, 0.1], // 굴림 저항 (바퀴 무게 비율) — 모래는 푹푹 빠져 무거움
  gravelDrag: 120, // (v0.044 서킷 자갈밭: 차를 세우려고 만든 곳) 빠를수록 더 빠져 서는 힘 N·s/m (바퀴 하나) → 시속 100km로 들어가면 약 50m, 200km면 약 120m에 섬. 느리면 천천히 빠져나올 수 있음
  rail: [0.05, 0.25, -0.1, 0.85], // 가드레일: 안쪽 면 W−0.05, 바깥 면 W+0.25 (m), 높이 도로 위 −0.1 ~ 0.85m
  railBounce: 0.2, railFric: 0.35, obstBounce: 0.15, obstFric: 0.9, // 가드레일·나무·바위·기둥에 부딪힐 때 튕김·마찰 (나무는 범퍼가 찌그러지며 파고들어 잘 안 미끄러짐)
  // (v0.044 서킷) 벽: 타이어 벽은 무르게 (덜 튕기고 몸통을 잡음, 손상 80%), 콘크리트 벽은 가드레일처럼. 높이 = 철망까지
  tire: { bounce: 0.12, fric: 0.55, dmg: 0.8 }, wall: { bounce: 0.22, fric: 0.35, dmg: 1 }, barH: 4.2,
  bushDrag: 450, bushMax: 6000, // 덤불을 지나가면 느려짐 (N·s/m, 최대 N)
  far: 350, farK: 20000, farC: 4000, // 코스에서 350m 넘게 멀어지면 되밀림 (보이지 않는 벽)
};

// 차 모양 점 (모델 좌표: x 오른쪽, y 위 (바퀴 바닥 0), z 뒤) — 바퀴 4 + 몸통 (범퍼 아래·어깨·코·꼬리·지붕·날개)
const WHEELS = [[0.8, -0.045, -1.2], [-0.8, -0.045, -1.2], [0.8, -0.045, 1.4], [-0.8, -0.045, 1.4]];
const BODY = [
  [0.88, 0.12, -2.2], [-0.88, 0.12, -2.2], [0.88, 0.15, 2.2], [-0.88, 0.15, 2.2], // 앞뒤 아래 귀퉁이
  [0.7, 0.6, -2.25], [-0.7, 0.6, -2.25], [0.82, 0.92, 2.25], [-0.82, 0.92, 2.25], // 코·꼬리 위
  [0.97, 0.7, -1.2], [-0.97, 0.7, -1.2], [0.97, 0.74, 1.4], [-0.97, 0.74, 1.4], // 펜더 어깨 (바퀴 위)
  [0.97, 0.3, -1.2], [-0.97, 0.3, -1.2], [0.97, 0.3, 1.4], [-0.97, 0.3, 1.4], // 바퀴 옆 (옆으로 누우면 바퀴·문턱으로 섬)
  [0.95, 0.45, 0.1], [-0.95, 0.45, 0.1], // 문 가운데
  [0.62, 1.2, -0.25], [-0.62, 1.2, -0.25], [0.62, 1.19, 0.8], [-0.62, 1.19, 0.8], // 지붕 네 귀
  [0.78, 0.95, -0.45], [-0.78, 0.95, -0.45], // 앞유리 아래 귀 (A필러)
  [0.85, 1.16, 1.95], [-0.85, 1.16, 1.95], // 리어 윙 끝
];
// 모델 좌표 → 몸 좌표 (앞, 왼쪽, 위 − 무게중심)
const toBody = (p) => [-p[2], -p[0], p[1] - TUMBLE.cg];
const WB = WHEELS.map(toBody), BB = BODY.map(toBody), ALL = WB.concat(BB);
const BOX = [2.25, 0.95, 0.12 - 0.4, 0.3 - 0.4]; // 몸통 상자 (몸 좌표): 앞뒤 반, 옆 반, 바닥 높이, 부딪히는 높이 (범퍼, 무게중심 기준) // 바퀴 먼저 (0 앞오른쪽 · 1 앞왼쪽 · 2 뒤오른쪽 · 3 뒤왼쪽)

// (v0.095) 말 모양: 발 네 자리는 바퀴와 같은 앞뒤 자리(달리는 느낌이 같게) + 좁은 몸통. 구르지 않음 (아래 horse)
const HW = [[0.4, -0.045, -1.2], [-0.4, -0.045, -1.2], [0.4, -0.045, 1.4], [-0.4, -0.045, 1.4]].map(toBody);
const HB = [[0.4, 0.45, -1.45], [-0.4, 0.45, -1.45], [0.4, 0.45, 1.45], [-0.4, 0.45, 1.45], [0.5, 0.8, 0], [-0.5, 0.8, 0], [0, 1.9, -1.2], [0, 1.6, 0.6]].map(toBody);
// (v0.133) 마라토너 모양: 발 자리는 말처럼 (조종감이 같게) + 사람 몸통
const UB = [[0.25, 0.4, -0.2], [-0.25, 0.4, -0.2], [0.25, 0.4, 0.2], [-0.25, 0.4, 0.2], [0.25, 1.1, 0], [-0.25, 1.1, 0], [0, 1.7, 0]].map(toBody);
const RUN_SHAPE = { WB: HW, ALL: HW.concat(UB), BOX: [0.3, 0.3, 0.1 - 0.4, 0.6 - 0.4] };
// (v0.131) RC카 모양 (1m): 무게중심이 낮고 가벼운 몸통 관성으로 잘 구름. 도는 성질(조향)만 큰 차와 같게 — 타이어 힘의 팔을 큰 차 바퀴 자리로 셈 (조종감이 도로 물리와 같게)
const RCG = 0.13, rb = (p) => [-p[2], -p[0], p[1] - RCG];
const RW = [[0.28, -0.01, -0.35], [-0.28, -0.01, -0.35], [0.28, -0.01, 0.3], [-0.28, -0.01, 0.3]].map(rb);
const RB = [
  [0.24, 0.05, -0.5], [-0.24, 0.05, -0.5], [0.18, 0.06, 0.45], [-0.18, 0.06, 0.45], // 앞뒤 아래
  [0.335, 0.11, -0.45], [-0.335, 0.11, -0.45], [0.335, 0.11, 0.41], [-0.335, 0.11, 0.41], // 바퀴 끝
  [0.33, 0.215, -0.35], [-0.33, 0.215, -0.35], [0.33, 0.215, 0.3], [-0.33, 0.215, 0.3], // 바퀴 위
  [0.1, 0.29, 0.05], [-0.1, 0.29, 0.05], [0.23, 0.36, 0.48], [-0.23, 0.36, 0.48], // 지붕·날개
].map(rb);
const RC_SHAPE = { WB: RW, ALL: RW.concat(RB), BOX: [0.5, 0.33, 0.05 - RCG, 0.12 - RCG], cg: RCG, I: [45, 95, 130], yawI: 2400, arm: [1.2, -1.4], spin: 14, lowU: -0.06, roofU: 0.14, wheelsX: [0.35, -0.3] };
// 오토바이: 바퀴 자리는 말처럼 (조종감이 같게) + 낮고 좁은 몸통
const KB = [[0.36, 0.95, -0.55], [-0.36, 0.95, -0.55], [0.2, 0.3, -1.0], [-0.2, 0.3, -1.0], [0.2, 0.4, 1.0], [-0.2, 0.4, 1.0], [0, 1.5, 0.3]].map(toBody);
const BIKE_SHAPE = { WB: HW, ALL: HW.concat(KB), BOX: [1.05, 0.36, 0.15 - 0.4, 0.5 - 0.4] };
const CAR_SHAPE = { WB, ALL, BOX }, HORSE_SHAPE = { WB: HW, ALL: HW.concat(HB), BOX: [1.45, 0.45, 0.2 - 0.4, 0.6 - 0.4] };

// ---------- 작은 벡터·사원수 ----------
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// 사원수 [w, x, y, z] → 회전 행렬 열 (몸 → 세상): [앞, 왼쪽, 위]
function axes(q) {
  const [w, x, y, z] = q;
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}
function fromAxes(f, l, u) { // 열 f, l, u → 사원수
  const m00 = f[0], m11 = l[1], m22 = u[2], tr = m00 + m11 + m22;
  let w, x, y, z;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (l[2] - u[1]) / s; y = (u[0] - f[2]) / s; z = (f[1] - l[0]) / s; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (l[2] - u[1]) / s; x = s / 4; y = (l[0] + f[1]) / s; z = (u[0] + f[2]) / s; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (u[0] - f[2]) / s; x = (l[0] + f[1]) / s; y = s / 4; z = (u[1] + l[2]) / s; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (f[1] - l[0]) / s; x = (u[0] + f[2]) / s; y = (u[1] + l[2]) / s; z = s / 4; }
  const n = Math.hypot(w, x, y, z);
  return [w / n, x / n, y / n, z / n];
}
const toWorld = (A, b) => [A[0][0] * b[0] + A[1][0] * b[1] + A[2][0] * b[2], A[0][1] * b[0] + A[1][1] * b[1] + A[2][1] * b[2], A[0][2] * b[0] + A[1][2] * b[1] + A[2][2] * b[2]];
const toLocal = (A, w) => [dot(A[0], w), dot(A[1], w), dot(A[2], w)];

export class Tumble {
  // car: 떨어지기 시작하는 차 (x·y·z = 바퀴 바닥 기준점, heading·pitch·roll, u·v·r, 세상 속도는 vel로)
  constructor(car, vel, spin = [0, 0, 0]) {
    const h = car.heading, p = car.pitch || 0, ch = Math.cos(h), sh = Math.sin(h), cp = Math.cos(p), sp = Math.sin(p);
    const f = [ch * cp, sh * cp, sp], l0 = [-sh, ch, 0];
    let u = cross(f, l0);
    const rl = car.roll || 0; // (지금은 0)
    let l = l0;
    if (rl) { const c = Math.cos(rl), s = Math.sin(rl); l = add(scl(l0, c), u, s); u = cross(f, l); }
    this.q = fromAxes(f, l, u);
    this.cg = car.kind === 'rc' ? RCG : TUMBLE.cg;
    this.p = add([car.x, car.y, car.z], u, this.cg); // 무게중심
    this.v = vel.slice();
    this.w = add([0, 0, car.r || 0], toWorld(axes(this.q), spin)); // 세상 각속도 (+ 몸 축 회전 spin)
    this.horse = car.kind === 'horse' || car.kind === 'runner' || car.kind === 'sled' || car.kind === 'bike'; this.bike = car.kind === 'bike'; this.sled = car.kind === 'sled'; // (v0.095) 험지에서도 도로 접지, 늘 바로 섬
    this.offRoll = (car.p && car.p.offRoll) || 1; // (v0.098) 탈것마다 맵 밖 굴림 저항
    this.rc = car.kind === 'rc';
    this.shape = car.kind === 'runner' ? RUN_SHAPE : this.bike ? BIKE_SHAPE : this.horse ? HORSE_SHAPE : this.rc ? RC_SHAPE : CAR_SHAPE;
    this.hits = []; // 이번 스텝 세게 부딪힌 곳 [앞, 왼쪽, 세기, 손상 배율, 땅이면 1] (손상용)
    this.hint = car.hint ?? -1; // 가까운 도로 찾기 (코스 표본 번호)
    this.ctl = null; this.onRail = null; this.wheelsOn = 0; this.wheelsRoad = 0; this.sub = 0; this.upDot = 1;
  }

  // 땅 찾기: track.ground(makeGround)가 있으면 도로·갓길 비탈·지형·바다 + 종류, 없으면 track.groundAt (테스트용 단순 땅)
  // 가까운 도로는 무게중심에서 한 번 찾아 두고(멀면 4스텝에 한 번) 점마다 직선으로 옮겨 씀
  _groundFn(track) {
    const gr = track && track.ground;
    if (gr) {
      const reach = track.groundReach || track.wallHalf + 8, far = this._q && Math.abs(this._q.d) > reach;
      if (!this._q || !far || (this._qn = (this._qn || 0) + 1) % 4 === 0) {
        this._q = gr.near(this.p[0], this.p[1], this.p[2] - this.cg, this.hint ?? -1, this._q || {});
        this.hint = this._q.i;
      }
      const q = Math.abs(this._q.d) < (track.groundReach || track.wallHalf + 8) ? this._q : null, zRef = this.p[2] - this.cg;
      return (x, y, out) => gr.at(x, y, q, out, zRef);
    }
    const g = track && track.groundAt;
    this._q = null;
    return (x, y, out) => { const h = g ? g(x, y) : -1e9; out.h = h; out.kind = h < 0 ? 3 : 1; out.d = Infinity; out.rz = 0; return out; };
  }

  // dt초 (물리 1/240초 그대로). this.ctl = 운전 { delta 앞바퀴 각, drive 뒷바퀴 미는 힘 N, brake 브레이크 힘 N, slip 드리프트로 버틸 각(없으면 null), df [앞, 뒤] 다운포스 N, drag } — 없으면 굴러가기만
  step(dt, track, m) {
    const { WB, ALL, BOX } = this.shape, horse = this.horse;
    const rc = this.rc ? this.shape : null, lowU = rc ? rc.lowU : TUMBLE.lowU, roofU = rc ? rc.roofU : TUMBLE.roofU;
    const T = TUMBLE, A = axes(this.q), I = rc ? rc.I : T.inertia, ctl = this.ctl || null;
    const invIw = (vec) => { const b = toLocal(A, vec); return toWorld(A, [b[0] / I[0], b[1] / I[1], b[2] / I[2]]); };
    const gAt = this._groundFn(track), gi = this._gi || (this._gi = {});
    // 땅 기울기 (무게중심 둘레 네 곳) → 닿는 면 방향
    const x = this.p[0], y = this.p[1];
    gAt(x, y, gi);
    this.kind = gi.kind; this.dRoad = gi.d; const gh = gi.h;
    let n = [0, 0, 1];
    if (gi.h > -1e8) {
      // (v0.074) 두 점 중 하나는 도로(종류 0)인데 다른 하나는 도로 끝 밖으로 뚝 떨어진 땅이면(점프대 틈·다리 끝) 그 방향은 평평하게 —
      //   아니면 면이 크게 기울어 끝에 닿은 차를 벽처럼 뒤로 밀침
      const dh = (ax, ay, bx, by) => {
        gAt(ax, ay, gi); const ha = gi.h, ka = gi.kind;
        gAt(bx, by, gi); const hb = gi.h, kb = gi.kind;
        return (ka === 0 && kb !== 0 && hb < ha - 0.5) || (kb === 0 && ka !== 0 && ha < hb - 0.5) ? 0 : ha - hb;
      };
      const e = 1.5, gx = dh(x + e, y, x - e, y) / (2 * e), gy = dh(x, y + e, x, y - e) / (2 * e);
      n = norm([-gx, -gy, 1]);
    }
    // 닿는 점마다 (바퀴 4 + 몸통): 세상 위치·땅 높이·종류·도로 옆 거리
    const P = this._P || (this._P = ALL.map(() => ({ r: null, pt: null, h: 0, kind: 1, d: 0, rz: 0 })));
    for (let i = 0; i < ALL.length; i++) {
      const Pi = P[i]; Pi.r = toWorld(A, ALL[i]); Pi.pt = add(this.p, Pi.r);
      gAt(Pi.pt[0], Pi.pt[1], gi); Pi.h = gi.h; Pi.kind = gi.kind; Pi.d = gi.d; Pi.rz = gi.rz;
    }
    const hop = this.hop; // (v0.147 점프대) 묵직하게: 뜬 동안 중력을 키우고, 너무 세게 솟으면 눌러 줌. 바퀴가 다시 닿으면 끝
    if (hop) { hop.t += dt; if (this.air) hop.air += dt; else if (hop.air > 0.2) this.hop = null; }
    let F = [0, 0, -9.81 * m * (this.hop ? hop.g : 1)], tau = [0, 0, 0];
    if (this.hop && this.air) {
      const lim = hop.vz - 9.81 * hop.g * hop.t; if (this.v[2] > lim) this.v[2] = Math.max(lim, this.v[2] - 75 * dt);
      const vh = Math.hypot(this.v[0], this.v[1]), fly = Math.max(-0.17, Math.min(0.26, Math.atan2(this.v[2], Math.max(5, vh)) * 0.8)),
        tt = (this.p[2] - this.cg - gh) / Math.max(1, -this.v[2]), kl = this.v[2] < 0 && !this.rc ? Math.max(0, Math.min(1, (0.42 - tt) / 0.22)) : 0, road = Math.atan(-(n[0] * A[0][0] + n[1] * A[0][1]) / n[2]) + 0.015, // 닿기 직전엔 길 기울기에 맞춤 (앞이 먼저 박히지 않게)
        rate = (fly + (road - fly) * kl - Math.asin(Math.max(-1, Math.min(1, A[0][2])))) * (7 + 5 * kl); // 앞머리가 나는 쪽을 봄
      this.w = add(this.w, A[1], (-rate - dot(this.w, A[1])) * (1 - Math.exp(-dt * 12)));
    }
    const sp = len(this.v);
    F = add(F, this.v, -(ctl ? ctl.drag : T.drag) * sp);
    if (ctl && ctl.df) { // 다운포스 (앞·뒤 축에서 차 아래로)
      const down = scl(A[2], -1);
      for (const [k, at] of rc ? [[0, [rc.wheelsX[0], 0, 0]], [1, [rc.wheelsX[1], 0, 0]]] : [[0, [1.2, 0, -T.cg]], [1, [-1.4, 0, -T.cg]]]) { const f = scl(down, ctl.df[k]); F = add(F, f); tau = add(tau, cross(toWorld(A, at), f)); }
    }
    // 바퀴: 서스펜션 스프링·댐퍼 + 타이어 (구르는 쪽은 엔진·브레이크, 옆은 미끄럼 각만큼, 땅마다 접지) — 차가 바로 섰을 때만
    const upDot = dot(A[2], n);
    const wc = this.wc || (this.wc = WB.map(() => ({ on: false, kind: 1, sub: 0, slip: 0, x: 0, y: 0, h: 0 })));
    this.wheelsOn = 0; this.wheelsRoad = 0;
    const hold = !!ctl && ctl.slip !== null && ctl.slip !== undefined; // (v0.209) 드리프트로 버티는 중 (바퀴가 땅에 안 파고듦 → 안 걸려 넘어감)
    for (let i = 0; i < 4; i++) {
      const Pi = P[i], w = wc[i];
      w.x = Pi.pt[0]; w.y = Pi.pt[1]; w.h = Pi.h; w.kind = Pi.kind; w.sub = Pi.h < 0 ? Math.max(0, -Pi.pt[2]) : 0; w.slip = 0;
      const depth = (Pi.h - Pi.pt[2]) * n[2];
      w.on = depth > -0.04 && upDot > 0.25;
      if (upDot <= 0.25 || depth <= 0) continue;
      const vp = add(this.v, cross(this.w, Pi.r)), vn = dot(vp, n);
      const Fn = Math.max(0, T.wheelK * depth - T.wheelC * vn) * Math.min(1, (upDot - 0.25) / 0.35);
      if (Fn <= 0) continue;
      this.wheelsOn++; if (Pi.kind === 0) this.wheelsRoad++;
      let fw = A[0];
      if (ctl && i < 2 && ctl.delta) { const c = Math.cos(ctl.delta), s2 = Math.sin(ctl.delta); fw = add(scl(A[0], c), A[1], s2); }
      const d = norm(add(fw, n, -dot(fw, n))), lat = cross(n, d);
      const arm = rc ? add(Pi.r, A[0], rc.arm[i < 2 ? 0 : 1] - ALL[i][0]) : null, vq = rc ? add(this.v, cross(this.w, arm)) : vp; // (RC카: 큰 차 바퀴 자리의 빠르기)
      const vt = add(vq, n, rc ? -dot(vq, n) : -vn), vl = dot(vt, d), vy = dot(vt, lat), kind = horse && !this.bike && (!this.sled || Pi.kind > 4) && Pi.kind !== 3 && (this.sled || Pi.kind !== 5) ? 0 : Pi.kind; // (v0.095 말: 풀·모래·자갈도 도로처럼)
      const cap = (T.mu[kind] + (kind && kind !== 5 ? Math.min(T.plowMax, T.plow * Math.max(0, Math.abs(vy) - T.plowFrom)) * (hold ? 0 : this.landK || 1) : 0)) * Fn * (ctl && ctl.grip ? ctl.grip : 1);
      let Fx = -Math.sign(vl) * Math.min(T.rollRes[kind] * (Pi.kind ? this.offRoll : 1) * Fn, 4000 * Math.abs(vl));
      if (kind === 4) Fx -= Math.sign(vl) * Math.min(T.gravelDrag * Math.abs(vl), cap);
      if (ctl) {
        const rear = i >= 2;
        if (rear) Fx += ctl.drive / 2;
        Fx -= Math.sign(vl) * Math.min((ctl.brake * (rear ? 0.35 : 0.65)) / 2, 30000 * Math.abs(vl));
      }
      // 운전 중엔 미끄러운 땅일수록 최대 힘이 작은 각에서 나옴 (접지 비율만큼, 반까지) → 살짝 돌릴 땐 도로처럼 돌고 한계만 낮음
      const pk = T.peak[i < 2 ? 0 : 1] * (ctl ? Math.max(0.5, Math.min(1, T.mu[kind] / T.mu[0])) : 1);
      const al = Math.atan2(vy, Math.max(Math.abs(vl), 3)), B = Math.tan(Math.PI / (2 * T.shape)) / pk;
      let Fy;
      if (ctl) { // 운전 중: 도로 물리처럼 — 구르는 힘은 접지까지(넘으면 헛돎), 옆 접지는 그만큼 조금만 줄어듦
        const ux = Math.min(1, Math.abs(Fx) / cap);
        Fy = -cap * Math.sqrt(Math.max(0, 1 - T.circle * ux * ux)) * Math.sin(T.shape * Math.atan(B * al));
        if (Math.abs(Fx) > cap) { w.slip = 1 - cap / Math.abs(Fx); Fx = Math.sign(Fx) * cap; }
        const ov = Math.abs(al) / pk; if (ov > 1.5) w.slip = Math.max(w.slip, Math.min(1, (ov - 1.5) / 3)); // 옆으로 크게 미끄러짐 (모래 튐 세기)
      } else {
        Fy = -cap * Math.sin(T.shape * Math.atan(B * al));
        const e2 = (Fx / cap) ** 2 + (Fy / cap) ** 2;
        if (e2 > 1) { const k = 1 / Math.sqrt(e2); Fx *= k; Fy *= k; w.slip = 1 - k; } // 한계 넘음: 헛돎·미끄러짐 (모래 튐 세기)
      }
      const f = add(add(scl(n, Fn), d, Fx), lat, Fy);
      F = add(F, f); let mo = cross(Pi.r, f);
      if (rc) mo = add(mo, n, dot(cross(arm, f), n) * (I[2] / rc.yawI) - dot(mo, n)); // (도는 힘만 큰 차처럼)
      tau = add(tau, mo);
    }
    // 자세 보조 (도로 물리와 같게): 운전 중 바로 서서 바퀴가 닿아 있을 때 — 뒤가 미끄러지며 핸들이 원하는 것보다 더 돌면 되돌림. 드리프트 중엔 그 각에서 버팀 (v0.209)
    if (ctl && this.wheelsOn >= 3 && upDot > 0.8) {
      const fw = norm(add(A[0], n, -dot(A[0], n))), lt = cross(n, fw), vf = dot(this.v, fw), vlat = dot(this.v, lt), sp2 = Math.hypot(vf, vlat);
      const beta = sp2 > 2 ? Math.atan2(vlat, Math.abs(vf)) : 0, rN = dot(this.w, n);
      if (hold && sp2 > 2) {
        const S = T.slide, turn = dot(F, cross(n, scl(this.v, 1 / sp))) / (m * sp); // 가는 길이 꺾이는 빠르기
        tau = add(tau, n, Math.max(-S[2], Math.min(S[2], S[1] * (turn + S[0] * (beta - ctl.slip) - rN))) * I[2]);
      } else if (Math.abs(beta) > (T.assistSlip * Math.PI) / 180 && sp2 > 2) {
        const mu = T.mu[horse && !this.bike && !this.sled && this.kind !== 3 ? 0 : this.kind ?? 1], rMax = (mu * 9.81) / Math.max(sp2, 1), rDes = Math.max(-rMax, Math.min(rMax, (vf * Math.tan(ctl.delta || 0)) / 2.6)), over = rN - rDes;
        if (Math.sign(over) === Math.sign(rN)) tau = add(tau, n, -T.assist * over * I[2]);
      }
    }
    // 물 (바다 위, 물 위 0): 잠긴 점마다 뜨는 힘 + 물 저항 (얕으면 바퀴만 잠겨 느려지고, 깊으면 떠서 멈춤)
    this.sub = 0;
    for (let i = 0; i < ALL.length; i++) {
      const Pi = P[i];
      if (Pi.h >= 0 || Pi.pt[2] >= 0) continue;
      const k = Math.min(1, -Pi.pt[2] / 0.5);
      this.sub += k;
      const vp = add(this.v, cross(this.w, Pi.r)), vl = len(vp);
      const f = add([0, 0, ((T.buoy * m * 9.81) / ALL.length) * k], vp, -(T.waterLin + T.waterQuad * vl) * k);
      F = add(F, f); tau = add(tau, cross(Pi.r, f));
    }
    // 덤불: 지나가면 느려짐
    const ob = track && track.obstacles, near = ob ? ob.near(x, y, 3.6, this._ol || (this._ol = [])) : null;
    this.bush = false;
    if (near) for (const o of near) {
      if (!o.soft || Math.hypot(x - o.x, y - o.y) > o.r + 0.9) continue;
      const vh = Math.hypot(this.v[0], this.v[1]);
      if (vh > 0.3) { const f = -Math.min(T.bushMax, T.bushDrag * vh) / vh; F = add(F, [this.v[0] * f, this.v[1] * f, 0]); }
      this.bush = true;
    }
    // 코스에서 너무 멀면 되밀림 (보이지 않는 벽)
    const q = this._q;
    this.far = false;
    if (q && Math.abs(q.d) > T.far) {
      const sg = Math.sign(q.d), ox = q.nx * sg, oy = q.ny * sg, vo = this.v[0] * ox + this.v[1] * oy;
      const f = -T.farK * (Math.abs(q.d) - T.far) - (vo > 0 ? T.farC * vo : 0);
      F = add(F, [ox * f, oy * f, 0]);
      this.far = true;
    }
    // 힘 → 속도 (돌 때 관성 축이 달라 생기는 자이로 효과 포함)
    this.v = add(this.v, F, dt / m);
    const wb = toLocal(A, this.w), Lb = [I[0] * wb[0], I[1] * wb[1], I[2] * wb[2]], gyro = cross(wb, Lb);
    this.w = add(this.w, invIw(add(tau, toWorld(A, gyro), -1)), dt);
    this.w = scl(this.w, Math.exp(-T.spinDrag * dt));
    if (horse) { // 말은 안 구름: 땅에선 땅 기울기, 공중에선 똑바로 서는 쪽으로 (도는 빠르기는 그대로)
      const b = toLocal(A, this.w), up = toLocal(A, this.wheelsOn ? n : [0, 0, 1]), k = this.wheelsOn ? 12 : 5, lim = (v) => Math.max(-6, Math.min(6, v));
      b[0] = lim(-up[1] * k); b[1] = lim(up[0] * k);
      this.w = toWorld(A, b);
    }
    // (v0.161 고침) RC카: 점프대에서 날았다 내려앉을 때(ramp: 닿은 뒤 남은 초)는 안 구름 — 좁고 가벼워서 시속 220km가 넘으면 해안 점프대에서 거의 늘 굴렀음. 다른 차에 부딪혀 날아간 건 그대로 구름
    if (rc && this.ramp > 0) {
      if (!this.air) this.ramp -= dt;
      const b = toLocal(A, this.w), up = toLocal(A, this.wheelsOn ? n : [0, 0, 1]), k = this.wheelsOn ? 12 : 5, lim = (v) => Math.max(-6, Math.min(6, v));
      b[0] = lim(-up[1] * k); if (this.wheelsOn) b[1] = lim(up[0] * k); // (공중에서 앞뒤는 위 hop이)
      this.w = toWorld(A, b);
    }
    if (rc) { // (v0.131 RC카) 뒤집혀 있거나 1초 넘게 구르면 저절로 바로 섬 (땅이면 톡 튀어 오르며) · 너무 빨리 안 돎
      const stand = this.wheelsOn >= 3 && upDot > 0.8;
      this.tipT = stand ? 0 : (this.tipT || 0) + dt;
      if (this.tipT > 1) {
        if (!this.air && upDot < 0.5 && !(this.kick > 0)) { this.v = add(this.v, [0, 0, Math.max(0, 2.6 - Math.max(0, this.v[2]))]); this.kick = 0.7; }
        const b = toLocal(A, this.w), up = toLocal(A, [0, 0, 1]), k = 9, lim = (v) => Math.max(-9, Math.min(9, v)), g = 1 - Math.exp(-dt * 14);
        const t0 = up[2] < -0.95 ? 9 : lim(-up[1] * k * (up[2] < 0 ? 2 : 1)), t1 = lim(up[0] * k);
        b[0] += (t0 - b[0]) * g; b[1] += (t1 - b[1]) * g; b[2] *= Math.exp(-dt * 3);
        this.w = toWorld(A, b);
      }
      this.kick = Math.max(0, (this.kick || 0) - dt);
      const wl = len(this.w); if (wl > rc.spin) this.w = scl(this.w, rc.spin / wl);
    }
    // (v0.050 떨어져도 덜 구르게) 공중: 구름·앞뒤 돎을 줄이고 바로 서는 쪽으로 / 내려앉은 직후: 덜 파고들고 덜 구름
    //   (떨어질 때만: 가드레일을 뚫고·미끄러지며 맵 밖으로 나간 뒤 5초 안 — 그 밖의 구르기(v0.046)는 그대로)
    const exitOn = this.exitAge !== undefined && this.exitAge < T.exitMax;
    const falling = exitOn && (this.landT > 0 || (this.air && (this.airT || 0) > T.landAir));
    if (falling) {
      const b = toLocal(A, this.w), upB = toLocal(A, [0, 0, 1]); // 몸 좌표 돎 (앞 축 = 구름, 옆 축 = 앞뒤), 세상 위쪽
      if (this.air && this.sub === 0) {
        const k = Math.exp(-T.airDamp * dt);
        b[0] = b[0] * k - upB[1] * T.airRight * dt; b[1] = b[1] * k + upB[0] * T.airRight * dt;
      } else {
        b[0] *= Math.exp(-T.landRoll * dt);
        if (upB[2] > 0.2) { b[0] -= upB[1] * T.landRight * dt; b[1] += upB[0] * T.landRight * dt * 0.5; }
      }
      this.w = toWorld(A, b);
    }
    if (this.air) this.airT = (this.airT || 0) + dt;
    else { if ((this.airT || 0) > T.landAir && exitOn) this.landT = T.landT; this.airT = 0; }
    if (exitOn && (this.exitAge += dt) < T.exitMax && Math.abs(toLocal(A, this.v)[1]) > T.exitSlip) this.landT = Math.max(this.landT || 0, 0.25);
    this.landT = Math.max(0, (this.landT || 0) - dt);
    this.landK = this.landT > 0 ? T.landPlow : 1;
    // 충격: 땅·가드레일·나무·바위·기둥에 닿은 점마다 (튕김·마찰) — 몇 번 되풀이해 서로 맞춤
    this.hits.length = 0;
    // 한 점 충격: 먼저 밀어내고(튕김 e), 그 뒤 그 점이 미끄러지는 만큼 마찰 (밀어낸 충격 × mu까지) — 밀려서 돈 것까지 마찰이 잡음
    const impulse = (r, nrm, vn, e, mu) => {
      const rn = cross(r, nrm), kN = 1 / m + dot(cross(invIw(rn), r), nrm);
      const jn = (-(1 + e) * vn) / kN, imp = scl(nrm, jn);
      this.v = add(this.v, imp, 1 / m);
      this.w = add(this.w, invIw(cross(r, imp)));
      const vp = add(this.v, cross(this.w, r)), vt = add(vp, nrm, -dot(vp, nrm)), vtl = len(vt);
      if (vtl > 1e-5) {
        const t = scl(vt, 1 / vtl), rt = cross(r, t), kT = 1 / m + dot(cross(invIw(rt), r), t);
        const jt = scl(t, -Math.min(vtl / kT, mu * jn));
        this.v = add(this.v, jt, 1 / m);
        this.w = add(this.w, invIw(cross(r, jt)));
      }
    };
    const W = track && track.wallHalf, R = track && track.rails, rq = q && R && Math.abs(q.d) < W + 4 ? q : null;
    const walls = track && track.edge ? track.edge.walls.near(x, y, 4.5, this._wl || (this._wl = [])) : null;
    const dC = rq ? rq.d : 0, outside = Math.abs(dC) > W + 0.1;
    let pen = 0, push = [0, 0, 0], pushL = 0;
    // (v0.046 구르기 손상) 몸통이 땅에 닿아 잃은 운동 에너지 (J): 옆·지붕·코는 끌리고 부딪힌 것 모두, 바닥 귀퉁이는 세게 쾅 떨어질 때만
    // (울퉁불퉁한 땅에서 바닥이 스치는 건 안 셈). 가장 많이 잃은 점 = 손상 부위, 뒤집힌 채 지붕이 땅에 부딪힌 세기 = roofV
    const ke = () => { const wb = toLocal(A, this.w); return 0.5 * (m * dot(this.v, this.v) + I[0] * wb[0] * wb[0] + I[1] * wb[1] * wb[1] + I[2] * wb[2] * wb[2]); };
    let work = 0, wMax = 0, wAt = -1, roofV = 0;
    for (let it = 0; it < 4; it++) {
      for (let i = WB.length; i < ALL.length; i++) { // 몸통 ↔ 땅
        const Pi = P[i], r = toWorld(A, ALL[i]), pt = add(this.p, r), depth = (Pi.h - pt[2]) * n[2];
        if (depth <= 0) continue;
        if (it === 0) pen = Math.max(pen, depth);
        const vn = dot(add(this.v, cross(this.w, r)), n);
        if (vn >= 0) continue;
        if (it === 0 && -vn > T.hitMin) this.hits.push([ALL[i][0], ALL[i][1], -vn, T.hitK, 1]);
        if (it === 0 && ALL[i][2] > roofU && upDot < -0.2 && -vn > roofV) roofV = -vn;
        const count = ALL[i][2] > lowU || -vn > T.hitMin, e0 = count ? ke() : 0;
        impulse(r, n, vn, -vn > T.bounceMin ? T.bounce : 0, T.body[Pi.kind]);
        if (count) { const dw = e0 - ke(); if (dw > 0) { work += dw; if (dw > wMax) { wMax = dw; wAt = i; } } }
      }
      // 가드레일 (안이든 밖이든 차 가운데가 있는 쪽으로 막음, 뚫린 판은 지나감, 세게 박으면 찌그러지거나 뚫림)
      if (rq) for (let i = 0; i < ALL.length; i++) {
        const Pi = P[i], d = Pi.d;
        if (!Number.isFinite(d) || (Math.abs(dC) > 1 && Math.sign(d) !== Math.sign(dC))) continue;
        const r = toWorld(A, ALL[i]), pt = add(this.p, r), hz = pt[2] - Pi.rz, ad = Math.abs(d);
        if (hz < T.rail[2] || hz > T.rail[3]) continue;
        const pn = outside ? W + T.rail[1] - ad : ad - (W - T.rail[0]);
        if (pn <= 0 || pn > 0.7) continue;
        const side = d >= 0 ? 0 : 1, sOf = rq.s + (pt[0] - rq.px) * rq.tx + (pt[1] - rq.py) * rq.ty;
        if (R.broken[side][R.panelAt(sOf)]) continue;
        const sg = Math.sign(d) * (outside ? 1 : -1), nrm = [rq.nx * sg, rq.ny * sg, 0];
        const vp = add(this.v, cross(this.w, r)), vn = dot(vp, nrm);
        if (vn < 0 && this.onRail) {
          const res = this.onRail(side, sOf, -vn, len(vp), { x: pt[0], y: pt[1], z: Pi.rz, vx: this.v[0], vy: this.v[1], nx: -nrm[0], ny: -nrm[1], back: outside });
          if (res === 'break') continue;
        }
        if (it === 0 && pn > pushL) { pushL = pn; push = nrm; }
        if (vn >= 0) continue;
        if (it === 0 && -vn > T.hitMin) this.hits.push([ALL[i][0], ALL[i][1], -vn, 1, 0]);
        impulse(r, nrm, vn, T.railBounce, T.railFric);
      }
      // (v0.044 서킷) 탈출로 끝 벽 (타이어 벽·콘크리트 벽 + 철망): 벽 조각 (면 방향 = 도로 쪽), 면 뒤 1.6m 안에 들어간 점을 밀어냄
      if (walls) for (const w of walls) for (let i = 0; i < ALL.length; i++) {
        const r = toWorld(A, ALL[i]), pt = add(this.p, r), hz = pt[2] - w.z;
        if (hz < -0.4 || hz > T.barH) continue;
        const px = pt[0] - w.ax, py = pt[1] - w.ay, along = px * w.tx + py * w.ty;
        if (along < -0.4 || along > w.len + 0.4) continue;
        const pn = -(px * w.nx + py * w.ny); // 벽 면 뒤로 들어간 깊이
        if (pn <= 0 || pn > 1.6) continue;
        const nrm = [w.nx, w.ny, 0], vn = dot(add(this.v, cross(this.w, r)), nrm), M = w.kind === 0 ? T.tire : T.wall;
        if (it === 0 && pn > pushL) { pushL = pn; push = nrm; }
        if (vn >= 0) continue;
        if (it === 0 && -vn > T.hitMin) this.hits.push([ALL[i][0], ALL[i][1], -vn, M.dmg, 0]);
        impulse(r, nrm, vn, M.bounce, M.fric);
      }
      // 나무 줄기·큰 바위·다리 기둥·출발 문 기둥 (세운 원기둥) ↔ 차 몸통 상자 (위에서 본 네모, 줄기가 점 사이로 빠지지 않게)
      if (near) for (const o of near) {
        if (o.soft) continue;
        const loc = toLocal(A, [o.x - this.p[0], o.y - this.p[1], 0]); // 기둥 축 (무게중심 높이) → 몸 좌표
        const inF = Math.abs(loc[0]) < BOX[0], inL = Math.abs(loc[1]) < BOX[1];
        let bf = Math.max(-BOX[0], Math.min(BOX[0], loc[0])), bl = Math.max(-BOX[1], Math.min(BOX[1], loc[1]));
        let nrm, pn;
        if (inF && inL) { // 축이 상자 안 (깊이 박힘): 가까운 면 쪽으로 빼냄
          const ef = BOX[0] - Math.abs(loc[0]), el = BOX[1] - Math.abs(loc[1]);
          if (ef < el) bf = Math.sign(loc[0]) * BOX[0]; else bl = Math.sign(loc[1]) * BOX[1];
          const dw = toWorld(A, ef < el ? [-Math.sign(loc[0]), 0, 0] : [0, -Math.sign(loc[1]), 0]), dl = Math.hypot(dw[0], dw[1]) || 1;
          nrm = [dw[0] / dl, dw[1] / dl, 0]; pn = Math.min(ef, el) + o.r;
        }
        const bot = add(this.p, toWorld(A, [bf, bl, BOX[2]]));
        if (bot[2] > o.z + o.h) continue; // 차 바닥이 바위 위로 지나감
        const r = toWorld(A, [bf, bl, BOX[3]]), pt = add(this.p, r);
        if (pt[2] < o.z - 0.6 && bot[2] < o.z - 0.6) continue;
        if (!nrm) {
          const dx = pt[0] - o.x, dy = pt[1] - o.y, dd = Math.hypot(dx, dy);
          if (dd >= o.r || dd < 1e-6) continue;
          nrm = [dx / dd, dy / dd, 0]; pn = o.r - dd;
        }
        if (it === 0 && pn > pushL) { pushL = pn; push = nrm; }
        const vn = dot(add(this.v, cross(this.w, r)), nrm);
        if (vn >= 0) continue;
        if (it === 0 && -vn > T.hitMin) this.hits.push([bf, bl, -vn, 1, 0]); if (it === 0 && o.it && track.onSmash && -vn > 1.5) track.onSmash(o, -vn, pt, nrm, this.v); // (도시: 유리벽·가로등이 부서짐)
        impulse(r, nrm, vn, T.obstBounce, T.obstFric);
      }
    }
    if (track && track.over && q) this._over(track.over, q, A, m, dt, impulse, invIw); // 머리 위 것 (신호등 · 천장)
    this.work = work; this.workPt = wAt >= 0 ? ALL[wAt] : null; this.roofV = roofV;
    this.air = this.wheelsOn === 0 && pen <= 0 && this.sub === 0; // (v0.047 가장 긴 점프) 바퀴·몸통이 다 땅에서 떨어짐
    // 움직임
    this.p = add(this.p, this.v, dt);
    if (pen > 0.01) this.p = add(this.p, n, (pen - 0.01) * 0.6); // 땅 속에 박힌 만큼 조금씩 빼냄
    if (pushL > 0.005) this.p = add(this.p, push, (pushL - 0.005) * 0.6); // 가드레일·나무 속에 박힌 만큼
    const [w0, x0, y0, z0] = this.q, [wx, wy, wz] = this.w, h = dt / 2;
    const qq = [w0 + h * (-wx * x0 - wy * y0 - wz * z0), x0 + h * (wx * w0 + wy * z0 - wz * y0), y0 + h * (wy * w0 + wz * x0 - wx * z0), z0 + h * (wz * w0 + wx * y0 - wy * x0)];
    const qn = Math.hypot(...qq);
    this.q = qq.map((v) => v / qn);
    this.upDot = upDot;
  }

  // (v0.242) 머리 위 것에 닿음 (js/over.js): 공중에서 신호판·들보·천장·문에 부딪힘
  //   바로 서 있는 몸(말·썰매·사람·오토바이)은 머리·몸의 공마다 — 돌지 않으니 빠르기만 바뀜. 머리나 윗몸만 걸리면 걸린 몫만 잃고 꺾여 지나감 (말·사람은 그 세기로 넘어짐 — js/car.js _fall)
  //   차는 몸통 점마다 — 걸린 자리로 저절로 구름. 매달린 신호판은 무게만큼만 밀리고 앞으로 젖혀짐 (over.t = 0 → 그림이 흔들림)
  _over(O, q, A, m, dt, impulse, invIw) {
    const X = OVER, C = this._oc || (this._oc = { nx: 0, ny: 0, nz: 0, pen: 0 }), up = this.horse, T = up ? TOPS[this.flat ? 'flat' : this.bike ? 'bike' : this.sled ? 'sled' : this.shape === RUN_SHAPE ? 'runner' : 'horse'] : null;
    this.knT = Math.max(0, (this.knT || 0) - dt); const L = O.near(q, this.p[0], this.p[1], up ? 2.2 : 2.8); if (!L) return;
    const at = (o, S) => { const r = toWorld(A, up ? [S[0], 0, S[1] - this.cg] : S); return O.touch(o, q, this.p[0] + r[0], this.p[1] + r[1], this.p[2] + r[2], up ? S[2] : 0.06, C) ? r : null; };
    const list = up ? T : this.shape.ALL, i0 = up ? 0 : this.shape.WB.length;
    for (const o of L) {
      let only = -1; if (o.kg && up) { let best = -1; for (let i = 0; i < list.length; i++) if (!(list[i][3] < 1 && this.knT > 0) && at(o, list[i])) { const k = C.nx * C.nx + C.ny * C.ny; if (k > best) { best = k; only = i; } } if (only < 0) continue; } // (매달린 것: 가장 정면으로 닿은 데 하나로만 셈)
      for (let i = i0; i < list.length; i++) {
        const S = list[i], soft = up && S[3] < 1; if ((only >= 0 && i !== only) || (soft && this.knT > 0)) continue;
        const r = at(o, S); if (!r) continue;
        const nrm = [C.nx, C.ny, C.nz], flat2 = nrm[0] * nrm[0] + nrm[1] * nrm[1], vn = up ? dot(this.v, nrm) : dot(add(this.v, cross(this.w, r)), nrm);
        if (!o.kg && !soft) this.p = add(this.p, nrm, Math.min(0.25, C.pen) * X.push);
        if (vn >= 0) continue;
        let dv; // 이 부딪힘으로 잃은 빠르기 m/s
        if (up) {
          dv = -vn * (o.kg ? (soft ? 0.55 + 0.45 * S[3] : 1) / (1 + (m * flat2) / o.kg) : soft ? S[3] : 1); this.v = add(this.v, nrm, dv * (1 + X.e));
          const t = add(this.v, nrm, -dot(this.v, nrm)), tl = len(t); if (tl > 1e-5) this.v = add(this.v, t, -Math.min(1, (X.mu * dv) / tl));
          if ((soft || o.kg) && flat2 > 0.3) { this.knT = X.knock; this.v[2] = Math.min(this.v[2], -X.down); }
        } else { const v0 = this.v.slice(); if (o.kg) { const rn = cross(r, nrm), k = 1 / m + dot(cross(invIw(rn), r), nrm), j = (-(1 + X.e) * vn) / (k + flat2 / o.kg); this.v = add(this.v, nrm, j / m); this.w = add(this.w, invIw(cross(r, scl(nrm, j)))); } else impulse(r, nrm, vn, X.e, X.mu); dv = Math.min(-vn, len(add(this.v, v0, -1))); }
        const R = up ? S[2] : 0.06, hit = this.hitO || (this.hitO = {}); if (!hit.new || dv > hit.dv) { hit.o = o; hit.dv = dv; hit.x = this.p[0] + r[0] - nrm[0] * R; hit.y = this.p[1] + r[1] - nrm[1] * R; hit.z = this.p[2] + r[2] - nrm[2] * R; hit.new = true; }
        if (dv > 1.5) this.hits.push([S[0], up ? 0 : S[1], dv, 1, 0, up ? S[1] : S[2] + this.cg]);
        if (o.kg && flat2 > 0.3) { O.shove(o, m, dv, nrm[0], nrm[1]); break; } // (밀려나니까 한 번에 한 번만)
      }
    }
  }

  // 차에 자세 써 넣기: x·y·z = 바퀴 바닥 기준점 (무게중심에서 몸 아래로 cg), heading·pitch·roll = 그림(three.js YXZ)과 같은 순서로 풀어 냄
  pose(car) {
    const A = axes(this.q), [f, l, u] = A;
    const o = add(this.p, u, -this.cg);
    car.x = o[0]; car.y = o[1]; car.z = o[2];
    // three 좌표 (X, Z, −Y): 모델 x(오른쪽) = −l, y(위) = u, z(뒤) = −f
    const T3 = (a) => [a[0], a[2], -a[1]];
    const mx = T3(scl(l, -1)), my = T3(u), mz = T3(scl(f, -1));
    const m23 = mz[1], m13 = mz[0], m33 = mz[2], m21 = mx[1], m22 = my[1], m31 = mx[2], m11 = mx[0];
    const c23 = Math.max(-1, Math.min(1, m23));
    car.pitch = Math.asin(-c23);
    if (Math.abs(c23) < 0.9999999) { car.heading = Math.atan2(m13, m33) + Math.PI / 2; car.roll = Math.atan2(m21, m22); }
    else { car.heading = Math.atan2(-m31, m11) + Math.PI / 2; car.roll = 0; }
    const ch = Math.cos(car.heading), sh = Math.sin(car.heading);
    car.u = this.v[0] * ch + this.v[1] * sh; car.v = -this.v[0] * sh + this.v[1] * ch;
    car.r = dot(this.w, u);
  }

  // 구르기가 거의 끝남
  get settled() { return len(this.v) < 2.5 && len(this.w) < 1.2; } // 거의 멈춤 (복귀해도 되는 때)
  get upright() { return (this.upDot || 0) > 0.8 && this.wheelsOn >= 3; } // 바퀴로 서 있음 (운전할 수 있음)
  get floating() { return this.sub > 6 && this.wheelsOn < 2; } // 바다에 떠 있음
}
