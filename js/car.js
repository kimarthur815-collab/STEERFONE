// 아케이드 자동차 물리 (순수 JS, 테스트 가능)
// - 뒷바퀴 굴림 자전거 모델 + 단순 타이어(미끄러질수록 힘이 포화) → 나중에 드리프트 모드도 같은 물리
// - 페달은 0~1 (폰·키보드는 0 아니면 1, AI는 중간값도 씀), 변속은 자동 또는 수동(아케이드: 클러치·시동 꺼짐 없음)
// - 오르막·내리막: 도로 높이를 따라가고 경사만큼 중력이 앞뒤로 작용
// 평면 좌표(X 동쪽, Y 북쪽), heading은 반시계 +. 차 기준: u = 앞 속도, v = 왼쪽 속도, r = 반시계 회전 속도

import { Damage, DMG, spark } from './damage.js';
import { Tumble, TUMBLE } from './tumble.js';
import { OVER } from './over.js'; // (v0.242 머리 위 것)
import { towStep } from './sled/tow.js'; // (v0.149)
import { FIRE } from './ult/sport.js'; // (필살기: 불에 탐)
import { iceGrip } from './ult/sled.js'; // (필살기 '빙판': 언 땅)
import { carried, carriedStep, leapStep, ultBusy } from './ult/classic.js'; // (필살기: 로봇에게 들려 던져짐)
import { voltRun, voltRuns } from './ult/volt.js'; // (필살기 '배터리 과충전')
import { raidFly } from './ult/raid.js'; // (필살기 '슈팅 모드')
import { ejectFly, ejectAir } from './ult/bike.js'; // (필살기 '오토바이 날리기')
import { chasePow, chaseRev, chaseGrip, chaseFill } from './chase.js'; // (v0.245 따라잡기)
import { strayReset } from './stray.js'; // (v0.249 복귀할 자리)
import { ARM, armRun, armRuns, armClear } from './classic/arm.js'; // (v0.245 클래식 '로봇 팔')

const D2R = Math.PI / 180;
const G = 9.81;

// 전부 임시값 (조작감 보고 바꿀 것)
export const CAR = {
  mass: 1350, // kg
  a: 1.2, // 무게중심 → 앞바퀴 축 (m)
  b: 1.4, // 무게중심 → 뒷바퀴 축 (m)
  yawInertia: 2000, // kg·m²
  halfLength: 2.25, halfWidth: 0.95, // 벽 충돌용 차 크기 (m)
  wheelRadius: 0.33,
  gears: [3.3, 2.25, 1.68, 1.32, 1.08, 0.89], // 1~6단
  reverseRatio: 3.2,
  finalDrive: 3.7,
  efficiency: 0.9,
  idleRpm: 900, launchRpm: 3500, redline: 7500,
  shiftUpRpm: 7000, shiftDownRpm: 3300, // 자동 변속 기준
  shiftTime: 0.18, // 변속하는 동안 힘 끊김 (s)
  reverseDelay: 0.35, // 자동: 멈춘 채 브레이크를 이만큼 밟고 있으면 후진 (s)
  manualRSpeed: 1.5, // 수동: 1단↔R은 이보다 느릴 때만 (m/s, 약 5km/h)
  peakTorque: 520, // N·m
  engineBrake: 1400, // 가속을 떼면 엔진 브레이크 (N, 레드라인일 때)
  brakeForce: 15500, // N (ABS 있다고 침)
  brakeFront: 0.65, // 앞바퀴 제동 비율
  drag: 0.6, // 공기 저항 N/(m/s)² → 최고 속도 약 260km/h
  rolling: 8, // 굴림 저항 N/(m/s)
  mu: 1.35, // 도로 마찰
  rearGrip: 1.2, // 뒷바퀴 마찰 배율 (1보다 크면 잘 안 돎)
  offGrip: 0.6, // 도로 밖 마찰 배율
  offDrag: 900, // 도로 밖 추가 저항 (N, 달릴 때)
  peakSlipFront: 0.12, peakSlipRear: 0.11, // 타이어 힘이 최대가 되는 미끄럼 각 (rad)
  tireShape: 1.2, // 클수록 한계 넘으면 힘이 더 빠짐 (드리프트 쉬워짐)
  tractionShare: 0.95, // 굴리는 힘 최대 = 뒷바퀴 마찰 × 이 값
  frictionCircle: 0.25, // 가속·제동할 때 옆 접지가 줄어드는 정도 (0 = 안 줄어듦)
  assist: 6, // 아케이드 자세 보조: 차가 핸들보다 더 돌면 되돌리는 세기 (1/s, 0 = 끔)
  assistSlip: 4, // 뒤가 이 각도(도) 넘게 미끄러지면 보조 시작
  downforce: 2.6, // 빠를수록 눌러 주는 힘 N/(m/s)² → 접지가 시속 100km 약 1.15배, 200km 약 1.6배
  downforceFront: 0.45, // 그중 앞바퀴 몫
  maxSteer: 32, // 앞바퀴 최대 각 (도, 저속)
  // 빠를 때 앞바퀴 최대 각 = 그 속도에서 타이어 한계로 도는 각 → 폰을 끝까지 돌릴 때까지 조금씩 더 돎
  steerLimitSlip: 3, // 한계에서 앞·뒤 미끄럼 각 차이 (도)
  steerRate: 6, // 앞바퀴 도는 속도 한계 (rad/s)
  lowSpeed: 3, // 이보다 느리면 타이어 계산을 부드럽게 (m/s)
  // 사람이 모는 차의 브레이크 (AI는 위 brakeForce): 페달이 0.3초에 걸쳐 들어가고, 앞·뒤 모두 그때 접지의 95%까지만 걸림
  // (v0.110 사용자 결정 '안 미끄러지게' — v0.025~v0.109는 꽉 밟으면 시속 95km 밑에서 앞바퀴가 잠겨 덜 서고 핸들이 거의 안 먹었음)
  brakeManual: 22000, brakeFrontManual: 0.7, brakeRamp: 3.4, cgHeight: 0.4, brakeGrip: 0.95,
  // 슬립스트림 (사용자 결정: 현실처럼 약하게): 앞차 바로 뒤(3~30m, 옆 1.6m 안)에서 공기 저항이 최대 7% 줄어듦 → 최고 속도 약 +4km/h
  draftDrag: 0.07,
  wallBounce: 0.25, wallFriction: 0.35,
  wallSpin: 0.35, // 벽에 부딪혔을 때 차가 도는 정도 (1 = 실제대로, 작을수록 벽을 따라 미끄러짐)
  // v0.038 사용자 요청 "자동차끼리 부딫혀도 부딫힌 느낌이랑 실감이 안나": 차끼리는 더 실제대로 (예전엔 벽처럼 0.35 · 튕김 0.2 · 마찰 0.3)
  carSpin: 0.8, carBounce: 0.3, carFric: 0.5, // 차끼리 부딪힐 때 도는 정도 · 튕김 · 옆으로 긁히는 마찰 (밀려 돌거나 엉덩이를 치면 돎)
  // 드리프트 (v0.039 사용자 결정: 가속·브레이크를 같이 누르면). driftHold: 놓은 뒤에도 드리프트로 치는 초 (화면 표시·연기), hbMinSpeed(m/s) 넘게 앞으로 달릴 때만
  // (v0.209 사용자 "드리프트가 너무 힘들어 특히 미끄러지는 거 좀 메커니즘 좀 바꾸자" → 고름: "누르는 동안 버텨 주기" · "거의 안 느려짐")
  //   v0.208까지는 뒷바퀴가 잠겨 미끄러지는 진짜 같은 셈이라 0.5~0.7초만 눌러야 30°쯤이고, 1초면 옆으로 서고 1.5초면 돌아서 멈췄음
  //   이제 누르는 동안은 타이어 셈 대신 _slide: 꽁무니가 빠진 각이 핸들만큼(끝까지 = ang°) 벌어져 거기서 버팀 — 저절로 더 돌지 않아 스핀이 없음. 가는 길은 핸들대로, 보통 코너보다 turn배 꺾임.
  //     커브 쪽으로 꺾고 있으면 적어도 길이 꺾이는 만큼의 follow배는 저절로 따라 돎 (바깥으로 덜 밀림)
  //   w·rate: 각이 벌어지는 빠르기(1/s)·한도(°/s) · keep: 핸들을 풀었을 때 각이 줄어드는 초 · way: 가는 길이 핸들을 따라오는 초 · full: 이 빠르기(m/s)부터 각이 다 벌어짐
  //   v0(m/s)보다 빠르면 loss(1/s)로 천천히 느려지고(시속 130km에서 1초에 약 10km) 느리면 push(m/s²)까지 밂
  //   look초 뒤에 벽이 near m 안이면 벽과 나란히 가게 도와줌(along: 길과 벌어진 각을 바로잡는 1/s) — 계속 꺾고 있어도 안쪽 벽에 안 박고, 바깥이면 edge[0]배까지 더 꺾이고 edge[1]m/s²까지 더 느려짐. 뚫린 자리(지름길 입구)는 안 막음
  //   slow: 두 페달을 다 누르고 있어 브레이크를 못 밟으니, 앞길이 못 돌 만큼 좁으면 넘치는 빠르기 × 1/s로 [0], 많아야 [1]m/s² 느려짐
  //   놓으면 out(1/s) 빠르기로 똑바로 섬: 가는 쪽이 차가 보는 쪽을 따라감, back만큼만 차가 원래 방향으로 (사용자 결정 v0.040 "돌린 방향 유지" · v0.069 "현실처럼 조금만 원래 방향으로").
  //     핸들을 풀면서 놓으면 그 사이에 있는 앞길 쪽으로 섬 (적어도 aim만큼은 차가 보는 쪽으로)
  driftHold: 1.0, hbMinSpeed: 3,
  slide: { ang: 34, turn: 1.45, follow: 0.9, w: 10.5, rate: 210, keep: 0.5, way: 0.15, full: 11, v0: 22, loss: 0.19, push: 2.5, near: [4.2, 2.4], look: 0.35, along: 3.5, edge: [0.5, 5], slow: [1.5, 8], out: 8, back: 0.1, aim: 0.1, hold: 0.5, back2: 0.7 },
  // v0.043 사용자 요청 "급 브레이크해도 사이드 브레이크처럼 자국남게": 발 브레이크로 skidBrakeG(g)보다 세게 서면 네 바퀴에 자국
  // (skidBrakeSpan g 더 세면 가장 진하게, 초속 skidBrakeSpeed m 밑에선 안 남음). ABS 차 꽉 = 약 1.17g, 내 차(ABS 없음) 꽉 = 약 1.4~1.6g
  skidBrakeG: 0.8, skidBrakeSpan: 0.4, skidBrakeSpeed: 6,
};

// (v0.074 점프대) 사용자 결정: 못 넘고 틈으로 떨어지면 fallT초 뒤 틈 앞 도로로 복귀 → 틈 back m 앞 (다시 속도를 낼 수 있게), 멈춘 채
//   도로 높이보다 fall m 넘게 내려가면 떨어진 것 (건너편 끝 벽에 박혀도 — track.jump.edge·face: 그 자리에서 앞으로 가던 빠르기를 잃고 떨어짐).
//   점프 착지 손상은 land배 (사용자 결정 '절반' — 공중에 airT초 넘게 떠 있다 바로 서서 내려앉은 뒤 landT초 동안 구르기 손상)
//   (v0.082 사용자 "점프대 구간은 내구도 깎이는 거 많이 줄여": 점프대에서 뛴 것만 land·landT — 높아진 점프대에서도 시속 110km 약 1.5%,
//    other: 점프대가 아닌 데서 날았다 내려앉은 건 그대로 (v0.074 값))
//   (v0.147 사용자 요청 "너무 비현실적으로 점프해 속도 빠르면 더욱" — 사용자 결정 '높이 제한 + 묵직하게', 시속 280km에 약 100m)
//   hs까지는 그대로, 그보다 높이 뜰 빠르기면 hc m를 안 넘게 눌러 줌 · 빠를수록(v0~v1 m/s) 중력을 최대 g배로 · 앞머리는 나는 쪽을 따라 숙임 (tumble.js hop)
export const JUMP = { hs: 2.4, hc: 3.6, v0: 30, v1: 78, g: 2.0, fallT: 3, back: 150, fall: 2.5, land: 0.01, airT: 0.25, landT: 0.6, other: { land: 0.5, landT: 0.5 } };

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

export function torqueCurve(p, rpm) {
  const x = clamp(rpm / p.redline, 0, 1.05);
  const f = x <= 0.62 ? 0.55 + 0.45 * Math.sin((x / 0.62) * Math.PI / 2) : 1 - 0.35 * ((x - 0.62) / 0.38) ** 2;
  return p.peakTorque * Math.max(0, f);
}

// 부스트 (v0.048 사용자 결정: 가속을 두 번 누르면 · 게이지 + 다시 채우기 · 적당히(미는 힘 1.5배, 최고 속도 +25km/h) · 누르고 있는 동안 · AI도)
//   두 번째로 누른 채로 있는 동안 게이지가 닳을 때까지 (가속을 떼거나·브레이크·사이드면 끝). 게이지는 드리프트·슬립스트림·점프·시간으로 참
export const BOOST = {
  force: 1.5, sport: 2.1, rev: 1.045, // 미는 힘 배율 · 회전 제한 배율 (6단 레드라인 283 → 약 296km/h, 공기 저항과 만나 최고 속도 약 +25km/h)
  dur: 3.5, // 가득 찬 게이지로 이만큼(초) 씀
  start: 0.4, // 레이스·자유 주행 처음 게이지
  min: 0.06, // 이보다 적으면 새로 못 켬
  time: 0.015, // 1초에 저절로 (가득 = 약 67초)
  drift: 0.0025, // 드리프트 점수 1점마다 (점수 합산과 같은 셈: (옆 미끄럼 각 − 8°) × 속도 × 초 × 0.05 → 100점 = 25%. v0.209 드리프트가 쉬워진 만큼 0.1 → 0.05)
  draft: 0.08, // 슬립스트림 1초에 (가장 셀 때)
  air: 0.25, // 맵 밖에서 공중에 뜬 1초에
};

// (v0.081 사용자 결정 → v0.245 필살기로 옮김: 사용자 "클래식 궁을 변신으로 하고 발동능력을 다르게 바꾸자") 클래식 로봇: 부스트처럼 빠름 · 무적 · 다른 차를 밟으면 그 차는 납작 + 내구도 −50% (js/ult/classic.js MORPH)
//   mass: 로봇과 차가 부딪힐 때 로봇이 몇 배 무거운 셈 (로봇은 거의 안 밀리고 밟고 지나감). 발동 능력은 '로봇 팔' (js/classic/arm.js)
export const ROBOT = { mass: 12 };

// (v0.095 사용자 결정) 말: 빠르기·내구도는 스포츠카와 같고, 특수 능력 = 점프 + 험지 질주 (부스트 없음)
//   점프: 가속 두 번 → 게이지(부스트와 같이 참) cost만큼 쓰고 초속 v m로 뛰어오름 (높이 약 2.5m — 차와 가드레일을 넘음). 제 점프로 뜬 동안은 게이지가 안 참
//   험지 질주: 풀·모래·자갈에서 도로와 같은 접지·저항 (바다는 그대로 느려짐)
//   세게 부딪히면(벽·차에 초속 fall m 넘게) 힘없이 쓰러져(레그돌) down초 뒤 일어나 다시 달림 (그중 마지막 up초는 일어나는 동작), 일어나고 grace초는 또 안 쓰러짐
export const HORSE = { cost: 1 / 3, v: 7.4, push: 3.4, fall: 8, down: 2.6, up: 0.8, grace: 1.5 }; // push: (v0.114 사용자 요청 "말 점프하면 이속 살짝 상승") 뛰는 순간 앞으로 더해지는 빠르기 (m/s, 시속 약 12km)
// (v0.098 사용자 결정 '실제 성능도 조금씩 다르게' — 선택창 육각형에 이 값으로 잰 성능이 그대로 나옴, js/vehicles.js)
//   스포츠카: 최고 시속 259km · 시속 200에서 99m 만에 섬 · 내구성 100 (그대로)
//   클래식: 시속 250km · 105m · 내구성 130 (닳는 양 ÷ tough) / 말: 시속 245km · 112m · 내구성 100
//   brakeForce = AI(ABS), brakeManual = 사람, offRoll = 맵 밖(풀·모래) 굴림 저항 배율 (모래에서 8초 뒤 시속 69 · 66 · 150km)
// (v0.131 사용자 결정) RC카: 길이 1m, 큰 차와 부딪히면 날아가고 잘 부서짐
// (v0.135 사용자 결정 '거대화 · 6m · 가득 차면 6초 · 옆으로 튕겨 나감') 능력: 게이지가 가득 차면 가속 두 번 → dur초 동안 길이 1m → 6m (big배).
//   거대한 동안 무적이고, 부딪힌 차는 옆으로 shove m/s 튕겨 나가며 돌고(yaw) slow초 동안 끌리듯 느려짐(브레이크 drag). grow: 커지고 작아지는 데 걸리는 초, mass: 몇 배 무거운 셈
//   light: 다른 차와 부딪힐 때 몇 배 가벼운 셈 · fly: 이보다 세게(m/s) 부딪히면 날아감, up: 위로 [처음, 세기마다, 최대] m/s, spin: 구르는 빠르기 (rad/s)
//   hurt: 부딪힌 상대 차가 받는 손상·흔들림 배율 · roll: 날아가 구르며 닳는 양 배율 · wheelR: 바퀴 반지름
//   (v0.161 사용자 요청 "RC카 좀 좋게 만들자" — 사용자 결정 '더 빠르게' · '거대화 더 자주·오래') dur 6 → 8초 · fill: 게이지가 차는 빠르기 1.5배 · 힘·접지는 아래 KIND_P.rc (0→100km/h 4.1 → 3.5초, 0→200 13.0 → 11.1초, 최고 255 → 259km/h)
export const RC = { dur: 8, fill: 1.5, big: 6, grow: 0.35, mass: 10, shove: 9, yaw: 1.1, slow: 1.5, drag: 0.8, light: 30, fly: 4.5, up: [1.6, 0.22, 6.5], spin: [6, 0.35, 13], hurt: 0.25, roll: 0.12, wheelR: 0.11 };
const _rev = {}, REV_PAD = (inp) => { Object.assign(_rev, inp); _rev.gas = 1; _rev.brake = 0; _rev.boost = false; return _rev; }; // (필살기 '오토바이 날리기': 안장에서 스로틀을 끝까지)
const LOST_PAD = { steer: 0, gas: 0, brake: 0.45, boost: false, hold: true }; // (v0.160) 조종기를 놓친 RC카: 신호가 끊기면 서는 진짜 RC카처럼 살살 브레이크 (js/rc/owner.js)
// (v0.133 사용자 결정) 마라토너: 1.8m 사람 — 패시브 '러너스 하이' + 누르는 능력 '얻어 타기', 부딪히면 나뒹굴다 일어남, 최고 속도는 낮고 코너·제동이 좋음
//   러너스 하이: 안 부딪히고 달릴수록(초속 minV m 넘게) highT초에 걸쳐 0 → 1, 다 차면 공기 저항 −drag·힘 +pow (최고 시속 약 229 → 253km). 초속 bump m 넘게 부딪히면 0부터
//   얻어 타기: 가속 두 번 → 앞 range m 안 가장 가까운 차 위로 jump초 동안 뛰어올라 최대 dur초 타고 있음(무적), 끝나면 앞으로 push m/s 더 빠르게·up m/s로 뛰어내림 (타고 있을 때 또 누르면 바로). 쓸 차가 없으면 게이지를 안 씀
//   fall·down·up·grace: 쓰러짐 (말과 같은 뜻), light: 부딪힐 때 몇 배 가벼운 셈, toss: 날아가는 높이 [처음, 세기마다, 최대] m/s
export const RUNNER = { highT: 35, minV: 14, bump: 2, drag: 0.2, pow: 0.1, cost: 0.5, range: 45, jump: 0.5, dur: 4, push: 7, up: 4.6, hop: 1.5, fall: 6, down: 1.7, upT: 0.6, grace: 1.5, light: 14, fly: 5, toss: [0.8, 0.13, 3.4],
  seat: { sport: [-0.15, 1.17], classic: [-0.1, 1.47], horse: [-0.72, 1.46], rc: [0, 0.3], sled: [-0.3, 1.55] } }; // (v0.149 썰매: 이제 차 가운데 = 루돌프, 그 등 위) // 올라서는 자리 (차 가운데에서 앞으로, 높이 m)
// (v0.142 사용자 결정 '하늘 날기 · 얼음·눈에서 안 미끄러짐 · 약 6m') 루돌프 썰매: 가속 두 번 → 게이지 cost만큼 쓰고 dur초 동안 높이 h m로 떠서 달림
//   up·down: 떠오르고 내려앉는 초 · 떠 있는 동안: 차·가드레일에 안 부딪히고, 길 밖에서도 안 느려지고, 공기 저항 −drag
//   (v0.144 사용자 요청 "날 때 가드레일이나 장애물 위로 날기 가능하게") 코스 밖으로도 날아감. 앞 look초 길에 나무·집·언덕이 있으면 그 위 over m까지 솟음 (climb·sink: 오르내리는 최고 빠르기 m/s).
//   내려앉을 자리가 막혀 있으면 hold초까지 더 떠 있음 · 맵 밖에 서 있어도 날아오름 · AI는 예전처럼 코스 안에서만
// (v0.150 사용자 요청 "마라토너 발동능력 자리 뺏기로 바꿔주고 쓰면 주변 차 중 하나 레이서 끌어서 내리게 하고 자기가 거기 탈 것 잠깐 타게,
//   떨어져 나간 레이서는 마라토너가 자기 탈 것 타는 동안 마라토너처럼 레이서 모습으로 달릴 수 있게") 얻어 타기 대신 자리 뺏기:
//   가속 두 번 → 게이지 cost를 쓰고, 앞 ahead m ~ 뒤 behind m 안(코스 거리) 가장 가까운 탈것의 레이서를 끌어내려 dur초 동안 그 탈것을 몲.
//   끌려난 레이서는 그동안 마라토너 몸으로 옆 side m에 넘어졌다가(쓰러짐 RUNNER.down초) 일어나 달림 (빠르기는 keep배로 시작).
//   타는 동안 둘 다 능력·부스트를 못 씀. 또 누르면 바로 내림. 끝나면 마라토너는 운전석 옆으로 뛰어내리고(up m/s), 레이서가 그 자리에서 탈것을 돌려받음 (v0.154).
//   pass: 바꾼 뒤 안 부딪히는 초 · 탈것이 부서지면(완전히) 바로 내림
//   (v0.176 사용자 "게이지 많이 채워야하게 해주고 한번으로" → cost 1: 꽉 채워야 한 번 · "뺏긴사람이 다시 뺏긴 탈것으로 돌아오는 것도 약간 이상해" → 사용자 결정 '새 차가 와서 태움')
//   시간이 끝나면 뺏어 간 탈것은 부서지고(그림만, 점수와 상관없음), 뺏긴 사람에게는 come초에 걸쳐 새 탈것이 뒤에서 달려와 뛰던 그 자리에서 탐. roll: 탄 순간 적어도 이 빠르기 m/s (뺏길 때보다 빠르진 않게)
export const STEAL = { cost: 1, dur: 6, ahead: 30, behind: 12, side: 2.4, keep: 0.6, pass: 1.2, up: 4.6, door: 1.1, kick: 2.5, wait: 3, come: 1.4, roll: 26 }; // (v0.155 wait: 시간이 다 돼도 공중·나는 중이면 더 기다리는 최대 초) // (v0.154 door·kick: 끝날 때 마라토너가 운전석 옆으로 뛰어내리는 자리 m·옆 빠르기 m/s)
// (v0.152 사용자 "날기 눌러서 부스터처럼 쓰게 … 꾹 눌러서 게이지 형태로 … 게이지 좀 적게") 누르면 떠오르고(start만큼 씀), 꾹 누르는 동안 높이 떠서 1초에 drain씩 닳음 → 떼거나 다 쓰면 cruise초 뒤 내려옴
//   dur = 살짝 눌렀을 때 가장 짧게 나는 시간 (up 떠오름 + cruise + down 내려옴). 가득 찬 게이지로 약 4.5초 (예전엔 4초 × 2번)
export const SLED = { start: 0.15, drain: 0.3, cruise: 0.2, dur: 1.7, ai: 1.6, h: 3.6, up: 0.7, down: 0.8, drag: 0.12, look: 1.5, over: 1.2, climb: 26, sink: 13, hold: 4,
  // (v0.242) 머리 위 것에 닿을 때 [앞 m, 발밑에서 높이 m, 옆 반 m]: 루돌프의 코·뿔·목·등 · duck 이만큼(m)까지 걸리면 고개를 숙여 지나감 · crash 이보다 깊으면 정면으로 박고 떨어짐 (매달린 신호판은 lamp) · push 눌리는 빠르기 · back 지나간 뒤 돌아오는 빠르기 m/s · slow 쿵 할 때 잃는 빠르기 (세기 1마다) · ahead 이만큼 초 앞까지 보고 dip m/s로 미리 숙임
  top: [[0.98, 2.0, 0.2], [0.6, 2.5, 0.36], [0.1, 1.75, 0.3], [-0.6, 1.5, 0.34], [-1.0, 1.45, 0.34]], duck: 0.5, crash: 1.25, lamp: 0.5, push: 34, back: 6, slow: 0.03, ahead: 0.16, dip: 7 };
// (오토바이, 사용자 결정) 빠르고 잘 서고 잘 꺾지만 약함. 윌리 = 가속 두 번 꾹: 게이지가 남은 동안 앞바퀴를 들고 급가속(force), 앞차에 닿으면 밟고 넘어감 / 기본 효과 발차기 = 3초 옆에 있던 탈것을 저절로 참
//   윌리: dur 가득 찬 게이지로 쓰는 초 · rise 앞바퀴가 다 들리는 초 · push 밟고 넘을 때 그 차보다 빨라지는 m/s · over 그 차 지붕 위 여유 m · hop 가장 낮게 떠도 이만큼 m (v0.162 낮은 RC카를 넘을 때도 한 바퀴 돌 틈이 있게) · pass 넘는 동안 안 부딪히는 초 · top 탈것마다 지붕 높이 m
//     turn: 윌리 중 핸들이 덜 꺾이는 정도 (사용자 결정 '조금 덜 꺾임') · trod: 밟힌 차가 느려지는 초 (사용자 결정 '잠깐 느려짐', 손상은 없음)
//   발차기: kickT 옆에 있는 초 · side 몸통 사이 틈 m · loose 잠깐 벗어나도 봐주는 초 · shove 밀리는 빠르기 m/s · wob 휘청거리는 초 [핸들이 먹는 정도, 저절로 흔들리는 정도]
//   공중 회전 (v0.162 사용자 "오토바이 공중에서 윌리하면 회전하게 멋지게" — 사용자 결정: 뒤로 한 바퀴 · 앞차를 밟고 넘을 때도 · 다 돌고 내리면 게이지 보상 · 덜 돌아도 안 넘어짐):
//     need 내려앉기까지 이만큼 초는 남아야 돎 · lead 내려앉기 이만큼 초 전에 다 돎 · t 한 바퀴 도는 초 [가장 빨리, 가장 천천히] · g 보상으로 차는 게이지 [한 바퀴, 두 바퀴, 세 바퀴]
//     more (v0.163 사용자 "잘 하면 더 돌기도 가능하게"): 도는 동안 가속을 뗐다 다시 누를 때마다 한 바퀴 더 (max까지, 그만큼 빨리 돎 — 한 바퀴 t초보다 빨리는 못 돎).
//       남은 시간이 모자라도 risk배까지는 돌기 시작함 → 덜 돌고 내려앉으면 보상 없음 (욕심낸 값, 안 넘어지는 건 그대로). gap: 이보다 짧게 뗀 건 손가락이 떨린 것 · ok: 이만큼(바퀴) 모자란 건 봐줌
//   사고: 초속 fall m 넘게 부딪히면 레이서가 튕겨 나가고(ej = 나가는 빠르기) down초 뒤 다시 탐 (그중 마지막 upT초는 올라타는 동작), 그 뒤 grace초는 또 안 넘어짐
export const BIKE = { dur: 3, force: 1.7, rise: 0.25, push: 7.5, over: 0.45, hop: 1.25, pass: 1.3, turn: 0.3, trod: 0.6, top: { sport: 1.15, classic: 1.45, horse: 1.5, runner: 1.6, rc: 0.35, sled: 1.3, bike: 1.2, bit: 1.25 },
  kickT: 3, side: 1.7, loose: 0.35, minV: 8, shove: 7, wob: 1.3, wobK: [0.4, 0.4], fall: 7.5, down: 2.8, upT: 0.7, grace: 1.5, slide: 0.35,
  flip: { need: 0.55, lead: 0.42, t: [0.55, 1.0], g: [0.4, 0.8, 1], more: { max: 3, lead: 0.1, t: 0.36, risk: 0.5, gap: 0.04, ok: 0.08, soft: 0.05 } } };
// (v0.163 사용자 "도트 자동차 하나 만들어줘" — 이름 '8비트'는 사용자가 고름, 능력·숫자는 내가 정한 기본값)
//   글리치: 가속 두 번 → 게이지 cost를 쓰고 t초 동안 네모 조각으로 흩어져 코스를 따라 dist m 앞자리로 (차선은 그대로). 그동안과 뒤 pass초는 안 부딪히고 안 다침
//     minV 이보다 느리면(m/s) 안 됨 · gap 점프대 앞 이만큼 m 안에선 안 됨 (끊긴 길 위에 나타나지 않게) · 길 밖에서도 안 됨
//   컨티뉴 (기본 효과): 한 판에 한 번, 부서져도 wait초 뒤 그 자리에서 내구도 hp%로 바로 이어서 달림 (리타이어로 안 침 — js/main.js respawnTick · js/score.js)
export const BIT = { cost: 0.5, t: 0.36, dist: 18, pass: 0.45, minV: 8, gap: 70, wait: 1.1, hp: 60 };
const ULT_BOTH = 0.3; // 필살기로 미는 동안 부스트도 같이 쓰면 더해지는 배율
const NIMBLE = { ...CAR.slide, turn: 1.25, w: 9, rate: 170, way: 0.18 }; // (v0.249 드리프트가 원래 잘 꺾이던 두 탈것은 예전 값 그대로)
const LIGHT = { rc: 30, runner: 14, bike: 4 }; // 부딪힐 때 가벼운 탈것
const KIND_P = {
  runner: { drag: 0.91, mu: 1.58, brakeForce: 17500, brakeManual: 26000, halfLength: 0.35, halfWidth: 0.3, offGrip: 1, offDrag: 0, offRoll: 2.2, slide: NIMBLE },
  rc: { drag: 0.708, peakTorque: 600, tractionShare: 1.1, brakeForce: 14900, brakeManual: 20500, halfLength: 0.5, halfWidth: 0.335, offRoll: 0.35 },
  classic: { drag: 0.705, brakeForce: 14600, brakeManual: 19000, offRoll: 1.3 },
  sled: { drag: 0.827, mu: 1.42, peakTorque: 650, tractionShare: 1.12, brakeForce: 13900, brakeManual: 17900, halfLength: 1.15, halfWidth: 0.45, offRoll: 1.15 }, // (v0.149 몸은 루돌프만 — 썰매는 줄로 따로, js/sled/tow.js)
  bike: { drag: 0.592, mu: 1.5, brakeForce: 17000, brakeManual: 25500, halfLength: 1.05, halfWidth: 0.38, slide: NIMBLE },
  bit: { drag: 0.64, brakeForce: 16300, brakeManual: 23500, offRoll: 0.86 },
  horse: { drag: 0.7444, brakeForce: 13700, brakeManual: 17480, halfLength: 1.5, halfWidth: 0.5, offGrip: 1, offDrag: 0, offRoll: 2.8 },
};
const TOUGH = { classic: 1.3, rc: 0.4, runner: 0.8, sled: 1.1, bike: 0.6, bit: 0.9 };
const SLIDE = { steer: 0, gas: 0, brake: BIKE.slide, hold: true, boost: false }; // 넘어져 미끄러지는 오토바이
const LIE = { steer: 0, gas: 0, brake: 0.6, hold: true, boost: false }; // 쓰러져 있는 동안: 끌리며 섬

// (v0.051 사용자 요청 "먼저 출발하면 엔진 고장나서 느려지고, 빨리 알맞게 누르면 0.몇몇 뜨면서 가속") 출발 — 차 쪽:
//   부정 출발 = penT초 동안 엔진 힘 pen배 (사용자 결정 '잠깐 고장': 5초 동안 절반), 빠른 출발 = launchT초 동안 부스트처럼(게이지 안 씀) +
//   굴리는 힘 한계 grip배 (출발할 땐 바퀴 마찰이 한계라 부스트 힘만으로는 안 빨라짐 — 잘 맞춘 출발 = 덜 헛돎)
export const LAUNCH = { pen: 0.5, grip: 1.3 };

// 가속 두 번 (v0.048 부스트): 짧게(press초 안) 눌렀다 떼고 gap초 안에 다시 누르면 → 그 누른 동안 arm. 누름·뗌이 생길 때마다 부름 (t: 초)
// (v0.050 사용자 요청 "가끔 가속 꾹 누르다가 부스터 되는 버그": 화면 페달에서 손가락이 떨려 flick초 안에 떨어졌다 다시 붙는 건 뗀 게 아니라 계속 누른 걸로.
//   키보드는 떨림이 없으니 flick 0 — 빠르게 두 번 누르는 걸 막지 않게)
export const TAP = { press: 0.35, gap: 0.3, flick: 0.06 };
export const tapState = () => ({ down: false, dn: -1e9, up: -1e9, arm: false, armWas: false });
export function boostTap(s, down, t = performance.now() / 1000, flick = TAP.flick) {
  if (down && !s.down) {
    if (t - s.up < flick) { s.down = true; s.arm = s.armWas; return s.arm; } // 떨림: 그대로 누르고 있던 걸로 (누른 시각·부스트도 그대로)
    s.arm = t - s.up < TAP.gap && s.up - s.dn < TAP.press; s.dn = t;
  } else if (!down && s.down) { s.up = t; s.armWas = s.arm; s.arm = false; }
  s.down = down;
  return s.arm && down;
}

// 단순 타이어: 미끄럼 각 → 옆 힘 (최대 = 그 바퀴가 버틸 수 있는 힘)
function tire(alpha, cap, peak, shape) {
  const B = Math.tan(Math.PI / (2 * shape)) / peak;
  return cap * Math.sin(shape * Math.atan(B * alpha));
}

// (도시) 코스 s 자리가 높이 z보다 한참 위에 있는 고가인가
const deckOver = (track, s, z) => { const i = Math.round(s / track.seg) % track.count; return track.decks.length > 0 && !!track.bridge[i] && track.z[i] > z + 6; };

export class Car {
  constructor(params = CAR) {
    this.p = params;
    this.dmg = new Damage(); // 손상 (v0.034): 복귀·맵 밖 복귀(reset)로는 안 없어짐 — 새 판에 dmg.reset()
    this.autoReturn = true; // 맵 밖으로 나가면 저절로 복귀 (AI). 사람 차는 false: 맵 밖에서도 운전하고 R(복귀)로만 돌아옴 (v0.040)
    this.boost = { g: BOOST.start, on: false, n: 0 }; // (v0.048) 게이지 0~1 · 지금 켜짐 · 켠 횟수 — 복귀(R)로는 그대로, 새 판에 boostReset()
    this.launchT = 0; this.penT = 0; // (v0.051 출발) 빠른 출발 부스트 남은 초 · 부정 출발 엔진 고장 남은 초
    this.bigT = 0; this.bigK = 0; this.bigs = 0; this.bashT = 0; this.bashes = 0; // (v0.135) RC카 거대화 남은 초 · 커진 정도 0~1 · 쓴 횟수 | 거대한 RC카에 튕겨 힘이 빠진 남은 초 · 튕긴 횟수
    this.slowK = this.coldK = 1; this.hushT = -1; this.rush = this.raid = this.volt = this.vcoast = this.bomb = this.th = this.held = this.thrown = null; // (필살기 '잔상') 내 시간이 흐르는 빠르기 · 마라토너가 쓰는 중
    this.ult = null; this.ultF = 1; this.burnT = 0; this.burnK = 0; this.fire = null; this.ultR = false; // (필살기 js/ult, ultR: 필살기로 로봇인 중) 게이지·쓰는 중 · 미는 힘 배율 · 불에 타는 남은 초 · 타는 정도 0~1 · 스포츠카가 남긴 불길
    this.deadT = 0; this.safeT = 0; // (v0.110) 부서져 있은 초 (main.js respawnTick) · 다시 나온 뒤 안 부딪히는 남은 초
    this.reset(0, 0, 0);
  }

  // 부스트 중에 미는 힘 배율 (출발 부스트는 다 같음) (v0.206 스포츠카는 더 세게)
  get _bst() { const b = !this.boost.on ? 1 : this.launchT > 0 ? (this.padOn ? BOOST.sport : BOOST.force) /* (네모 세상 발판은 더 세게) */ : this._kind === 'bike' ? BIKE.force : this._kind === 'sport' ? BOOST.sport : BOOST.force; return this.ultF > 1 ? Math.max(b, this.ultF) + (b > 1 ? ULT_BOTH : 0) : b; } // (필살기로 미는 동안 부스트까지 쓰면 조금 더)

  // (v0.095) 탈것 종류: 'sport' | 'classic' | 'horse' — 말은 몸 크기·땅 성질이 다르고, 떨어질 부품이 없음
  get kind() { return this._kind; }
  set kind(k) {
    this._kind = k;
    const b = this.p.base || this.p, o = KIND_P[k];
    this.p = o ? { ...b, ...o, base: b } : b;
    this.dmg.simple = this.legs; this.high = 0; this.ride = null; this.dmg.tough = TOUGH[k] || 1; this.dmg.kind = k;
  }
  get legs() { return this._kind === 'horse' || this._kind === 'runner' || this._kind === 'sled'; } // 다리로 달림 (구르지 않고 쓰러짐, 떨어질 부품·기어·불꽃이 없음)
  get riding() { return this.remote ? !!this.rideOn : !!this.ride; } // (v0.133 남의 차에 얻어 탐)
  // 수동 변속 (말은 기어가 없어서 늘 저절로 — 메뉴에서 수동을 골라 둬도)
  get manual() { return this._manual && !this.legs; }
  set manual(v) { this._manual = !!v; }
  // (v0.135) RC카가 거대한 중 · 지금 몇 배 크기
  get big() { return this.remote ? !!this.bigOn : this.bigT > 0; }
  get glitch() { return this.remote ? !!this.glOn : this.glT > 0; } // (v0.163 8비트가 조각으로 흩어져 앞으로 가는 중)
  get canContinue() { return this._kind === 'bit' && !this.contUsed && !(this.swap && this.swap.thief); } // (컨티뉴가 남음 — 자리를 뺏은 사람은 못 씀)
  get bigSize() { return 1 + (RC.big - 1) * this.bigK; }
  _grow(dt) {
    const to = this.big ? 1 : 0; if (this.bigK === to) return;
    this.bigK = to ? Math.min(1, this.bigK + dt / RC.grow) : Math.max(0, this.bigK - dt / RC.grow);
    this.p.halfLength = KIND_P.rc.halfLength * this.bigSize; this.p.halfWidth = KIND_P.rc.halfWidth * this.bigSize; // (RC카의 p는 제 것이라 바꿔도 됨)
  }
  // 쓰러지는 중 (일어나는 동작 전까지 — 그림·온라인·리플레이)
  get down() { return this.remote ? !!this.downOn : (this.downT || 0) > (this._kind === 'runner' ? RUNNER.upT : this._kind === 'bike' ? BIKE.upT : HORSE.up); }
  // (오토바이) 앞바퀴를 들고 있음 (출발 부스트는 빼고) · 들린 정도 whK 0~1 (그림)
  get wheelie() { return this._kind === 'bike' && (this.remote ? !!this.boostOn : !!this.boost.on && !(this.launchT > 0)) && !this.down; }
  // (v0.142) 썰매가 떠 있는 정도 0~1
  get sky() { if (this._kind !== 'sled') return 0; if (this.remote) return this.skyK || 0; const t = this.skyT || 0; if (!(t > 0)) return 0; const a = Math.min(1, (SLED.dur - t) / SLED.up), b = Math.min(1, t / SLED.down), k = Math.max(0, Math.min(a, b)); return k * k * (3 - 2 * k); }
  get air() { return this.remote ? !!this.airOn : !!(this.out && this.tumble && this.tumble.air); }
  _spark(x, y, z, vx, vy, k, sx = 0, sy = 0) { if (this.kind === 'rc') spark(x, y, z - 0.15, vx, vy, k * 0.4, sx, sy, 0.4); else if (!this.legs) spark(x, y, z, vx, vy, k, sx, sy); } // (말은 불꽃이 안 튐, RC카는 작게)

  boostReset(g = BOOST.start) { const B = this.boost; B.g = g; B.on = B.was = B.reqWas = B.lock = false; this.robotOn = false; this.chase = 0; armClear(this); this.launchT = 0; this.padOn = false; this.penT = 0; this.bigT = 0; this.bashT = 0; this.skyT = 0; this.glT = 0; this.contUsed = false; } // (v0.163 컨티뉴도 새 판마다) // (v0.051 새 판: 출발 부스트·엔진 고장도 없앰 · v0.081 로봇도)

  // (v0.048) 부스트: 켤지 정하고 게이지를 씀 / 안 쓰면 드리프트·슬립스트림·시간으로 채움 (점프는 fly에서)
  //   req = 가속 두 번 누르고 있음, ok = 지금 쓸 수 있음 (가속 꽉·브레이크·사이드 아님·앞으로)
  //   (v0.050 사용자 요청 "부족해서 끊기면 다시 두 번 꾹 눌러야": 쓰다가 끊기거나(게이지 다 닳음·브레이크·사이드) 두 번 누른 순간 못 켰으면
  //    가속을 떼고 다시 두 번 누를 때까지 안 켬 — 예전엔 누른 채로 게이지가 조금 차면 저절로 다시 켜졌음)
  _boost(dt, req, ok, sp) {
    const B = this.boost;
    if (this.swapHold) { if (!req) this.swapHold = false; req = false; } // (v0.155 뺏으려고 누른 걸 떼기 전엔 그 탈것 능력이 안 켜짐)
    if (this.penT > 0) this.penT = Math.max(0, this.penT - dt);
    if (this.launchT > 0) { // (v0.051) 빠른 출발 부스트: 정해진 시간 동안 (가속을 누르고 있을 때), 게이지는 그대로
      this.launchT = Math.max(0, this.launchT - dt); if (!this.launchT) this.padOn = false;
      const was = B.was, g = B.g;
      if (ok && this._skill(dt, req, ok, sp)) B.g = Math.min(B.g, g); // (v0.134) 출발 부스트 중에도 점프·변신·전파·얻어타기가 먹힘 (게이지는 안 참)
      B.on = ok; B.reqWas = req;
      if (B.on && !was) B.n++;
      B.was = B.on;
      if (B.on) return;
    }
    if (this._skill(dt, req, ok, sp)) return;
    if (!req) B.lock = false;
    const can = ok && B.g > (B.on ? 0 : BOOST.min);
    if (req && !B.reqWas && !can) B.lock = true;
    B.reqWas = req;
    B.on = req && !B.lock && can;
    if (B.was && !B.on && req) B.lock = true;
    if (B.on && !B.was) B.n++;
    B.was = B.on;
    if (B.on) { B.g = Math.max(0, B.g - dt / (this._kind === 'bike' ? BIKE.dur : BOOST.dur)); return; }
    let add = BOOST.time + BOOST.draft * (this.draft || 0);
    const beta = sp > 3 ? Math.abs(Math.atan2(this.v, Math.abs(this.u))) * (180 / Math.PI) : 0;
    if (beta > 10 && sp > 8.3) add += (beta - 8) * sp * 0.05 * BOOST.drift;
    B.g = Math.min(1, B.g + add * chaseFill(this.chase) * dt);
  }

  // 부스트 대신 쓰는 탈것별 능력 (능력이 따로 없는 스포츠카·종류 없는 차면 false)
  _skill(dt, req, ok, sp) {
    if (this.swap && !this.swap.thief) { this._swapped(req); return true; } // (v0.150 자리 뺏기: 뺏긴 쪽은 능력 없음 · v0.155 뺏은 쪽은 그 탈것 능력을 씀 — 아래 kind대로)
    if (this.kind === 'classic') this._reach(dt, req, ok, sp); // (v0.245 클래식은 부스트 대신 로봇 팔 — v0.244까지는 변신)
    else if (this.kind === 'horse') this._jump(dt, req, ok, sp); // (v0.095 말은 부스트 대신 점프)
    else if (this.kind === 'rc') this._giant(dt, req, sp); // (v0.135 RC카는 부스트 대신 거대화)
    else if (this.kind === 'runner') this._hitch(dt, req, sp);
    else if (this.kind === 'sled') this._soar(dt, req, sp);
    else if (this.kind === 'bit') this._blink(dt, req, sp); // (v0.163 8비트는 부스트 대신 글리치)
    else return false;
    return true;
  }

  // (v0.245) 클래식 로봇 팔: 두 번 누른 순간 한 번 → 잡을 차는 armAll이 고름 (게이지도 거기서 씀). 앞지른 뒤 slingT초 동안은 부스트처럼 밀림. 게이지는 부스트와 같은 법으로 참 (js/classic/arm.js)
  _reach(dt, req, ok, sp) {
    const B = this.boost;
    if (this.slingT > 0) this.slingT = Math.max(0, this.slingT - dt);
    B.on = this.slingT > 0 && ok; B.was = B.on;
    if (req && !B.reqWas && !this.arm && B.g >= ARM.cost - 1e-6 && !this.dmg.dead) this.armReq = true;
    B.reqWas = req; this._fill(dt, sp, ARM.fill);
  }

  // (v0.095) 말 점프: 두 번 누른 순간 한 번 (누르고 있어도 또 안 뜀). 게이지는 부스트와 같은 법으로 참
  _jump(dt, req, ok, sp) {
    const B = this.boost;
    B.on = B.was = false;
    if (req && !B.reqWas && ok && !this.air && B.g >= HORSE.cost - 1e-6) { B.g = Math.max(0, B.g - HORSE.cost); B.n++; this.hopReq = true; }
    B.reqWas = req;
    let add = BOOST.time + BOOST.draft * (this.draft || 0);
    const beta = sp > 3 ? Math.abs(Math.atan2(this.v, Math.abs(this.u))) * (180 / Math.PI) : 0;
    if (beta > 10 && sp > 8.3) add += (beta - 8) * sp * 0.05 * BOOST.drift;
    B.g = Math.min(1, B.g + add * chaseFill(this.chase) * dt);
  }
  // (v0.135) RC카 거대화: 가득 차야 쓰고, 거대한 동안 게이지가 닳음. 평소엔 부스트와 같은 법으로 참
  _giant(dt, req, sp) {
    const B = this.boost; B.on = B.was = false;
    if (this.bigT > 0) { this.bigT = Math.max(0, this.bigT - dt); B.g = this.bigT / RC.dur; B.reqWas = req; return; }
    if (req && !B.reqWas && B.g >= 0.999 && !this.dmg.dead) { this.bigT = RC.dur; this.bigs++; B.n++; B.reqWas = req; return; }
    B.reqWas = req; this._fill(dt, sp, RC.fill);
  }
  // (v0.133) 마라토너 얻어타기: 두 번 누른 순간 한 번 → 얻어 탈 차는 rideAll이 고름 (게이지도 거기서 씀)
  // (v0.150 사용자 요청 "자리 뺏기") 두 번 누른 순간 한 번 → 뺏을 차는 swapAll이 고름 (게이지도 거기서 씀)
  _hitch(dt, req, sp) {
    const B = this.boost; B.on = B.was = false;
    if (req && !B.reqWas && B.g >= STEAL.cost - 1e-6 && !this.dmg.dead && !(this.downT > 0) && !this.rush) this.swapReq = true; // (잔상을 쓰는 동안은 안 뺏음 — 뺏으면 잔상이 그 자리에서 끊김)
    B.reqWas = req; this._fill(dt, sp);
  }
  // (v0.150) 자리 뺏긴 동안: 능력·부스트는 안 쓰고 게이지도 안 참 (v0.155 사용자 요청 "탈것 뺏으면 내리기 버튼 말고 그 탈것 능력 나오게": 뺏은 쪽은 내리기 대신 그 탈것 능력)
  _swapped(req) {
    const B = this.boost; B.on = B.was = false;
    B.reqWas = req;
  }
  // (v0.163) 8비트 글리치: 두 번 누른 순간 한 번 (실제로 되는지는 길을 보고 _glitch가)
  _blink(dt, req, sp) {
    const B = this.boost; B.on = B.was = false;
    if (req && !B.reqWas && !(this.glT > 0) && B.g >= BIT.cost - 1e-6 && !this.dmg.dead && !this.out && this.u > BIT.minV) this.glReq = true; // (v0.193 !out: 공중·맵 밖에서 두 번 누른 게 기억됐다 길에 닿을 때 저절로 나가던 것)
    B.reqWas = req; this._fill(dt, sp);
  }
  // 흩어져 앞으로: 코스를 따라 옮기고(차선·코스에 대한 방향 그대로) 속도는 그대로
  _glitch(dt, track, q) {
    const G1 = BIT;
    if (this.glReq) {
      this.glReq = false; const L = track.length, a = track.gap ? (((track.gap[0] - q.s) % L) + L) % L : 1e9;
      if (Math.abs(q.d) > track.wallAt(q.i) + 0.5 || a < G1.gap + G1.dist || (track.gap && track.inGap(q.s)) || this.vAlong < G1.minV * 0.5) this.glNo = (this.glNo || 0) + 1;
      else { this.boost.g = Math.max(0, this.boost.g - G1.cost); this.boost.n++; this.glT = G1.t; this.glitches = (this.glitches || 0) + 1; const lim = track.wallAt(q.i) - this.p.halfWidth - 0.25; this.glD = clamp(q.d, -lim, lim); }
    }
    if (!(this.glT > 0)) return;
    const h = Math.min(dt, this.glT), k = this.glT / G1.t, ds = (G1.dist * h / G1.t) * (6 * k * (1 - k)), n = track.count, j = (q.i + 1) % n, e = Math.min(1, dt * 14); // (처음과 끝은 천천히 — 화면이 덜 튐)
    this.x += q.tx * ds + q.nx * (this.glD - q.d) * e; this.y += q.ty * ds + q.ny * (this.glD - q.d) * e;
    const c = track.tx[q.i] * track.ty[j] - track.ty[q.i] * track.tx[j]; this.heading += (Math.asin(clamp(c, -1, 1)) * ds) / track.seg; // 길이 휜 만큼 같이 돎
    this.glT -= h; this.glV = ds / dt; this.passT = Math.max(this.passT, G1.pass); this.dmg.god = true; if (this.glT <= 1e-6) { this.glT = 0; this.glV = 0; }
  }
  // (v0.142) 썰매 하늘 날기 (v0.144 맵 밖에 바로 서 있을 때도) · (v0.152) 부스터처럼 꾹 눌러서: 누르는 동안 떠 있고 게이지가 닳음, 떼면 내려옴
  _soar(dt, req, sp) {
    const B = this.boost; B.on = B.was = false;
    if (this.skyT > 0) {
      const S = SLED, top = S.down + S.cruise; // 이 아래로 skyT가 줄면 내려오기 시작
      if (this.skyHold && (!req || B.g <= 0 || this.dmg.dead)) this.skyHold = false; // 한 번 떼면 끝 (다시 눌러도 안 늘어남)
      if (this.skyHold && this.skyT <= top + 1e-9) { B.g = Math.max(0, B.g - S.drain * dt); this.skyT = top; } // 다 떠오른 뒤 꾹 누르는 동안: 높이 그대로 · 게이지 닳음 (떠오르는 값은 start로 이미 냄)
      B.reqWas = req; return;
    }
    this.skyHold = false;
    if (req && !B.reqWas && B.g >= SLED.start - 1e-6 && !this.dmg.dead && (!this.out || (this.out.upright && !this.out.fell && !this.autoReturn))) { B.g = Math.max(0, B.g - SLED.start); B.n++; this.skyT = SLED.dur; this.skyHold = true; this.skyB = null; this._skyS = this.out ? this.out.s : this.trackS; this.soars = (this.soars || 0) + 1; }
    B.reqWas = req; this._fill(dt, sp);
  }
  // (v0.144) 나는 높이: 바닥(skyB) + h·sky. 바닥은 도로·땅을 따라가다 앞길의 나무·집·언덕보다 높게 미리 솟음. 다 날고 코스 밖이면 맵 밖 물리로 → true
  _glide(dt, track, q) {
    const S = SLED, gr = track.ground, ch = Math.cos(this.heading), sh = Math.sin(this.heading), vx = this.u * ch - this.v * sh, vy = this.u * sh + this.v * ch, ob = track.obstacles, w = this.p.halfWidth + 0.7, k0 = this.sky;
    const G = this._sg || (this._sg = {}), L = this._sl || (this._sl = []), zNow = this.zGl; // zNow: 바로 전 높이 (터널 천장에 눌린 것까지)
    const floor = (x, y) => { q.px = x0; q.py = y0; q.bridge = !!(track.bridge && track.bridge[q.i]); q.gapS = null; return gr.at(x, y, q, G, zNow).h; }, x0 = this.x, y0 = this.y, inn = Math.abs(q.d) < track.wallAt(q.i);
    const C = track.skyIn ? track.skyIn(track, x0, y0, q, w, zNow) : null; // (도시: 건물이 너무 높아서 넘지 않고 늘 낮게 뜸. v0.235 난간은 넘어가고 건물 벽에만 막힘 — 예전엔 길·골목 안에서만)
    const pit = !!C && C.lo > q.z + 0.4 && q.z < zNow, on = inn && q.z < zNow + 0.5 && !(C && C.e > 50) && !pit, f = on ? q.z : Math.max(floor(x0, y0), C ? C.lo : -1e9); // (pit: 지하로 내려가는 길의 옹벽을 넘는 중 → 바닥은 바깥 땅)
    if (this.skyB === null || this.skyB === undefined) { this._skyLow = 0; this.skyB = this._skyF = f; this._skyV = 0; this._skyN = 0; this._skyTop = []; this._skyH = 0; }
    if (on && !deckOver(track, this._skyS, zNow)) this._skyS = q.s; // (마지막으로 길 위였던 자리: 고가에서 날아 내려가도 복귀는 그 자리로)
    const top = (x, y, r) => { let t = -1e9; if (ob) for (const o of ob.near(x, y, r, L)) if (!o.soft && !(C && o.r < 0.3) && !(track.skyMax && o.h > track.skyMax)) t = Math.max(t, o.z + o.h); return t; };
    // 앞길 훑기 (1초에 20번): 지금 도는 만큼 휘어진 길을 따라 [시각, 넘어야 할 높이]
    if (C) this._skyTop.length = 0;
    else if (this._skyN-- <= 0) {
      this._skyN = 12; const A = this._skyTop; A.length = 0; let x = x0, y = y0, h = Math.atan2(vy, vx); const sp = Math.hypot(vx, vy), st = 0.1;
      for (let t = 0; t <= S.look; t += st) {
        const o = top(x, y, w + sp * st * 0.5), g = gr.heightAt(x, y); A.push(t, Math.max(o + S.over, g + S.over)); // (도로 밖 언덕·절벽도)
        x += Math.cos(h) * sp * st; y += Math.sin(h) * sp * st; h += this.r * st;
      }
      this._skyAge = 0;
    }
    this._skyAge += dt;
    // 내려앉을 자리가 막혔거나 아직 너무 높으면 조금 더 떠 있음
    if (this.skyT < S.down + 0.05 && this._skyH < S.hold && (k0 > 0.25 || this.skyT > S.down)) {
      let bad = this.skyB - f > 2.5 || (!(C && C.e < 0) && top(x0, y0, w) > f + 0.3);
      for (let t = S.down * 0.7; t < 1.2 && !bad; t += 0.2) { const lx = x0 + vx * t, ly = y0 + vy * t, lq = track.closest(lx, ly, this.hint, this.z, this._ql || (this._ql = {})); bad = (!C && top(lx, ly, w) > -1e8) || (!!track.rails && t < S.down && Math.abs(lq.z - f) < 4 && Math.abs(Math.abs(lq.d) - track.wallAt(lq.i)) < (C ? this.p.halfWidth + 0.6 : w + 0.8)); }
      if (bad) { this.skyT = Math.min(S.down + 0.05, this.skyT + 2.5 * dt); this._skyH += dt; }
    }
    // 바닥 높이: 땅을 따라가되, 앞에 높은 게 있으면 닿기 전에 넘을 만큼 솟음
    const k = this.sky, fv = clamp((f - this._skyF) / dt, -10, 10); this._skyF = f; let want = clamp((f - this.skyB) * (Math.abs(f - this.skyB) < 1.5 ? 8 : 3.5), -S.sink, S.climb) + fv;
    if (this.skyT > S.down * 0.5) for (let i = 0, A = this._skyTop; i < A.length; i += 2) { const t = A[i] - this._skyAge; if (t < -0.12) continue; const need = A[i + 1] - S.h * Math.max(k, t > S.up ? 1 : k) - this.skyB; if (need > -2) want = Math.max(want, need / Math.max(0.15, t - 0.1)); }
    want = Math.min(want, S.climb + Math.max(0, fv)); this._skyV += clamp(want - this._skyV, -70 * dt, 110 * dt);
    if (Math.abs(f - this.skyB) < 0.02 && want <= fv + 0.1) { this.skyB = f; this._skyV = fv; } else this.skyB += this._skyV * dt;
    const lo = f - S.h * k * 0.8; if (this.skyB < lo) { this.skyB = Math.min(lo, this.skyB + 30 * dt); this._skyV = Math.max(this._skyV, fv); } // (v0.235 낮은 땅에서 높은 도로 위로 날아들 때 한 번에 1.5m 솟던 것 → 빠르게 이어서)
    this.z = this.skyB + S.h * k; q.px = x0; q.py = y0; if (this._ceil(dt, track, q, zNow)) return this._skyFall(track, q, (this.z - zNow) / dt); // (v0.242 머리 위 것 — 예전엔 도시 터널에서만 천장 밑으로 소리 없이 낮춰 줬음)
    let a = vx, b = vy; const stop = (nx, ny) => { const o = a * nx + b * ny; if (o > 0) { a -= nx * o; b -= ny * o; } }; // (nx, ny) 쪽으로 더 못 감
    if (Math.abs(q.d) > TUMBLE.far * 0.9) stop(q.nx * Math.sign(q.d), q.ny * Math.sign(q.d)); // (너무 멀리는 못 감)
    if (C && C.e > 0) {
      if (C.e < 1 && (zNow < C.over || (C.high && C.e < 0.6 && ch * C.nx + sh * C.ny < 0.26 && vx * C.nx + vy * C.ny < 9))) stop(C.nx, C.ny);
      else if (ob) { // 건물 벽: 부드럽게 밀려나고, 벽을 보고 있으면 벽을 따라 저절로 돎 (그냥 막기만 하면 벽 앞에 서 버림)
        let ox = 0, oy = 0; for (let n = 0; n < 2; n++) { const O = n ? track.air : ob, m = n ? w : w + 0.5 /* (벽에서는 조금 더 떨어짐: 위로 나온 턱에 안 닿게. air: 가게 차양) */; if (O) for (const o of O.near(x0, y0, m, L)) { const dx = o.x - x0, dy = o.y - y0, l = Math.hypot(dx, dy) || 1, p = m + o.r - l, t = o.z + o.h; if (o.r < 0.3 || o.z > this.z + 1 || t < f || (t < track.skyLow && t < this.z)) continue; ox += (dx / l) * p; oy += (dy / l) * p; } } // (가로등은 지나가고, 발밑의 옹벽은 넘어감)
        const p = Math.hypot(ox, oy); if (p > 1e-6) {
          const nx = ox / p, ny = oy / p, in_ = p * Math.min(1, dt * 12), v0 = Math.hypot(a, b); stop(nx, ny); this.x -= nx * in_; this.y -= ny * in_; this._skyW = { nx, ny, t: 0.3 };
          if (ch * nx + sh * ny > 0.05) { const e = (b + 3 * q.ty) * nx - (a + 3 * q.tx) * ny < 0 ? -1 : 1, tx = -ny * e, ty = nx * e, up = Math.max(0, 0.55 * v0 - (a * tx + b * ty)); a += tx * up; b += ty * up; this.heading += clamp(Math.atan2(ch * ty - sh * tx, ch * tx + sh * ty), -5 * dt, 5 * dt); } // (벽 쪽으로 가던 빠르기의 절반쯤은 벽을 따라 이어짐)
        }
      }
    }
    if (this._skyW) { const W = this._skyW, s = this.tow; if ((W.t -= dt) <= 0) this._skyW = null; else if (s) { const o = s.vx * W.nx + s.vy * W.ny; if (o > 0) { const k = o * (1 - Math.exp(-14 * dt)); s.vx -= W.nx * k; s.vy -= W.ny * k; } } } // (끌려오는 썰매도 벽 쪽으로는 같이 멈춤 — 안 그러면 루돌프를 앞질러 벽을 뚫고 지나갔다가 뒤로 옮겨졌음)
    if (a !== vx || b !== vy) { const c1 = Math.cos(this.heading), s1 = Math.sin(this.heading); this.u = a * c1 + b * s1; this.v = -a * s1 + b * c1; }
    if (this.skyT > 0) return false;
    this.skyB = null; const from = this._skyS, down = deckOver(track, from, this.z); if (on && this.z < q.z + 0.6) { if (down) this.fell = { s: from, t: 12 }; return false; }
    this.goOut(down || deckOver(track, q.s, this.z) ? from : q.s, track, false); this.tumble.v[2] = Math.min(0, this._skyV); return true;
  }
  // (v0.242) 나는 썰매가 머리 위 것에 닿음 (js/over.js): 살짝 걸릴 것은 미리 고개를 숙여 지나가고, 조금 깊으면 쿵 하고 눌리며 느려짐. 정면으로 박으면 true (_skyFall). q: 가까운 길 (px·py = 찾은 점), zNow: 바로 전 높이
  _ceil(dt, track, q, zNow) {
    const O = track.over, S = SLED, near = O ? O.near(q, this.x, this.y, 9) : null, was = this._skyLow || 0, z = this.z, z1 = z - was; let low = was, hit = 0, deep = 0, soon = 0, at = null; this.ceilCd = Math.max(0, (this.ceilCd || 0) - dt);
    if (near) {
      const ch = Math.cos(this.heading), sh = Math.sin(this.heading), vx = this.u * ch - this.v * sh, vy = this.u * sh + this.v * ch;
      for (const o of near) { if (o.t < OVER.away) continue; const vt = o.box ? vx * o.tx + vy * o.ty : vx * q.tx + vy * q.ty, far = Math.min(8, Math.abs(vt) * S.ahead); let fore = 0; // far: 이만큼 앞까지 봄 · fore: 앞에서 걸릴 깊이
        for (const [f, u, w] of S.top) for (const l of [w, -w]) {
          const x = this.x + f * ch - l * sh, y = this.y + f * sh + l * ch; let gap, b, t; // gap: 길 방향으로 남은 거리 (0 밑이면 바로 밑) · b 밑면 · t 윗면
          if (o.box) { const dx = x - o.x, dy = y - o.y, e = -dx * o.ty + dy * o.tx; if (e < o.d0 || e > o.d1) continue; const c = dx * o.tx + dy * o.ty; gap = (vt < 0 ? c : -c) - o.a; if (gap < -2 * o.a) continue; b = o.z0; t = o.z1; }
          else { const ox = x - q.px, oy = y - q.py, al = ox * q.tx + oy * q.ty, s = q.s + al; gap = Math.max(vt < 0 ? s - o.s1 : o.s0 - s, 0); if (vt < 0 ? s < o.s0 : s > o.s1) continue; b = O.top(o, q.d + ox * q.nx + oy * q.ny, q.z + q.gz * al); t = o.roof ?? b + o.thick; }
          const lap = z1 + u - b; if (lap <= 0 || z1 + 0.4 > t || gap > far) continue; // lap: 걸린 깊이
          if (gap > 0 || o.soft) fore = Math.max(fore, lap); else if (lap > hit) { hit = lap; at = o; }
        }
        if (at === o) deep = Math.max(hit, fore); else if (o.soft || fore <= S.duck) soon = Math.max(soon, fore); }
    }
    if (at && deep > (at.kg ? S.lamp : S.crash)) { this.z = z1; return true; }
    low = at ? low + Math.min(hit, S.push * dt) : soon ? low + Math.min(soon, S.dip * dt) : low - S.back * dt; this._skyLow = low = Math.max(0, Math.min(low, S.h * this.sky)); this.z = z - low;
    const v = at && !(this.ceilCd > 0) ? Math.max(deep > S.duck ? 2.5 + (deep - S.duck) * 14 : 0, was < 0.001 ? (z - zNow) / dt : 0) : 0; // 부딪힌 세기: 걸린 깊이 · 밑에서 솟던 빠르기
    if (v > 1.5) { this.touched = true; this.ceilCd = 0.35; this.ceilV = Math.min(9, v); this.u *= 1 - S.slow * this.ceilV; this.kickL = (this.kickL || 0) - this.ceilV * 0.25; if (this.dmg && !this.remote) this.dmg.hit(this.ceilV, 1, 0, 1, 0); this.overs = (this.overs || 0) + 1; this.overAt = { o: at, dv: this.ceilV, x: this.x + 0.6 * Math.cos(this.heading), y: this.y + 0.6 * Math.sin(this.heading), z: this.z + 2.3 }; }
    return false;
  }
  // 날다가 정면으로 박음: 날기가 끝나고 3D 강체로 (부딪힘은 js/tumble.js _over가 셈)
  _skyFall(track, q, vz) {
    const from = this._skyS ?? q.s; this.skyT = 0; this.skyHold = false; this.skyB = null; this._skyLow = 0; this.goOut(track.decks && deckOver(track, q.s, this.z) ? from : q.s, track, false); this.out.hop = true; this.tumble.v[2] = clamp(vz, -8, 4); return true;
  }
  // 게이지: 시간·슬립스트림·드리프트로 참
  _fill(dt, sp, k = 1) {
    const B = this.boost;
    let add = BOOST.time + BOOST.draft * (this.draft || 0);
    const beta = sp > 3 ? Math.abs(Math.atan2(this.v, Math.abs(this.u))) * (180 / Math.PI) : 0;
    if (beta > 10 && sp > 8.3) add += (beta - 8) * sp * 0.05 * BOOST.drift;
    B.g = Math.min(1, B.g + add * k * chaseFill(this.chase) * dt);
  }
  // 거대한 RC카에 튕긴 뒤: 옆으로 비켜난 뒤 끌리듯 느려짐 (핸들은 그대로)
  _bashed(inp) { const o = this._bi || (this._bi = {}); o.steer = inp.steer; const t = RC.slow - this.bashT; o.gas = 0; o.brake = Math.max(+inp.brake || 0, t > 0.25 ? RC.drag : 0); o.hold = inp.hold; o.boost = false; return o; }
  // (v0.133) 남의 차 위: 시간만 세고, 또 누르면 뛰어내림. 러너스 하이는 그대로 이어짐 · 무적
  _riding(dt, inp) {
    const R = this.ride, B = this.boost, req = !!inp.boost; R.t += dt;
    if (req && !B.reqWas && R.t > RUNNER.jump + 0.2) R.off = true;
    B.reqWas = req; B.on = B.was = false;
    this.dmg.god = true; this.slam = 0; this.hit = 0; this.touched = false; this.hb = false; this.flung = null; this.downT = 0; this.accLong = 0; this.accLat = 0; this.delta = 0; this.draft = 0;
    this.inGas = clamp(+inp.gas || 0, 0, 1); this.inBrk = 0; this.kickL = this.kickT = 0; this.railHit = null; this.rpm = this.p.idleRpm;
  }
  // 부딪혀 날아감 (v0.131 RC카): 밀린 쪽으로 구르며 뜸 → 맵 밖 물리(3D 강체)로, 바로 서서 내려앉으면 도로 물리로
  _fling(track) {
    const f = this.flung; this.flung = null;
    if (this.out || !track || !track.ground) return;
    this.goOut(this.trackS, track, false);
    if (this.kind === 'runner') { const T = RUNNER.toss; this.tumble.v[2] += Math.min(T[2], T[0] + f.v * T[1]); this.out.hop = true; this.flings = (this.flings || 0) + 1; return; } // (사람은 레그돌 — js/runner)
    const U = RC.up, S = RC.spin, up = Math.min(U[2], U[0] + f.v * U[1]), w = Math.min(S[2], S[0] + f.v * S[1]), tb = this.tumble;
    tb.v[2] += up; tb.w[0] += -f.ny * w; tb.w[1] += f.nx * w; tb.w[2] += f.s * w * 0.1; // (밀린 쪽으로 넘어감: 축 = 위 × 미는 쪽)
    this.out.hop = true; this.out.upright = false; this.flings = (this.flings || 0) + 1;
  }
  // 쓰러짐: 세게 부딪힌 다음 스텝에 시작 → 그동안 조종이 안 됨 (부서져 있는 동안은 그대로 누워 있음)
  _fall(dt, inp) {
    const bike = this.kind === 'bike', lie = bike ? SLIDE : LIE;
    const v = this.slam || 0, H = bike ? BIKE : this.kind === 'runner' ? RUNNER : HORSE, up = this.kind === 'runner' ? RUNNER.upT : bike ? BIKE.upT : HORSE.up; this.slam = 0;
    if (v > RUNNER.bump) this.high = 0; else if (this.kind === 'runner' && !this.downT && this.speed > RUNNER.minV && !this.touched0) this.high = Math.min(1, this.high + dt / RUNNER.highT); // (v0.133 러너스 하이)
    this.downCd = Math.max(0, (this.downCd || 0) - dt);
    if (this.dmg.dead) { this.downT = Math.max(this.downT || 0, up + 0.1); this.high = 0; if (bike && !this.ej) this._eject(); return lie; }
    if (v > H.fall && !(this.downT > 0) && !this.downCd) { this.downT = H.down; this.falls = (this.falls || 0) + 1; if (bike) this._eject(); }
    if (!(this.downT > 0)) return inp;
    this.downT = Math.max(0, this.downT - dt);
    if (this.kind === 'runner' && this.downT < up) this.faceReq = true; // (일어날 때 코스 쪽을 봄 — 누워 구르는 동안 몸이 어느 쪽으로 돌았든)
    if (!this.downT) { this.downCd = H.grace; this.ej = null; }
    return lie;
  }
  // (오토바이) 레이서가 부딪히기 바로 전 빠르기 그대로 튕겨 나감 (그림이 씀: 자리·세상 빠르기 m/s)
  _eject() { const p = this._pv || [0, 0]; this.ej = { x: this.x, y: this.y, z: this.z, h: this.heading, vx: p[0], vy: p[1], vz: Math.min(4.5, 1.2 + Math.hypot(p[0], p[1]) * 0.08) }; }
  // (오토바이 발차기) 차인 탈것: wobT초 동안 핸들이 덜 먹고 저절로 흔들림
  _wob(dt, inp) { const K = BIKE.wobK, k = Math.min(1, this.wobT / 0.5), o = this._wi || (this._wi = {}); this.wobT = Math.max(0, this.wobT - dt); Object.assign(o, inp); o.steer = clamp((+inp.steer || 0) * (1 - (1 - K[0]) * k) + Math.sin((BIKE.wob - this.wobT) * 11) * K[1] * k * (this.wobS || 1), -1, 1); return o; }
  // (오토바이 윌리) 앞차를 밟고 넘어감: 그 차 지붕 + over m를 넘게 뜨고, 그 차보다 push m/s 빠르게
  _climb(track) {
    const o = this.climb; this.climb = null;
    if (this.out || !track || !track.ground) return;
    this.u = Math.max(this.u, Math.max(0, o.u) + BIKE.push);
    this.goOut(this.trackS, track, false);
    this.tumble.v[2] = Math.max(0, this.tumble.v[2]) + Math.sqrt(2 * G * Math.max(BIKE.hop, (BIKE.top[o.kind] || 1.2) + BIKE.over));
    this.out.hop = true;
    this.flipReq = true; // (v0.162 사용자 결정 '앞차 넘을 때도 회전' — AI는 넘자마자 윌리를 놓아서 여기서 정해 둠)
  }
  // (v0.162 오토바이 공중 회전) 공중에서 윌리를 누르고 있으면 뒤로 한 바퀴. flip = 돈 각 (rad, 0 = 안 돎, 두 바퀴째면 2π를 넘음) — 그림만 돌고 물리 몸통은 그대로 서 있어서 덜 돌고 내려앉아도 안 넘어짐
  //   (v0.163) 도는 동안 가속을 다시 누르면 한 바퀴 더: flipG 돌기로 한 바퀴 수 · flipX 돈 바퀴 수 (소수) · flipD 한 바퀴에 걸리는 초
  //   flipN 돌기 시작한 수 (소리) · flipTaps 더 돌기로 한 수 (소리·글) · flips 다 돌고 바로 내려앉은 수 (게이지 보상·글, flipLast 바퀴 수) · flipMiss 욕심내다 덜 돌고 내려앉은 수
  _flip(dt, inp) {
    const F = BIKE.flip, M = F.more, sick = this.downT > 0 || this.dmg.dead || !!(this.out && this.out.fell), air = this.air && !sick;
    const gas = !this.autoReturn && +inp.gas > 0.5; let tap = gas && !this._fg && this._fgT > M.gap; this._fgT = gas ? 0 : (this._fgT || 0) + dt; this._fg = gas; // (더 돌기는 사람만)
    if (inp.taps !== undefined && !this.autoReturn) { tap = this._fp !== undefined && inp.taps > this._fp; this._fp = inp.taps; } // (화면 쪽이 진짜 시간으로 센 것 — js/main.js pressTick)
    if (!air) {
      if (this.flipD > 0 && !sick && this.flipG > 1 && this.flipG - this.flipX < M.ok) { this.flipD = 0; this.flipOk = true; } // (거의 다 돌았으면 봐줌)
      if (this.flipD > 0) { if (this.flipG > 1) this.flipMiss = (this.flipMiss || 0) + 1; } // 덜 돌고 내려앉음: 보상 없이 바로 섬 (남은 만큼은 js/bike/bike.js가 마저 돌림)
      else if (this.flipOk && !sick) { this.flipLast = this.flipG; this.boost.g = Math.min(1, this.boost.g + F.g[this.flipG - 1]); this.flips = (this.flips || 0) + 1; }
      this.flipD = this.flip = this.flipX = this.flipG = 0; this.flipOk = this.flipUsed = false; if (!this.out || sick) this.flipReq = false;
      return;
    }
    if (tap && this.flipUsed && this.flipG < M.max) {
      const rest = this.flipG + 1 - this.flipX, t = (this._airLeft() - M.lead) / rest;
      if (t > M.t * M.risk) { this.flipG++; this.flipD = clamp(t, M.t, this.flipD > 0 ? this.flipD : F.t[0]); this.flipOk = false; this.flipTaps = (this.flipTaps || 0) + 1; }
    }
    if (this.flipD > 0) {
      const n = this.flipG, E = (p) => (p < 0.5 ? -0.55 * p : 0.55 * (1 - p)) * (1 - 2 * p) ** 2, v = 1 / this.flipD; // E: 처음 반 바퀴와 마지막 반 바퀴만 천천히 시작하고 끝남 (고르게 도는 각에서 앞서거나 뒤진 몫, 반 바퀴에서 매끈하게 이어짐)
      // (v0.164) 한 바퀴 더 누르는 순간에도 멈칫하지 않게: 도는 빠르기(flipV)와 앞선 몫(flipE)을 갑자기 바꾸지 않고 이어 감
      this.flipV = this.flipV > 0 ? this.flipV + (v - this.flipV) * (1 - Math.exp(-dt / M.soft)) : v;
      const x = this.flipX = Math.min(n, this.flipX + dt * this.flipV), end = x > n - 0.5, e = x < 0.5 ? E(x) : end ? E(x - n + 1) : 0, d = dt * this.flipV * (x < 0.5 || end ? 0.56 : 0.25);
      this.flipE = clamp(e, this.flipE - d, this.flipE + d); this.flip = 2 * Math.PI * (x + this.flipE);
      if (x >= n) { this.flipD = this.flip = 0; this.flipOk = true; }
      return;
    }
    if (this.flipUsed || !(this.wheelie || this.flipReq)) return;
    const left = this._airLeft(); if (left < F.need) return;
    this.flipUsed = true; this.flipReq = false; this.flipX = this.flipV = this.flipE = 0; this.flipG = 1; this.flipD = clamp(left - F.lead, F.t[0], F.t[1]); this.flipN = (this.flipN || 0) + 1;
  }
  // 내려앉기까지 남은 시간 어림 (s): 지금 높이·위아래 빠르기로 (점프대는 무거운 중력, 틈 위에선 도로 높이)
  _airLeft() {
    const tb = this.tumble, q = tb._q, h = tb.hop, g = G * (h ? h.g : 1), wc = tb.wc, vz = h ? Math.min(tb.v[2], h.vz - g * h.t) : tb.v[2];
    const gz = this.out.jump && q ? q.z : wc && wc.length ? (wc[0].h + wc[wc.length - 1].h) / 2 : q ? q.z : this.z, up = Math.max(0, this.z - gz);
    return (vz + Math.sqrt(Math.max(0, vz * vz + 2 * g * up))) / g;
  }

  reset(x, y, heading, z = 0) {
    this.x = x; this.y = y; this.heading = heading; this.z = z; this.tow = null;
    if (ultBusy(this) && this.ult && this.ult.t > 0) this.ult.cut = true; // (필살기로 몸이 옮겨지던 중에 다른 데로 놓이면 거기서 끝. 땅에서 쓰는 동안이면 그대로 이어짐 — 예전엔 처음부터 다시 만들어져서 복귀한 자리에서 한 번 더 터졌음)
    this.th = this.held = this.thrown = this.raid = null; if (this.bomb && this.bomb.ph === 1) this.bomb = null; if (this.volt && this.volt.ph >= 1) this.volt = null; this.vcoast = null; armClear(this);
    this.way = null; // (v0.238 질러가기 — js/stray.js: 놓인 자리부터 새로 잼)
    this.skyT = 0; this.skyHold = false; this.skyB = null; // (v0.193 R·복귀하면 썰매 비행도 끝 — 예전엔 길 가운데에 놓여도 계속 날며 게이지가 닳음)
    this.pitch = 0; // 앞이 들리면 + (rad)
    this.vAlong = 0; // 코스 진행 방향으로의 속도 (거꾸로 가면 −)
    this.u = 0; this.v = 0; this.r = 0;
    this.delta = 0; // 앞바퀴 각 (rad, + = 왼쪽)
    this.gear = 1; // -1 = R, 1~6
    this._manual = this._manual || false; // 수동 변속 (메뉴에서 고름, 리셋해도 유지)
    this.rpm = this.p.idleRpm;
    this.shiftT = 0; this.revHold = 0;
    this.surface = 0; this.hint = -1; this.trackD = 0; this.trackS = 0; this.fell = null;
    this.accLong = 0; this.accLat = 0; // 몸으로 느끼는 가속도 (m/s², 카메라 흔들림용)
    this.hit = 0; // 이번 스텝 벽에 부딪힌 세기 (m/s)
    this.abs = this.abs !== false; // AI식 브레이크 (사람 차는 false: 더 세고 페달이 서서히)
    this.brakeIn = 0; // ABS 없을 때 실제 페달 (0.3초에 걸쳐 들어감)
    this.brkSkid = 0; // 급브레이크 자국 세기 (v0.043)
    this.hb = false; this.driftT = 0; this.hbRev = 0; this.sl = null; // 드리프트 (sl: v0.209 버티는 중이거나 놓고 서는 중의 셈)
    this.draft = 0; // 슬립스트림 세기 0~1 (draftAll이 정함)
    this.chase = 0; // (v0.245) 1등에게 뒤처진 정도 0~1 (js/chase.js chaseAll이 정함)
    this.roll = 0; // 옆으로 기운 각 (rad, 맵 밖으로 날아갈 때만)
    this.breach = null; // 방금 가드레일을 뚫음 { side, t: 남은 초 }
    this.out = null; // 가드레일을 뚫고 맵 밖: { t: 지난 시간, s: 뚫은 코스 위치, hitCd } (움직임은 this.tumble 강체)
    this.tumble = null;
    this.downT = 0; this.downCd = 0; this.slam = 0; this.hopReq = false; // (v0.095 말)
    this.flung = null; this.bashT = 0; // (v0.131 RC카)
    this.climb = null; this.trod = 0; this.wobT = 0; this.ej = null; this.slowK = this.coldK = 1; this.hushT = -1; this.whK = 0; this.kkT = 0; this.kkO = null; // (오토바이)
    this.flip = this.flipD = this.flipX = this.flipG = this.flipV = this.flipE = 0; this.flipOk = this.flipUsed = this.flipReq = false; // (v0.162 공중 회전)
    this.ride = null; this.rideReq = false; this.faceReq = false; this.passT = 0; // (v0.133 마라토너)
    this.glT = 0; this.glV = 0; this.glReq = false; // (v0.163 8비트 글리치)
    this.swapReq = false; this.swapOff = false; // (v0.150 자리 뺏기 — swap 자체는 swapEnd만 풂: 뺏긴 사람이 다시 나와도 이어짐)
  }

  get speed() { return Math.hypot(this.u, this.v); }
  get kmh() { return this.speed * 3.6; }
  get gearLabel() { return this.gear === -1 ? 'R' : String(this.gear); }

  ratio() {
    return this.gear === -1 ? this.p.reverseRatio : this.p.gears[this.gear - 1];
  }

  // 수동 변속 한 번: d = +1 올림, −1 내림. 바뀌었으면 true
  // 아케이드: 내리면 엔진이 레드라인을 넘을 단은 무시, 1단에서 내리면 R·R에서 올리면 1단 (거의 멈췄을 때만)
  shift(d) {
    if (this.legs) return false;
    const p = this.p, slow = Math.abs(this.u) < p.manualRSpeed;
    let g = this.gear;
    if (d > 0) g = g === -1 ? (slow ? 1 : g) : Math.min(p.gears.length, g + 1);
    else if (g === 1) g = slow ? -1 : g;
    else if (g > 1) {
      const rpm = (Math.abs(this.u) / p.wheelRadius) * (60 / (2 * Math.PI)) * p.gears[g - 2] * p.finalDrive;
      if (rpm <= p.redline) g--;
    }
    if (g === this.gear) return false;
    this.gear = g;
    this.shiftT = p.shiftTime;
    this.revHold = 0;
    return true;
  }

  // 지금 속도에서 앞바퀴가 꺾일 수 있는 최대 각 (rad): 저속은 maxSteer, 빠르면 타이어 한계로 도는 각
  maxSteerAngle(mu = this.p.mu * (this.muS || 1)) {
    const p = this.p, sp = Math.abs(this.u), L = p.a + p.b;
    const aMax = mu * (G + (p.downforce * this.aero() * this.u * this.u) / p.mass);
    const limit = sp > 0.5 ? Math.atan((L * aMax) / (sp * sp)) + p.steerLimitSlip * D2R : Infinity;
    return Math.min(p.maxSteer * D2R, limit);
  }

  // 원하는 앞바퀴 각(rad, + = 왼쪽)을 내려면 줘야 할 조향 입력 (-1..1, + = 오른쪽) — AI용
  steerFor(delta) {
    return clamp(-delta / this.maxSteerAngle(), -1, 1);
  }

  // 손상으로 줄어든 다운포스 (1 = 멀쩡): 앞(스플리터)·뒤(리어 윙) 몫을 합친 것
  aero() {
    const d = this.dmg, f = this.p.downforceFront;
    return d ? f * d.aeroF + (1 - f) * d.aeroR : 1;
  }

  // (v0.163) 컨티뉴: 부서진 그 자리에서 이어서 (길 밖이면 가까운 도로 가운데로). 흩어진 네모가 돌아와 다시 쌓임 (js/bit/fx.js)
  continueHere(track) {
    this.contUsed = true; this.continues = (this.continues || 0) + 1; const u = Math.max(8, this.u * 0.6), wasOut = !!this.out; if (this.out) this.resetToTrack(track); else { this.downT = 0; this.slam = 0; }
    this.dmg.revive(); this.dmg.hp = BIT.hp; this.dmg.noteHp = BIT.hp; this.dmg.ver++; this.u = Math.max(this.u, wasOut ? 0 : u); /* (v0.193 맵 밖에서 컨티뉴하면 멈춘 채로 — 예전엔 reset 뒤라 늘 달리던 속도로 나옴) */ this.gear = Math.max(1, this.gear); this.deadT = 0; this.safeT = 2;
  }

  // 도로 가운데로 다시 놓기 (복귀): 지금 위치에서 가장 가까운 중심선, 코스 방향, 멈춘 채
  // (v0.238 사용자가 고른 1번) 레이스에서 크게 질러간 자리면 가까운 길이 아니라 나간 자리 + 달린 만큼으로 (js/stray.js strayReset) — 예전엔 건너편 길 옆에서 누르면 코스를 절반 가까이 건너뛰었음
  resetToTrack(track) {
    let q = track.closest(this.x, this.y, this.hint, this.z); { const s = strayReset(track, this.way, q.s); if (s !== null) { this.backTo(track, s); return; } }
    const f = this.out && deckOver(track, this.out.s, this.z) ? this.out : this.fell; // (도시: 고가에서 떨어졌으면 밑의 다른 길이 아니라 떨어진 자리로)
    if (f && deckOver(track, f.s, this.z)) { const i = Math.round(f.s / track.seg) % track.count; q = track.closest(track.x[i], track.y[i], i, track.z[i]); }
    else if (deckOver(track, q.s, this.z)) { // (v0.235 땅에서 달리다 고가 가까이 가면 R이 20m 위 고가로 올려놓던 것 → 땅에 있는 길 중 가장 가까운 자리)
      let b = 1e18, k = -1; for (let i = 0; i < track.count; i++) { const d = (track.x[i] - this.x) ** 2 + (track.y[i] - this.y) ** 2; if (d < b && !(track.bridge[i] && track.z[i] > this.z + 6)) { b = d; k = i; } }
      if (k >= 0) q = track.closest(track.x[k], track.y[k], k, track.z[k]);
    }
    this.reset(q.cx, q.cy, Math.atan2(q.ty, q.tx), q.z);
    this.hint = q.i; this.trackS = q.s; this.trackD = 0; // (v0.040: 바로 코스 위치 — 결승선 근처에서 복귀해도 한 바퀴로 안 셈)
    this.teleported = (this.teleported || 0) + 1;
  }

  // inp: { steer: -1..1 (+ = 오른쪽), gas: 0~1, brake: 0~1, hold: 출발 전·완주 뒤처럼 브레이크로 세워만 둠(후진 안 함) }
  // (v0.149 썰매) 조종하는 몸은 루돌프, 썰매는 줄에 매여 따로 (js/sled/tow.js)
  step(dt, inp, track) {
    if (this.slowK < 1) dt *= this.slowK; // (필살기 '잔상': 마라토너 말고는 시간이 느리게 감)
    this._step(dt, inp, track);
    if (this._kind === 'sled' && !carried(this)) towStep(this, dt, track, true); else if (this.tow) this.tow = null; // (로봇에게 들리면 썰매까지 통째로)
  }
  // (v0.209) 드리프트 한 걸음: 앞·옆·도는 빠르기의 변화와 화면에 쓸 가속도. s: 핸들(-1..1, + = 왼쪽), aMax: 이 땅에서 옆으로 버티는 가속도, pull: 가는 쪽으로 밀거나 당기는 가속도
  _slide(dt, s, aMax, pull, track) {
    const P = this.p.slide, L = this.sl, V = Math.hypot(this.u, this.v), b = Math.atan2(this.v, this.u), k = Math.abs(s), ang = P.ang * D2R, lim = V / 7; // lim: 가장 작게 도는 반지름 7m
    let bd, w; // 각이 벌어지는 빠르기 · 가는 길이 꺾이는 빠르기
    if (L.out) { // 놓음: 각이 0으로
      if (V < 2 || Math.abs(this.r - L.r) > 0.05 || Math.abs(b - L.b) > 0.03) { this.sl = null; return null; } // (느리거나 부딪혔으면 그냥 타이어에 맡김)
      const g = this._bend(track, V, L.dir, this.heading + b); let w1 = Math.min(lim, (Math.max(0, s * L.dir) * aMax * 0.95) / V); // (서는 동안 역핸들은 안 먹음 — v0.040 "돌린 방향 유지")
      w1 += (Math.min(w1, g.near * V - P.along * g.skew) - w1) * g.inn; L.w += (L.dir * w1 - L.w) * (1 - Math.exp((-2 * dt) / P.way));
      bd = L.bd + (-P.out * P.out * b - 2 * P.out * L.bd) * dt; w = L.w + L.q * (1 - g.inn) * bd; L.along = pull; // (안쪽 벽이 가까우면 가던 쪽 그대로)
      if (Math.abs(b) < 1 * D2R && Math.abs(bd) < 0.1) this.sl = null;
    } else {
      const a = -Math.sign(s) * ang * k * (2 - k) * Math.min(1, V / P.full); // 핸들이 바라는 각 (꽁무니는 도는 바깥쪽으로)
      L.a = Math.abs(a) >= Math.abs(L.a) || (a * L.a < 0 && k > 0.25) ? a : a + (L.a - a) * Math.exp(-dt / P.keep); // 더 꺾으면 바로, 풀면 천천히
      const g = this._bend(track, V, s, this.heading + b), cap = Math.min(lim, (P.turn * aMax) / V), over = g.far > 0 ? V - Math.sqrt((P.turn * aMax * 0.95) / g.far) : 0; L.cap = cap; // cap: 가장 많이 꺾이는 빠르기, over: 앞길을 돌기엔 넘치는 빠르기
      let w1 = Math.max(k * cap, Math.min(cap, clamp((k - 0.1) / 0.35, 0, 1) * P.follow * g.near * V)); const par = g.near * V - P.along * g.skew; // par: 길과 나란히 가는 빠르기
      w1 += (Math.min(w1, par) - w1) * g.inn; w1 += (Math.max(w1, Math.min(cap * (1 + P.edge[0]), par)) - w1) * g.out; // 벽 가까이에선 벽을 따라감 (안쪽이면 덜, 바깥이면 더 꺾임)
      L.w += (Math.sign(s) * w1 - L.w) * (1 - Math.exp(-dt / P.way));
      const b0 = L.w - this.r; bd = clamp(b0 + (P.w * P.w * (L.a - b) - 2 * P.w * b0) * dt, -P.rate * D2R, P.rate * D2R); w = L.w; // 각은 넘치지 않는 스프링으로 버팀
      L.along = pull + (V > P.v0 ? -P.loss * (V - P.v0) * (0.4 + 0.6 * Math.min(1, Math.abs(b) / ang)) - P.edge[1] * g.out * clamp(0.3 - 5 * g.skew, 0, 1) - clamp(over * P.slow[0], 0, P.slow[1]) : Math.min(P.push, 0.4 * (P.v0 - V)));
    }
    const b1 = b + bd * dt, V1 = Math.max(0, V + L.along * dt);
    L.bd = bd; L.b = b1; L.r = w - bd; L.side = V * L.w;
    L.du = (V1 * Math.cos(b1) - this.u) / dt; L.dv = (V1 * Math.sin(b1) - this.v) / dt; L.dr = (L.r - this.r) / dt;
    return L;
  }
  // 꺾은 쪽(s)에서 본 길: near 지금 달릴 데(0.2~0.5초 앞)가 꺾인 정도(1/m), far 1.1초 앞까지 가장 센 데, inn·out 안쪽·바깥 벽에 가까운 정도(0~1, 벽이 뚫린 자리는 0), skew 가는 쪽(dir)이 길보다 안쪽을 보는 각
  _bend(track, V, s, dir) {
    const o = this._bd || (this._bd = { near: 0, far: 0, inn: 0, out: 0, skew: 0 }); o.near = o.far = o.inn = o.out = o.skew = 0; if (!track || !track.tx || Math.abs(s) < 0.1) return o;
    const P = this.p.slide, T = track, N = T.count, n = Math.max(1, Math.round(8 / T.seg)), sg = Math.sign(s), h = this.hint, d = sg * this.trackD, W = T.wallAt(h), R = T.rails;
    for (let k = 0; k < 4; k++) { const i = (h + Math.round(((0.2 + 0.3 * k) * V) / T.seg)) % N, j = (i + n) % N, c = ((T.tx[i] * T.ty[j] - T.ty[i] * T.tx[j]) * sg) / (n * T.seg); if (k < 2) o.near = Math.max(o.near, c); o.far = Math.max(o.far, c); }
    const gone = (side) => !!R && (R.broken[side][R.panelAt(this.trackS)] || R.broken[side][R.panelAt(this.trackS + 0.4 * V)]), at = (m) => clamp((P.near[0] - m) / (P.near[0] - P.near[1]), 0, 1), left = s > 0 ? 0 : 1;
    o.skew = sg * Math.asin(clamp(T.tx[h] * Math.sin(dir) - T.ty[h] * Math.cos(dir), -1, 1)); const d1 = d + P.look * V * Math.sin(o.skew); // d1: look초 뒤에 있을 데
    if (W - d1 < P.near[0] && !gone(left)) o.inn = at(W - d1); if (W + d1 < P.near[0] && !gone(1 - left)) o.out = at(W + d1); return o;
  }
  // 드리프트를 놓음: 가던 쪽(q 0)과 차가 보는 쪽(q 1) 사이 어디로 설지 정함
  _slideOut(track, s) {
    const P = this.p.slide, L = this.sl, V = Math.hypot(this.u, this.v), b = Math.atan2(this.v, this.u), dir = L.dir = -Math.sign(b) || 1; L.out = true; L.q = 1 - P.back;
    if (!track || !track.tx || !track.wallAt || Math.abs(b) < 0.05 || Math.abs(this.trackD) > track.wallAt(this.hint)) return;
    const i = (this.hint + Math.round((6 + 0.5 * V) / track.seg)) % track.count, d = this.trackD * 0.5; // 앞길에서 볼 곳 (지금 옆으로 비킨 만큼의 반)
    const to = Math.atan2(track.y[i] + track.tx[i] * d - this.y, track.x[i] - track.ty[i] * d - this.x) - this.heading - b, go = (Math.atan2(Math.sin(to), Math.cos(to)) * dir) / Math.abs(b);
    const hold = clamp((s * dir - 0.35) / 0.4, 0, 1) * P.hold, q = clamp(go, P.aim, L.q); L.q = q + (L.q - q) * hold; // (핸들을 돈 쪽으로 꺾은 채 놓으면 차가 보는 쪽으로 좀 더)
  }
  _step(dt, inp, track) {
    if (this.safeT > 0) this.safeT = Math.max(0, this.safeT - dt); // (v0.110 부서졌다 다시 나온 뒤 잠깐 · v0.235 필살기로 날거나 던져지는 동안에도 줄어듦 — 예전엔 그동안 내내 깜빡였음)
    if (this.held || this.thrown) { if (carriedStep(this, dt, track) && !this.legs) fitGear(this); return; } // (필살기: 로봇에게 들려 날아가는 중)
    if (this.th && this.th.ph === 0) { leapStep(this); return; } // (필살기: 앞차로 뛰어드는 중)
    if (this.raid && this.raid.ph === 1 && !this.remote) { raidFly(this, inp, track, dt); return; } // (필살기 '슈팅 모드': 전투기로 나는 중)
    if (voltRuns(this) && !this.remote) { voltRun(this, inp, track, dt); return; } // (필살기 '배터리 과충전': 폭주하는 중)
    if (armRuns(this) && !this.remote) { armRun(this, inp, track, dt); fitGear(this); return; } // (v0.245 클래식 '로봇 팔': 줄에 끌려가는 중)
    if (ejectAir(this) && !this.remote) { ejectFly(this, inp, track, dt); return; } // (필살기: 오토바이를 날리고 떠 있는 중)
    if (this.bomb) { this.slam = 0; this.passT = Math.max(this.passT || 0, 0.12); if (this.bomb.ph === 0 && !inp.hold) inp = REV_PAD(inp); }
    if (this.rush || this.volt) { this.slam = 0; this.passT = Math.max(this.passT || 0, 0.12); } // (필살기 '잔상': 안 넘어지고 안 부딪힘)
    if (this.passT > 0) this.passT = Math.max(0, this.passT - dt); // (v0.133 막 뛰어내림: 잠깐 안 부딪힘)
    if (this.ride) { this._riding(dt, inp); return; } // (남의 차 위 — 자리는 rideAll이 옮김)
    this.touched0 = this.touched; this.touched = false; // (v0.047 깨끗한 주행) 이번 스텝 벽·가드레일·나무·남의 차에 닿았나
    if (this.fell && (this.fell.t -= dt) < 0) this.fell = null;
    this.dmg.god = !!this.robotOn || this.big || this.safeT > 0 || this.glT > 0 || !!this.bomb || !!this.rush || !!this.raid || !!this.volt; // (v0.081 클래식 로봇은 무적 · v0.135 거대한 RC카도)
    if (this.kind === 'rc') { this._grow(dt); if (this.ownT > 0 && !inp.hold) inp = LOST_PAD; } // (v0.160 조종하는 사람이 치임: 스스로 섬)
    if (this.dmg.flatT > 0) this.dmg.flatT = Math.max(0, this.dmg.flatT - dt); // (밟혀 납작한 동안은 또 안 밟힘)
    if (this._kind === 'bike') { const on = this.wheelie ? 1 : 0; this.whK = clamp((this.whK || 0) + (on ? dt : -dt) / BIKE.rise, 0, 1); this._flip(dt, inp); }
    if ((this.legs && this._kind !== 'sled') || this._kind === 'bike') inp = this._fall(dt, inp); // (v0.095 쓰러져 있으면 조종이 안 됨)
    if (this.bashT > 0) { this.bashT = Math.max(0, this.bashT - dt); if (!inp.hold) inp = this._bashed(inp); } // (v0.135)
    if (this.trod > 0) this.trod = Math.max(0, this.trod - dt);
    if (this.wobT > 0) inp = this._wob(dt, inp);
    if (this._kind === 'bike') { const c = Math.cos(this.heading), s = Math.sin(this.heading), P = this._pv || (this._pv = [0, 0]); P[0] = this.u * c - this.v * s; P[1] = this.u * s + this.v * c; if (this.climb) this._climb(track); }
    if (this.flung) this._fling(track);
    if (this.out && this.skyT > 0 && this.kind === 'sled') { this.out = null; this.tumble = null; this.roll = 0; } // (v0.144 맵 밖에서 날아오름)
    if (this.out) { this.fly(dt, track, inp); return; }
    const p = this.p;
    const m = p.mass, L = p.a + p.b;
    const sp = Math.abs(this.u);
    this._dt = dt;
    // 손상 (v0.034): 엔진 힘·공기 저항·앞뒤 다운포스. 부서지면 엔진이 꺼짐
    const dg = this.dmg, dead = !!(dg && dg.dead);
    const hi = this.kind === 'runner' ? this.high : 0; // (v0.133 러너스 하이)
    const pw = (dg ? dg.power : 1) * (1 + RUNNER.pow * hi) * (1 - FIRE.slow * this.burnK) * chasePow(this.chase), dragK = (dg ? dg.dragK : 1) * (1 - RUNNER.drag * hi) * (1 - SLED.drag * this.sky), aF = dg ? dg.aeroF : 1, aR = dg ? dg.aeroR : 1;

    // --- 노면·높이 ---
    let ch0 = Math.cos(this.heading), sh0 = Math.sin(this.heading), grade = 0;
    if (track) {
      const q = track.closest(this.x, this.y, this.hint, this.z, this._qs || (this._qs = {}));
      this.hint = q.i; this.trackD = q.d; this.trackS = q.s;
      if (this._kind === 'bit' && (this.glReq || this.glT > 0)) { this._glitch(dt, track, q); ch0 = Math.cos(this.heading); sh0 = Math.sin(this.heading); } // (v0.163 글리치)
      if (this.faceReq) { this.faceReq = false; const vx = this.u * ch0 - this.v * sh0, vy = this.u * sh0 + this.v * ch0; if (Math.cos(this.heading - Math.atan2(q.ty, q.tx)) < 0.8) { this.heading = Math.atan2(q.ty, q.tx); this.u = Math.max(0, vx * q.tx + vy * q.ty); this.v = this.r = 0; ch0 = Math.cos(this.heading); sh0 = Math.sin(this.heading); } } // (v0.133 마라토너)
      this.surface = track.surface(q.d, q.i);
      // (v0.044 서킷) 연석 위 바퀴 (바깥 바퀴가 도로 끝을 넘어 연석에 걸침): 진동·화면 떨림
      const kw = track.edge ? track.kerbAt(q.d, q.i) : 0, ad = Math.abs(q.d);
      this.kerb = kw > 0 && ad + 0.8 > track.roadHalf && ad - 0.8 < track.roadHalf + kw ? 1 : 0;
      this.zGl = this.z; this.z = q.z;
      if (this.skyT > 0) { // (v0.142 썰매) 끊긴 자리 위에선 안 내려옴
        this.skyT = Math.max(0, this.skyT - dt); if (track.gap && this.skyT < SLED.down + 0.1 && Math.abs(q.d) < track.wallHalf + 1 && (track.inGap((q.s + Math.max(0, this.u) * (SLED.down + 0.2)) % track.length) || track.inGap(q.s))) this.skyT = Math.min(SLED.down + 0.1, this.skyT + 3.5 * dt);
        if (this.autoReturn || !track.ground) { this.z += SLED.h * this.sky; q.px = this.x; q.py = this.y; if (this.zGl === undefined || this.sky < 0.02) this._skyLow = 0; if (track.ground && this._ceil(dt, track, q, this.zGl)) { this._skyFall(track, q, (this.z - this.zGl) / dt); this.fly(dt, track, inp); return; } } else if (this._glide(dt, track, q)) { this.fly(dt, track, inp); return; }
        this.surface = 0; this.slam = 0;
      }
      grade = this.skyT > 0 && Math.abs(q.d) > track.wallHalf ? 0 : q.gz * (ch0 * q.tx + sh0 * q.ty); // 차가 향한 쪽의 기울기 (+ = 오르막)
      if (track.gap && !(this.skyT > 0) && track.ground && track.inGap(q.s) && Math.abs(q.d) < track.wallHalf + 1) { this.launch(track, q); this.fly(dt, track, inp); return; } // (v0.074 점프대 — 땅이 없는 시험용 코스에선 그냥 도로처럼)
      this.vAlong = (this.u * ch0 - this.v * sh0) * q.tx + (this.u * sh0 + this.v * ch0) * q.ty;
    }
    this.pitch = Math.atan(grade);
    const off = this.surface === 1;
    // (v0.143 얼음) 접지가 줄어듦 — 핸들 끝은 접지만큼 다 줄이지 않아서 살살 꺾으면 버티고 세게 꺾으면 미끄러짐. 썰매는 안 미끄러짐 (기본 효과)
    const ig = track && (track.ice || this.iceU > 0) && this.kind !== 'sled' && !(this.skyT > 0) ? Math.min(track.gripAt(this.hint), iceGrip(this.iceU || 0)) : 1; this.iceK = 1 - ig; this.muS = 1 - 0.15 * (1 - ig);
    const mu = p.mu * ig * (off ? p.offGrip : 1) * (dg ? dg.grip : 1) * chaseGrip(this.chase); // (v0.040 바퀴가 빠지면 접지 −30%)
    const df0 = p.downforce * this.u * this.u; // 다운포스 (N, 멀쩡할 때)
    const dfF = df0 * p.downforceFront * aF, dfR = df0 * (1 - p.downforceFront) * aR; // 앞·뒤 (윙·스플리터가 떨어지면 줄어듦)
    const df = dfF + dfR;
    const aMax = mu * (G + df / m); // 이 속도에서 옆으로 버틸 수 있는 가속도

    // --- 드리프트 (v0.039): 가속 + 브레이크 같이 (자동 후진 바꿔치기 전 원래 페달로) ---
    const rawGas = clamp(+inp.gas || 0, 0, 1), rawBrk = clamp(+inp.brake || 0, 0, 1), sIn = -clamp(inp.steer || 0, -1, 1); // sIn: 핸들 (+ = 왼쪽)
    const hbOn = !dead && !inp.hold && rawGas > 0.5 && rawBrk > 0.5;
    const hb = hbOn && this.u > p.hbMinSpeed;
    if (hbOn && !this.hb) { // 누름: 횟수(소리·진동·화면) + 앞이 살짝 숙여짐 (화면 출렁임)
      this.hbPulled = (this.hbPulled || 0) + 1;
      if (sp > p.hbMinSpeed) this.kickL = (this.kickL || 0) - Math.min(2.2, sp * 0.07);
    }
    this.hb = hbOn;
    if (hb && !(this.sl && !this.sl.out)) this.sl = { a: Math.atan2(this.v, this.u), w: this.r + (this.sl ? this.sl.bd : 0), bd: 0, q: 0, dir: 0, out: false, r: 0, b: 0, du: 0, dv: 0, dr: 0, along: 0, side: 0, cap: 0 };
    else if (!hb && this.sl && !this.sl.out) this._slideOut(track, sIn);
    this.driftT = hb ? p.driftHold : Math.max(0, this.driftT - dt);

    // --- 조향: 폰 끝까지 = 이 속도에서 타이어 한계로 도는 각 ---
    let target = sIn * this.maxSteerAngle((mu / ig) * this.muS) * (1 - BIKE.turn * (this.whK || 0));
    if (hb) target = clamp(Math.atan2(this.v, this.u) + 0.3 * target, -p.maxSteer * D2R, p.maxSteer * D2R); // (드리프트 중 앞바퀴는 가는 쪽을 봄 — 보이는 것만)
    const dmax = p.steerRate * dt;
    this.delta += clamp(target - this.delta, -dmax, dmax);

    // --- 페달 의미 (자동 후진일 땐 브레이크 = 뒤로 가속, 가속 = 브레이크. 수동 R은 가속 = 뒤로) ---
    let throttle = dead ? 0 : clamp(+inp.gas || 0, 0, 1), brake = clamp(+inp.brake || 0, 0, 1);
    this.inGas = throttle; this.inBrk = brake; // (v0.036 관전 화면 페달 막대·엔진 소리)
    if (this.manual) {
      // 단은 shift()로만 바뀜
    } else if (this.gear >= 1) {
      if (!inp.hold && sp < 0.5 && brake > 0.5 && throttle < 0.05) {
        this.revHold += dt;
        if (this.revHold >= p.reverseDelay) { this.gear = -1; this.revHold = 0; }
      } else this.revHold = 0;
    } else if (this.gear === -1 && throttle > 0.5 && this.u > -0.5) {
      this.gear = 1;
    }
    if (this.gear === -1 && !this.manual) { const t = throttle; throttle = brake; brake = t; }
    if (hbOn) { this.hbRev = throttle; throttle = 0; brake = this.u < -0.5 ? 1 : 0; } // 드리프트: 엔진 헛돎(소리·회전수만), 발 브레이크 안 걸림 (뒤로 가던 중이면 섬)
    this._boost(dt, !!inp.boost, !dead && !inp.hold && !hbOn && throttle > 0.5 && brake < 0.3 && this.gear >= 1, sp); // (v0.048)
    const bst = this._bst, bRev = (this.boost.on || this.ultF > 1 ? BOOST.rev : 1) * chaseRev(this.chase);
    const pwr = pw * (this.penT > 0 ? LAUNCH.pen : 1), lGrip = this.launchT > 0 && this.boost.on ? LAUNCH.grip : 1; // (v0.051 출발)

    // --- 엔진·변속 ---
    const ratio = this.ratio();
    const wheelRpm = (sp / p.wheelRadius) * 60 / (2 * Math.PI);
    const rpmWheels = wheelRpm * ratio * p.finalDrive;
    if (!this.manual && this.gear >= 1 && this.shiftT <= 0) {
      if (rpmWheels > p.shiftUpRpm && this.gear < p.gears.length) { this.gear++; this.shiftT = p.shiftTime; }
      else if (rpmWheels < p.shiftDownRpm && this.gear > 1) { this.gear--; this.shiftT = p.shiftTime; }
    }
    this.shiftT = Math.max(0, this.shiftT - dt);
    const launch = (this.gear === 1 || this.gear === -1) && throttle > 0.05 ? p.launchRpm : p.idleRpm;
    const rpmEff = Math.max(rpmWheels, launch);
    const limiter = rpmWheels >= p.redline * bRev;
    const dir = this.gear === -1 ? -1 : 1;
    // 굴리는 힘 (뒷바퀴)
    const Nf = (m * G * p.b) / L + dfF, Nr = (m * G * p.a) / L + dfR;
    const capR = mu * p.rearGrip * (1 - 0.3 * this.iceK) * Nr, capF = mu * Nf;
    // 뒤가 미끄러지는 각 (아케이드 보조에 씀)
    const beta = sp > 2 ? Math.atan2(this.v, Math.abs(this.u)) : 0;
    const slipOver = Math.max(0, Math.abs(beta) - p.assistSlip * D2R);
    let drive = 0;
    if (throttle > 0 && this.shiftT <= 0 && !limiter) {
      drive = (throttle * pwr * bst * torqueCurve(p, rpmEff) * ratio * p.finalDrive * p.efficiency) / p.wheelRadius;
      drive = Math.min(drive, p.tractionShare * capR * lGrip) * dir;
      if (p.assist > 0 && !this.sl) drive *= clamp(1 - slipOver / ((10 + 16 * this.iceK) * D2R), 0.3, 1); // 미끄러지면 힘 줄임 (드리프트를 놓고 서는 동안엔 안 줄임)
    }
    const sgnU = this.u > 0.05 ? 1 : this.u < -0.05 ? -1 : 0;
    const eb = -sgnU * (1 - throttle) * p.engineBrake * clamp(rpmWheels / p.redline, 0, 1);
    let brakeFf, brakeFr;
    if (this.abs) {
      const bF = p.brakeForce * ig;
      brakeFf = -sgnU * brake * bF * p.brakeFront;
      brakeFr = -sgnU * brake * bF * (1 - p.brakeFront);
    } else {
      // 페달이 서서히 들어가고(떼면 바로), 앞뒤 모두 접지 안에서만 — 꽉 밟아도 안 미끄러지고 핸들이 먹음 (v0.110)
      this.brakeIn += clamp(brake - this.brakeIn, -dt * 12, dt * p.brakeRamp);
      const dN = clamp((m * -this.accLong * p.cgHeight) / L, -0.3 * m * G, 0.4 * m * G); // 서면 앞으로 쏠림
      const capFx = mu * Math.max(0, Nf + dN), capRx = mu * p.rearGrip * Math.max(0, Nr - dN);
      const want = this.brakeIn * p.brakeManual, wf = want * p.brakeFrontManual;
      const bf = Math.min(wf, capFx * p.brakeGrip), br = Math.min(want - wf, capRx * p.brakeGrip);
      brakeFf = -sgnU * bf; brakeFr = -sgnU * br;
    }
    const brakeF = brakeFf + brakeFr;
    // 급브레이크 자국 세기 0..1 (화면: 네 바퀴 자국)
    this.brkSkid = hb || sp < p.skidBrakeSpeed ? 0 : clamp((Math.abs(brakeF) / (m * G) - p.skidBrakeG) / p.skidBrakeSpan, 0, 1);
    const resist = -p.drag * dragK * (1 - p.draftDrag * this.draft) * this.u * Math.abs(this.u) - p.rolling * this.u - (off ? p.offDrag * clamp(this.u / 3, -1, 1) : 0) - (this.burnK > 0 ? this._burnDrag(m) : 0)
      - (m * G * grade) / Math.sqrt(1 + grade * grade); // 오르막이면 뒤로, 내리막이면 앞으로

    // --- 타이어 옆 힘 ---
    const cd = Math.cos(this.delta), sd = Math.sin(this.delta);
    const vfa = this.v + p.a * this.r; // 앞축 옆 속도
    const uft = this.u * cd + vfa * sd, vft = -this.u * sd + vfa * cd; // 앞바퀴 기준
    const alphaF = Math.atan2(vft, Math.max(Math.abs(uft), p.lowSpeed));
    const vr = this.v - p.b * this.r;
    const alphaR = Math.atan2(vr, Math.max(Math.abs(this.u), p.lowSpeed));
    const fc = p.frictionCircle;
    const capFlat = capF * Math.sqrt(Math.max(0, 1 - fc * Math.min(1, (brakeFf / capF) ** 2)));
    const fxR = drive + brakeFr + eb;
    const capRlat = capR * Math.sqrt(Math.max(0, 1 - fc * Math.min(1, (fxR / capR) ** 2)));
    const Fyf = -tire(alphaF, capFlat, p.peakSlipFront, p.tireShape);
    const Fyr = -tire(alphaR, capRlat, p.peakSlipRear, p.tireShape);

    // --- 아케이드 자세 보조: 핸들이 원하는 것보다 더 돌면(오버스티어) 되돌림 ---
    let Mesc = 0;
    if (p.assist > 0 && slipOver > 0) {
      const rMax = aMax / Math.max(sp, 1);
      const rDes = clamp((this.u * Math.tan(this.delta)) / L, -rMax, rMax);
      const over = this.r - rDes;
      if (Math.sign(over) === Math.sign(this.r)) Mesc = -p.assist * (1 - 1.3 * this.iceK) * over * p.yawInertia;
    }

    // --- 운동 방정식 ---
    const Fx = drive + eb + brakeF + resist - Fyf * sd;
    const Fy = Fyf * cd + Fyr;
    const Mz = p.a * Fyf * cd - p.b * Fyr + Mesc;
    const uOld = this.u;
    let du = Fx / m + this.v * this.r, dv = Fy / m - this.u * this.r, dr = Mz / p.yawInertia;
    const S = this.sl ? this._slide(dt, sIn, aMax, hb ? -(G * grade) / Math.sqrt(1 + grade * grade) - (off ? p.offDrag / m : 0) : (drive + eb + brakeF + resist) / m, track) : null; // (v0.209 드리프트)
    if (S) { du = S.du; dv = S.dv; dr = S.dr; }
    this.u += du * dt;
    this.v += dv * dt;
    this.r += dr * dt;
    // 브레이크로 멈췄으면 반대로 가지 않게 (비탈에서도 브레이크를 밟고 있으면 멈춰 있음)
    const holding = brake > 0.5 && throttle < 0.05;
    if (holding && Math.sign(this.u) !== Math.sign(uOld) && uOld !== 0) this.u = 0;
    if (holding && Math.abs(this.u) < 0.05) { this.u = 0; }
    // 거의 멈췄을 때 미세하게 떠는 것 정리
    if (sp < 0.3 && throttle < 0.05) { this.v *= 0.9; this.r *= 0.9; }
    this.accLong = S ? S.along : du - this.v * this.r;
    this.accLat = S ? S.side : dv + this.u * this.r;

    // --- 위치 ---
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading);
    this.x += (this.u * ch - this.v * sh) * dt;
    this.y += (this.u * sh + this.v * ch) * dt;
    this.heading += this.r * dt;

    // --- 엔진 회전수 (화면 표시용) ---
    let shown = dead ? 0 : this.gear >= 1 ? Math.max(rpmWheels, throttle > 0.05 ? Math.min(launch, rpmWheels + 2500) : p.idleRpm) : rpmWheels;
    if (hbOn && !dead) shown = Math.max(rpmWheels * 0.6, (this.hbRev || 0) > 0.05 ? p.redline * 0.88 : p.idleRpm); // 사이드 + 가속: 엔진이 헛돌며 높이 돎
    this.skid = hb ? 1 : 0; // (화면: 뒷바퀴 연기·자국 — 미끄럼 정도는 scene에서 속도로도 봄)
    this.rpm += (Math.min(shown, p.redline + 100) - this.rpm) * Math.min(1, dt * (dead ? 3 : 14));

    this.hit = this.ceilV || 0; this.ceilV = 0; // (v0.242 나는 썰매가 천장에 쿵 — 위 _ceil)
    this.railHit = null; // 이번 스텝 가드레일: 'dent' | 'break' (소리용)
    if (this.breach && (this.breach.t -= dt) <= 0) this.breach = null;
    if (track) {
      const u0 = this.u, v0 = this.v;
      this.collide(track);
      if (Math.abs(this.u - u0) + Math.abs(this.v - v0) > 0.4) { this.kickL = (this.kickL || 0) + this.u - u0; this.kickT = (this.kickT || 0) + this.v - v0; } // 벽에 받은 속도 변화 (화면 출렁임)
      // 가드레일 뚫린 자리로 차 가운데가 빠져나가면 맵 밖 (멀쩡한 가드레일에선 가운데가 여기까지 못 감)
      if (this.skyT > 0 && !this.autoReturn && track.ground) { /* (v0.144) 나는 동안은 코스 밖이어도 그대로 */ } else if (track.rails) {
        const q = track.closest(this.x, this.y, this.hint, this.z, this._qs || (this._qs = {}));
        if (Math.abs(q.d) > track.wallAt(q.i) + 0.6) this.goOut(q.s, track, !!this.breach);
      } else if (track.open) { // (v0.044 서킷) 가드레일 없음: 탈출로로 그대로 달려 나감 (3D 물리 — 땅 종류·벽)
        const q = track.closest(this.x, this.y, this.hint, this.z, this._qs || (this._qs = {}));
        if (Math.abs(q.d) > track.wallHalf) { this.skyT = 0; this.goOut(q.s, track, false); }
      }
      if (this.hopReq && track.ground) { if (!this.out) this.goOut(this.trackS, track, false); this._hop(); } // (v0.095 말 점프)
    }
    this.hopReq = false;
  }
  _hop() {
    this.hopReq = false;
    this.tumble.v[2] = Math.max(0, this.tumble.v[2]) + HORSE.v + Math.max(0, this.out ? 0 : this.u * Math.tan(this.pitch || 0)) * 0.5; // (v0.193 말이 보는 쪽 오르막만 — 예전엔 거꾸로 내리막에서 더 높이 뜀)
    const push = HORSE.push * clamp(this.u / 8, 0, 1), v = this.tumble.v; // (거의 서 있을 땐 그만큼 덜)
    v[0] += push * Math.cos(this.heading); v[1] += push * Math.sin(this.heading);
    this.out.hop = true; this.hops = (this.hops || 0) + 1;
  }

  // 맵 밖으로 (가드레일 뚫린 자리로 차 가운데가 빠져나감): 3D 강체 (js/tumble.js) — 무게·관성·땅 닿는 점마다 충격·마찰로 저절로 구르고 튐
  // crash: 방금 가드레일을 뚫으며 나감 → 걸려 바깥쪽으로 기울기 시작 + 살짝 튀어 오름 (이미 뚫린 자리로 천천히 나가면 그대로)
  // v0.040: 떨어진다고 따로 닳지 않음 (부딪힌 만큼만 — 사용자 요청 "맵 나가도 어디 부딫히는거만 아니면 관찮게")
  goOut(s, track, crash = true) {
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading), sp = this.speed;
    const vx = this.u * ch - this.v * sh, vy = this.u * sh + this.v * ch;
    let trip = 0;
    if (crash && track && this.hint >= 0) {
      const side = Math.sign(this.trackD) || 1, ox = -track.ty[this.hint] * side, oy = track.tx[this.hint] * side; // 바깥쪽
      const outLeft = ox * -sh + oy * ch; // 바깥이 차의 왼쪽이면 +
      const E = TUMBLE.exitRoll; // (v0.050 떨어져도 덜 구르게: 예전 0.15 + 속도×0.015, 최대 1.2)
      trip = -Math.sign(outLeft || 1) * Math.min(E[2], E[0] + sp * E[1]); // 앞 축으로 돎: 왼쪽 바깥이면 왼쪽이 내려가게 (−)
    }
    const XP = TUMBLE.exitPitch, XU = TUMBLE.exitUp;
    this.tumble = new Tumble(this, [vx, vy, crash ? XU[0] + sp * XU[1] : 0], crash ? [trip, -XP[0] - sp * XP[1], 0] : [0, 0, 0]);
    // (v0.050 사용자 결정 '떨어져도 덜 구르게') 빠르게(초속 15m 넘게) 맵 밖으로 나가면 5초 동안: 가드레일을 뚫었거나 옆으로 미끄러지며(사이드·드리프트)
    //   나갔으면 바로 2.2초, 그 뒤에도 옆으로 초속 6m 넘게 미끄러지는 동안은 덜 구르게 (tumble.js exitT·exitMax·exitSlip)
    if (sp > 15) {
      const slide = Math.abs(Math.atan2(this.v, Math.abs(this.u))) > 0.21;
      this.tumble.exitAge = 0;
      if (crash || slide) this.tumble.landT = TUMBLE.exitT;
    }
    this.out = { t: 0, s, hitCd: 0, work: 0, rollDmg: 0, wMax: 0, wPt: null, roof: false, upright: !crash, kind: 1, stuckT: 0 };
    this.draft = 0; this.brkSkid = 0; this.kerb = 0;
  }

  // (v0.074 점프대) 끊긴 자리로 들어섬: 지금 빠르기 그대로 + 솟은 끝 기울기만큼 위로 (틈 앞 3m 평균) → 3D 강체로 날아감.
  //   복귀 자리는 틈 JUMP.back m 앞, AI도 바로 서서 도로에 내려앉으면 보통 물리로 (점프마다 jumps +1 — 화면 연출)
  launch(track, q) {
    const N = track.count, fwd = (this.vAlong || 0) >= 0;
    let j = q.i; // 들어선 쪽 틈 가장자리 도로 점 (그 기울기로 뜸 — 거꾸로 들어서면 vAlong·기울기 부호가 같이 바뀌어 같은 식)
    for (let k = 0; k < 40 && track.inGap(track.s[j]); k++) j = (j + (fwd ? -1 : 1) + N) % N;
    this.z = track.z[j];
    this.goOut(track.gap[0] - JUMP.back, track, false);
    this.tumble.v[2] = Math.max(0, (this.vAlong || 0) * track.gz[j]);
    this.out.jump = true;
    const J = JUMP, h0 = this.tumble.v[2] ** 2 / (2 * G), h = h0 <= J.hs ? h0 : J.hs + (J.hc - J.hs) * (1 - Math.exp(-(h0 - J.hs) / (J.hc - J.hs))), gk = 1 + (J.g - 1) * clamp((Math.abs(this.vAlong || 0) - J.v0) / (J.v1 - J.v0), 0, 1);
    this.tumble.hop = { vz: Math.sqrt(2 * G * gk * h), g: gk, t: 0, air: 0 }; // (v0.147)
    this.tumble.ramp = 1.2; // (v0.161 RC카: 내려앉고 1.2초까지 안 구르게 — tumble.js)
    this.jumps = (this.jumps || 0) + 1;
  }

  // 맵 밖 (3D 강체). AI(autoReturn): 적어도 outTime초 뒤 구르기가 끝나면(늦어도 +3초) 0.6초 어두워지며 뚫은 자리로 복귀
  // 사람 차 (v0.040): 맵 밖에서도 그대로 운전 (풀·흙·모래·얕은 물), 부딪히는 것만 닳음, 복귀는 R로만. 도로로 다시 들어오면 보통 물리로
  fly(dt, track, inp = null) {
    const o = this.out, R = track && track.rails, tb = this.tumble;
    o.t += dt;
    if (o.fell && o.end === undefined) o.end = o.t + JUMP.fallT; // (v0.074) 틈으로 떨어짐 → 3초 뒤 틈 앞 도로로 (사람 차도)
    if (this.autoReturn || o.fell) {
      const minT = R ? R.p.outTime : 3, maxT = minT + 3;
      if (o.end === undefined && ((o.t >= minT - 0.6 && tb.settled) || o.t >= maxT - 0.6)) o.end = o.t + 0.6;
      if (o.end !== undefined && o.t >= o.end) { this.respawn(track); return; }
      o.fade = o.end === undefined ? 0 : Math.min(1, Math.max(0, 1 - (o.end - o.t) / 0.6));
    }
    // (v0.074) 점프해서 나는 동안은 AI도 사람처럼 운전 (공기 힘·다운포스가 같아야 같은 빠르기로 같은 거리를 남)
    tb.ctl = o.fell || (this.autoReturn && !o.jump && !o.hop) ? null : this._offControl(dt, inp || {}, tb);
    if (!tb.ctl && this.bigT > 0) this._giant(dt, false, 0); // (v0.192 조종 못 하는 동안에도 거대화 시간은 흐름 — 예전엔 맵 밖에서 멈춰서 돌아와도 그대로)
    if (this.hopReq && !o.fell && !tb.air) this._hop(); // (v0.095 맵 밖에서 점프)
    this.hopReq = false;
    // (v0.074 점프 착지 손상 절반) 공중에 JUMP.airT초 넘게 떠 있다 바로 선 채 내려앉으면 JUMP.landT초 동안 구르기 손상을 JUMP.land배로
    if (tb.air) o.airT = (o.airT || 0) + dt;
    else { if ((o.airT || 0) > JUMP.airT) o.landT = o.jump ? JUMP.landT : JUMP.other.landT; o.airT = 0; }
    o.landT = Math.max(0, (o.landT || 0) - dt);
    this._railT = track; tb.onRail = this._railCb || (this._railCb = (side, s, vn, csp, info) => this._railHit3d(this._railT, side, s, vn, csp, info)); // (v0.205 _railT: 맵을 바꾼 뒤에도 처음 맵의 가드레일을 부수던 것)
    const v0x = tb.v[0], v0y = tb.v[1];
    this.railHit = null; this.hit = 0; // (v0.192 여기서 지움 — 예전엔 아래에서 지워서 점프 틈 벽·맵 밖 가드레일에 박아도 흔들림·소리가 없었음)
    o.push = false; tb.flat = this.downT > 0; tb.step(dt, track, this.p.mass); o.pushT = o.push ? (o.pushT || 0) + dt : Math.max(0, (o.pushT || 0) - 2 * dt); // (push: 이번 스텝에 밖에서 가드레일을 밀었나)
    tb.pose(this); if (tb.hitO && tb.hitO.new) { tb.hitO.new = false; if (tb.hitO.dv > 1.5) { this.overs = (this.overs || 0) + 1; this.overAt = tb.hitO; if (tb.hitO.dv > 4) o.hitCd = 0; /* (스친 바로 뒤에 정면으로 닿은 것도 셈) */ } } // (v0.242 머리 위 것에 부딪힘 — 그림·소리)
    // (v0.074) 틈으로 떨어짐 → 3초 뒤 틈 앞으로. 떨어졌거나 아직 틈 위면 손상 없음 (못 넘어 건너편 끝에 박아도 시간 손해만)
    const gq = tb._q;
    // (v0.095) 말이 제 점프로 점프대 틈 위에 들어섬 → 점프대에서 뛴 것과 같은 규칙으로 (못 넘으면 3초 뒤 틈 앞)
    if (o.hop && !o.jump && gq && track.gap && track.inGap(gq.s) && Math.abs(gq.d) < track.wallHalf + 1) { o.jump = true; o.s = track.gap[0] - JUMP.back; this.jumps = (this.jumps || 0) + 1; }
    if (o.jump && !o.fell && gq) {
      const J = track.jump, past = (((gq.s + J.edge * 0.5 - track.gap[1]) % track.length) + track.length) % track.length, wall = past < J.edge && this.z < track.z[track.lip[1]] - J.face;
      if (wall || this.z < gq.z - JUMP.fall) { o.fell = true; o.s = track.gap[0] - JUMP.back; }
      if (wall) { // 건너편 끝 벽: 앞으로 가던 빠르기를 잃음 (부딪힌 소리·흔들림은 그 세기로 — 손상은 없음)
        const va = tb.v[0] * gq.tx + tb.v[1] * gq.ty;
        if (va > 0) { tb.v[0] -= va * gq.tx * 0.9; tb.v[1] -= va * gq.ty * 0.9; this.hit = Math.max(this.hit || 0, va * 0.6); }
      }
    }
    const safe = o.fell || (o.jump && gq && track.inGap(gq.s));
    // 세게 부딪힌 곳: 화면 흔들림·충돌 소리 (한 번 부딪힘에 한 번만) + 가드레일·벽·나무는 그 세기로 그 자리 손상 (땅은 아래 구르기 손상)
    o.hitCd -= dt;
    for (const h of tb.hits) if (!h[4]) { this.touched = true; break; } // (v0.047) 가드레일·벽·나무에 닿음
    if (tb.hits.length && o.hitCd <= 0) {
      const [f, l, sp, k, ground, hu] = tb.hits.reduce((a, b) => (b[2] > a[2] ? b : a));
      const hs = this.legs || this._kind === 'bike';
      this.hit = hs && ground ? 0 : sp; // (말은 네 발로 내려앉음: 땅에 닿는 건 부딪힘이 아님)
      if (!ground) this.slam = Math.max(this.slam || 0, sp);
      o.hitCd = 0.15;
      const L = Math.hypot(f, l) || 1;
      if (this.dmg && !this.remote && !ground && !safe) this.dmg.hit(sp * k, f, l, f / L, l / L);
      if (!ground && sp > 2.5) this._spark(this.x + Math.cos(this.heading) * f - Math.sin(this.heading) * l, this.y + Math.sin(this.heading) * f + Math.cos(this.heading) * l, this.z + (hu || 0.4), tb.v[0], tb.v[1], Math.min(1, sp / 15));
    }
    // v0.046 구르기 손상 (사용자 결정 '크게' — 예전엔 땅에 수직으로 박힌 세기만 세고 한 번 나간 동안 15%까지라 시속 140km로 굴러도 약 4%):
    //   몸통이 땅에 끌리고 부딪혀 잃은 운동 에너지만큼 → 시속 100km로 구르면 약 35%, 150km면 약 70% (바퀴로 미끄러진 건 안 닳음)
    //   뒤집힌 채 지붕으로 떨어지면 리어 윙·거울이 떨어지고 지붕이 찌그러짐. 많이 구르면 완전히 부서짐
    if (this.dmg && !this.remote && !safe && !this.legs && this._kind !== 'bike') { // (말·오토바이는 안 구름)
      // (v0.082 점프대 착지는 바퀴가 다 닿기 전 첫 쿵도 줄임 — 45° 넘게 기울어 내려앉은 것만 그대로)
      const lk = o.landT <= 0 ? 1 : o.jump ? (Math.cos(this.pitch || 0) * Math.cos(this.roll || 0) > 0.7 ? JUMP.land : 1) : (tb.upright ? JUMP.other.land : 1);
      o.work += tb.work * lk;
      if (tb.workPt && tb.work > o.wMax) { o.wMax = tb.work; o.wPt = tb.workPt; }
      const want = (this.kind === 'rc' ? RC.roll : 1) * DMG.roll * (o.work / DMG.rollJ) ** DMG.rollP, d = want - o.rollDmg;
      if (o.wPt && (d >= 0.5 || (d > 0.02 && tb.settled))) { o.rollDmg = want; this.dmg.roll(d, o.wPt[0], o.wPt[1], o.wPt[2]); o.wMax = 0; }
      if (tb.roofV > DMG.roofV && !o.roof) { o.roof = true; this.dmg.roof(); }
    }
    // 몸으로 느끼는 가속도 (카메라 흔들림·머리 쏠림)
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading), ax = (tb.v[0] - v0x) / dt, ay = (tb.v[1] - v0y) / dt;
    this.accLong += ((ax * ch + ay * sh) - this.accLong) * Math.min(1, dt * 20);
    this.accLat += ((-ax * sh + ay * ch) - this.accLat) * Math.min(1, dt * 20);
    // 코스 위 자리 (순위·바퀴·지름길): 가까운 도로
    const q = tb._q;
    if (q) {
      this.hint = q.i; this.trackD = q.d; this.trackS = q.s; this.surface = 1;
      this.vAlong = tb.v[0] * q.tx + tb.v[1] * q.ty;
      // (v0.074) 점프해서 건너편 도로까지 갔으면 복귀 자리는 거기 (떨어지면 다시 틈 앞)
      if (o.jump && !o.fell && Math.abs(q.d) < track.wallHalf && (((q.s - track.gap[1]) % track.length) + track.length) % track.length < 300) o.s = q.s;
    }
    o.upright = tb.upright; o.kind = tb.kind; o.floating = tb.floating; o.far = tb.far; o.wc = tb.wc; o.bush = tb.bush;
    // 멈춰서 못 움직임 (뒤집힘·물에 뜸·박힘) → 화면에 'R로 복귀' (사람 차)
    o.stuckT = (!tb.upright || tb.floating) && this.speed < 2 ? o.stuckT + dt : 0;
    // 도로로 다시 들어옴: 바로 서서 네 바퀴가 도로 위, 차 귀퉁이가 다 가드레일 안 → 보통 물리로 (v0.074 점프는 AI도)
    if ((!this.autoReturn || ((o.jump || o.hop) && !o.fell)) && q && tb.upright && tb.wheelsRoad === 4 && Math.abs(tb.v[2]) < 1.5 && Math.abs(this.z - q.z) < 1.5) { // (높이도 봄: 도시는 땅이 다 포장이라 고가 밑을 지나면 위로 튀어 올랐음)
      const W = track.wallAt(q.i), p = this.p;
      let inside = true;
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const cx = this.x + p.halfLength * i * ch - p.halfWidth * j * sh, cy = this.y + p.halfLength * i * sh + p.halfWidth * j * ch;
        if (Math.abs(q.d + (cx - q.px) * q.nx + (cy - q.py) * q.ny) > W - 0.15) { inside = false; break; }
      }
      if (inside) this._land(q, track);
    }
  }

  // (필살기) 불에 타는 동안 느려짐: 초속 floor m까지만
  _burnDrag(m) { return m * FIRE.drag * this.burnK * clamp((this.u - FIRE.floor) / 8, 0, 1); }

  // 맵 밖 운전 (v0.040): 2D 물리와 같은 핸들·페달·변속 → 강체 바퀴에 줄 힘
  _offControl(dt, inp, tb) {
    const p = this.p, dg = this.dmg, dead = !!(dg && dg.dead), hi = this.kind === 'runner' ? this.high : 0, pw = (dg ? dg.power : 1) * (1 + RUNNER.pow * hi) * (1 - FIRE.slow * this.burnK) * chasePow(this.chase), dragK = (dg ? dg.dragK : 1) * (1 - RUNNER.drag * hi);
    const sp = Math.abs(this.u);
    // (v0.043 사용자 질문 "맵 밖에서 커브 불편": 예전엔 핸들 끝 각도를 그 땅 접지에 맞춰 줄여서(풀 70%·모래 60%) 같은 만큼 돌려도 덜 돌았음
    //  → 도로와 같은 각도: 살짝 돌릴 땐 도로처럼 돌고, 끝까지 돌리면 접지가 모자라 바깥으로 밀림)
    this.muS = 1;
    const steerMax = this.maxSteerAngle(p.mu * (dg ? dg.grip : 1) * chaseGrip(this.chase));
    const rawGas = clamp(+inp.gas || 0, 0, 1), rawBrk = clamp(+inp.brake || 0, 0, 1), sIn = -clamp(inp.steer || 0, -1, 1);
    const hbOn = !dead && !inp.hold && rawGas > 0.5 && rawBrk > 0.5, hb = hbOn && this.u > p.hbMinSpeed; let slip = null; // slip: 드리프트로 버틸 각 (v0.209 맵 밖에서도 안 돌아감 — tumble.js)
    if (hb || this.sl) tb.slT = p.slide.back2; else if (tb.slT > 0) tb.slT -= dt;
    if (hb) { const k = Math.abs(sIn); slip = -Math.sign(sIn) * p.slide.ang * D2R * k * (2 - k) * Math.min(1, Math.hypot(this.u, this.v) / p.slide.full); } else if (tb.slT > 0 && !hbOn) slip = 0; // (놓으면 잠깐 바로 세워 줌)
    let target = sIn * steerMax; const dmax = p.steerRate * dt; if (hb) target = clamp(Math.atan2(this.v, this.u) + 0.3 * target, -p.maxSteer * D2R, p.maxSteer * D2R);
    this.delta += clamp(target - this.delta, -dmax, dmax);
    if (hbOn && !this.hb) this.hbPulled = (this.hbPulled || 0) + 1;
    this.hb = hbOn; this.driftT = 0; this.sl = null; this.skid = 0; this.brkSkid = 0;
    let throttle = dead ? 0 : rawGas, brake = rawBrk;
    this.inGas = throttle; this.inBrk = brake;
    if (!this.manual) {
      if (this.gear >= 1) {
        if (!inp.hold && sp < 0.5 && brake > 0.5 && throttle < 0.05) { this.revHold += dt; if (this.revHold >= p.reverseDelay) { this.gear = -1; this.revHold = 0; } }
        else this.revHold = 0;
      } else if (this.gear === -1 && throttle > 0.5 && this.u > -0.5) this.gear = 1;
      if (this.gear === -1) { const t = throttle; throttle = brake; brake = t; }
    }
    if (hbOn) { this.hbRev = throttle; if (!hb) throttle = 0; brake = 0; }
    this._boost(dt, !!inp.boost, !dead && !inp.hold && !hbOn && throttle > 0.5 && brake < 0.3 && this.gear >= 1, sp); // (v0.048)
    if (tb.air && !this.boost.on && !(this.out && this.out.hop && !this.out.jump)) this.boost.g = Math.min(1, this.boost.g + BOOST.air * dt); // 점프: 공중에 뜬 만큼
    const bst = this._bst, bRev = (this.boost.on || this.ultF > 1 ? BOOST.rev : 1) * chaseRev(this.chase);
    const ratio = this.ratio(), rpmWheels = (sp / p.wheelRadius) * (60 / (2 * Math.PI)) * ratio * p.finalDrive;
    // (v0.040) 자동 변속은 엔진 회전수로: 모래·흙에서 바퀴가 헛돌면 차는 느려도 엔진은 높게 돎 → 실제 자동처럼 올림
    // (예전엔 차 속도로만 봐서 모래에서 회전수 막대가 끝까지 차도 1단에 머물렀음). 바꾼 뒤 1초는 반대로 안 바꿈 (1↔2단 왔다 갔다 막기)
    const spin = tb.wc ? Math.max(tb.wc[2].slip, tb.wc[3].slip) : 0;
    const rpmEng = throttle > 0.3 && spin > 0.15 ? Math.min(p.redline, rpmWheels + 4000 * spin) : rpmWheels;
    this.shiftHold = Math.max(0, (this.shiftHold || 0) - dt);
    if (!this.manual && this.gear >= 1 && this.shiftT <= 0) {
      if (rpmEng > p.shiftUpRpm && this.gear < p.gears.length && (this.shiftHold <= 0 || this.lastShift > 0)) { this.gear++; this.shiftT = p.shiftTime; this.shiftHold = 1; this.lastShift = 1; }
      else if (rpmEng < p.shiftDownRpm && this.gear > 1 && (this.shiftHold <= 0 || this.lastShift < 0)) { this.gear--; this.shiftT = p.shiftTime; this.shiftHold = 1; this.lastShift = -1; }
    }
    this.shiftT = Math.max(0, this.shiftT - dt);
    const launch = (this.gear === 1 || this.gear === -1) && throttle > 0.05 ? p.launchRpm : p.idleRpm;
    const dir = this.gear === -1 ? -1 : 1;
    let drive = 0;
    if (throttle > 0 && this.shiftT <= 0 && rpmWheels < p.redline * bRev) drive = ((throttle * pw * (this.penT > 0 ? LAUNCH.pen : 1) * bst * torqueCurve(p, Math.max(rpmWheels, launch)) * ratio * p.finalDrive * p.efficiency) / p.wheelRadius) * dir;
    const sgnU = this.u > 0.05 ? 1 : this.u < -0.05 ? -1 : 0;
    drive += -sgnU * (1 - throttle) * p.engineBrake * clamp(rpmWheels / p.redline, 0, 1); // 엔진 브레이크
    // 회전수 (헛돌면 높게: 모래에서 바퀴가 미끄러지는 만큼)
    let shown = dead ? 0 : this.gear >= 1 ? Math.max(rpmWheels, throttle > 0.05 ? Math.min(launch, rpmWheels + 2500) : p.idleRpm) : rpmWheels;
    if (throttle > 0.3 && spin > 0.2) shown = Math.max(shown, Math.min(p.redline * 0.95, rpmWheels + 4000 * spin));
    if (hbOn && !dead) shown = Math.max(rpmWheels * 0.6, (this.hbRev || 0) > 0.05 ? p.redline * 0.88 : p.idleRpm);
    this.rpm += (Math.min(shown, p.redline + 100) - this.rpm) * Math.min(1, dt * (dead ? 3 : 14));
    const df0 = p.downforce * this.u * this.u, aF = dg ? dg.aeroF : 1, aR = dg ? dg.aeroR : 1;
    const c = this._ctl || (this._ctl = {});
    c.delta = this.delta; c.drive = drive; c.brake = brake * p.brakeForce; c.slip = slip;
    c.df = [df0 * p.downforceFront * aF, df0 * (1 - p.downforceFront) * aR]; c.drag = p.drag * dragK; c.grip = (dg ? dg.grip : 1) * chaseGrip(this.chase);
    return c;
  }

  // 맵 밖에서 가드레일에 부딪힘 (안·밖 어느 쪽이든): 세면 찌그러지거나 뚫림 → 'break'면 지나감
  _railHit3d(track, side, s, vn, csp, info) {
    const R = track && track.rails;
    if (!R || this.remote) return null;
    // (v0.249) 밖에서 길로: 뒤에서 받으면 어느 탈것이든 쉽게 넘어뜨리고 들어옴
    const o = this.out, back = !!info.back && !!o && !this.autoReturn; if (back) o.push = true;
    const over = back && (vn * 3.6 >= R.p.backKmh || (this.inGas > 0.5 && o.pushT >= R.p.backT));
    if (!over && (LIGHT[this.kind] || R.severity(vn, csp) < R.p.dentKmh)) return null; // (RC카는 가벼워서 가드레일이 안 찌그러짐)
    let res; if (over) { R.breakPanel(side, R.panelAt(s), info); res = 'break'; } else res = R.hit(side, s, vn, csp, info);
    if (res) this.railHit = res;
    if (res === 'break') {
      for (const ds of [-1.3, 1.3]) R.breakPanel(side, R.panelAt(s + ds), info); // 차 폭이 걸친 옆 판도 같이 (2D와 같게)
      const tb = this.tumble, lose = vn * R.p.absorb * (over ? 0.5 : 1); // 판이 잠깐 버티다 뚫림: 다가가던 속도 일부를 판이 먹음 (2D와 같은 비율)
      if (tb) { tb.v[0] -= info.nx * lose; tb.v[1] -= info.ny * lose; }
      if (this.dmg) { const ch = Math.cos(this.heading), sh = Math.sin(this.heading), lx = (info.x - this.x) * ch + (info.y - this.y) * sh, ly = -(info.x - this.x) * sh + (info.y - this.y) * ch; this.dmg.hit(vn * DMG.breakK * (over ? 0.35 : 1), lx, ly, info.nx * ch + info.ny * sh, -info.nx * sh + info.ny * ch); }
      this._spark(info.x, info.y, info.z + 0.35, info.vx, info.vy, 1, -info.nx, -info.ny);
      this.hit = Math.max(this.hit || 0, vn); this.slam = Math.max(this.slam || 0, vn);
    }
    return res;
  }

  // 맵 밖에서 도로로 돌아옴: 지금 자세·속도 그대로 보통(2D) 물리로
  _land(q, track) {
    if (deckOver(track, this.out.s, q.z)) this.fell = { s: this.out.s, t: 12 }; // (도시: 고가에서 밑의 다른 길로 떨어져 그대로 달림 — 잠깐은 복귀하면 떨어진 자리로)
    this.out = null; this.tumble = null;
    this.roll = 0; this.hint = q.i; this.trackD = q.d; this.trackS = q.s;
    this.landed = (this.landed || 0) + 1;
  }

  // 뚫은 자리(코스 위치 s)의 도로 가운데, 코스 방향, 멈춘 채
  respawn(track) { this.backTo(track, this.out.s); }
  backTo(track, s) {
    const N = track.count, i = ((Math.round(s / track.seg) % N) + N) % N;
    this.reset(track.x[i], track.y[i], Math.atan2(track.ty[i], track.tx[i]), track.z[i]); // 수동 변속 설정은 reset이 지킴
    this.hint = i; this.trackS = track.s[i]; this.trackD = 0;
    this.teleported = (this.teleported || 0) + 1;
  }

  // 벽 충돌: 차 네 귀퉁이가 벽을 넘으면 밀어내고 튕김 (회전도 반영)
  // 가드레일(track.rails)이 있으면: 뚫린 자리는 안 막고, 찌그러진 만큼 바깥에서 막고, 세게 박으면 찌그러지거나 뚫림
  collide(track) {
    if (track.wide && this.hint >= 0 && track.wide[this.hint] > 0.5) return; // (v0.143 얼음길: 양옆이 트여 있음)
    if (this.skyT > 0 && !this.autoReturn && track.ground && !(SLED.h * this.sky < 0.9 && this.skyT > SLED.dur - SLED.up && Math.abs(this.trackD) < track.wallHalf && this.hint >= 0 && Math.abs(this.z - track.z[this.hint]) < 2.5)) return; // (v0.144) 가드레일 위로 (막 떠오를 때 바닥 높이만 막힘 — v0.235 고가 밑에서 떠오를 때 머리 위 고가의 난간에 밀리던 것)
    if (track.open) return; // (v0.044 서킷: 2D 구간엔 벽 없음 — 벽은 탈출로 끝, 3D 물리에서)
    const p = this.p, W = track.wallHalf, R = track.rails || null;
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading);
    // (v0.029: 1초에 수백 번 불리니 새 물건을 만들지 않게 — 귀퉁이·결과 자리를 차마다 하나씩 두고 다시 씀)
    const q = this._qc || (this._qc = {}), near = this._near || (this._near = new Float64Array(8)); // 가드레일 가까운 귀퉁이 [쪽, s] ×4
    let nNear = 0, found = false, pen = 0, rx = 0, ry = 0, nx = 0, ny = 0, wSide = 0, wS = 0, wAd = 0;
    for (let c = 0; c < 4; c++) {
      const lx = c < 2 ? p.halfLength : -p.halfLength, ly = c % 2 === 0 ? p.halfWidth : -p.halfWidth;
      const cx = lx * ch - ly * sh, cy = lx * sh + ly * ch;
      track.closest(this.x + cx, this.y + cy, this.hint, null, q);
      const side = q.d >= 0 ? 0 : 1;
      if (R && Math.abs(q.d) > W - 0.6) { near[nNear * 2] = side; near[nNear * 2 + 1] = q.s; nNear++; } // 뚫릴 때 차 폭이 걸친 판을 같이 뚫음
      if (R && R.broken[side][R.panelAt(q.s)]) continue; // 뚫린 자리: 막는 게 없음
      const pc = Math.abs(q.d) - (R ? W + R.offsetAt(side, q.s) : W);
      if (pc > 0 && (!found || pc > pen)) {
        const sg = Math.sign(q.d);
        found = true; pen = pc; rx = cx; ry = cy; nx = q.nx * sg; ny = q.ny * sg; // n = 벽 바깥쪽
        wSide = side; wS = q.s; wAd = Math.abs(q.d);
      }
    }
    if (!found) return;
    if (this.skyT > 0) { // (v0.142 하늘을 나는 썰매: AI·막 떠오를 때) 코스 가장자리에서 부드럽게 막힘 (부딪힘·손상 없음)
      if (pen > 2.5) return; // (v0.242 이미 멀리 나가 있으면 한 번에 끌어오지 않고 그대로 떨어짐 → 복귀)
      this.x -= nx * pen; this.y -= ny * pen; const a = this.u * ch - this.v * sh, b = this.u * sh + this.v * ch, o = Math.max(0, a * nx + b * ny), c = a - nx * o, d = b - ny * o; this.u = c * ch + d * sh; this.v = -c * sh + d * ch; return;
    }
    this.touched = true;
    // 세계 좌표 속도
    let vx = this.u * ch - this.v * sh, vy = this.u * sh + this.v * ch;
    let w = this.r;
    const cvx = vx - w * ry, cvy = vy + w * rx; // 귀퉁이 속도
    const vn = cvx * nx + cvy * ny;
    // 손상·불꽃 (v0.034): 닿은 곳·부딪힌 쪽을 차 기준으로
    const dg = this.remote ? null : this.dmg, dt = this._dt || 1 / 240;
    const lx = rx * ch + ry * sh, ly = -rx * sh + ry * ch, nlx = nx * ch + ny * sh, nly = -nx * sh + ny * ch;
    const vtAbs = Math.abs(cvx * -ny + cvy * nx); // 벽을 따라 미끄러지는 속도
    if (dg) dg.scrape(dt, vtAbs, lx, ly, nlx, nly);
    if (vtAbs > 6 && (this._spk = (this._spk || 0) + dt) > 1 / 45) { this._spk = 0; this._spark(this.x + rx, this.y + ry, this.z + 0.25, vx, vy, Math.min(1, vtAbs / 40), -nx, -ny); }
    let bounce = p.wallBounce;
    // 방금 뚫은 쪽(0.5초 안)은 찢어진 판이 이어서 뜯겨 나감 (비스듬히 박아도 차가 다 빠져나가게)
    const tearing = R && vn > 0 && this.breach && this.breach.side === wSide && this.breach.t > 0;
    const csp = Math.hypot(cvx, cvy); // 귀퉁이 속도
    if (R && vn > 0 && !LIGHT[this.kind] && (tearing || R.severity(vn, csp) >= R.p.dentKmh)) { // 그보다 약하면 가드레일은 그대로 (그냥 튕김)
      const info = { x: this.x + rx, y: this.y + ry, z: this.z, vx, vy, nx, ny };
      let res;
      if (tearing) { R.breakPanel(wSide, R.panelAt(wS), info); res = 'break'; } else res = R.hit(wSide, wS, vn, csp, info);
      if (res) this.railHit = res;
      if (res === 'break') {
        if (dg && !tearing) dg.hit(vn * DMG.breakK, lx, ly, nlx, nly);
        if (!tearing) this._spark(this.x + rx, this.y + ry, this.z + 0.35, vx, vy, 1, -nx, -ny);
        for (let c = 0; c < nNear; c++) if (near[c * 2] === wSide) R.breakPanel(wSide, R.panelAt(near[c * 2 + 1]), info);
        // 판이 잠깐 버티다 뚫림: 바깥 방향 속도 일부를 판이 먹고 그대로 지나감 (이어서 뜯길 땐 조금만)
        const lose = vn * R.p.absorb * (tearing ? 0.25 : 1);
        if (!tearing) this.breach = { side: wSide, t: 0.5 };
        vx -= nx * lose; vy -= ny * lose;
        this.u = vx * ch + vy * sh; this.v = -vx * sh + vy * ch;
        this.hit = vn; this.slam = Math.max(this.slam || 0, vn);
        return;
      }
      if (res === 'dent') {
        bounce *= R.p.dentBounce;
        pen = Math.max(0, wAd - (W + R.offsetAt(wSide, wS))); // 찌그러진 만큼 덜 밀어냄
      }
    }
    { const mv = pen > 0.5 ? Math.min(pen, 0.035 + Math.max(0, vn) * dt) : pen; this.x -= nx * mv; this.y -= ny * mv; } // (v0.235 뚫린 자리로 비스듬히 나가다 멀쩡한 판에 닿으면 조금씩 밀려 들어옴 — 예전엔 한 번에 1.7m 옮겨졌음)
    if (vn > 0) {
      if (dg) dg.hit(vn, lx, ly, nlx, nly);
      if (vn > 2.5) this._spark(this.x + rx, this.y + ry, this.z + 0.3, vx, vy, Math.min(1, vn / 15), -nx, -ny);
      const m = p.mass, I = p.yawInertia;
      const rn = rx * ny - ry * nx;
      const k = p.wallSpin;
      const j = (-(1 + bounce) * vn) / (1 / m + (k * rn * rn) / I);
      // 벽을 따라 긁히는 마찰
      const tx = -ny, ty = nx;
      const vt = cvx * tx + cvy * ty;
      const rt = rx * ty - ry * tx;
      let jt = -vt / (1 / m + (k * rt * rt) / I);
      const jmax = p.wallFriction * Math.abs(j);
      jt = clamp(jt, -jmax, jmax);
      vx += (j * nx + jt * tx) / m; vy += (j * ny + jt * ty) / m;
      w += (k * (rn * j + rt * jt)) / I;
      this.u = vx * ch + vy * sh;
      this.v = -vx * sh + vy * ch;
      this.r = w;
      this.hit = vn; this.slam = Math.max(this.slam || 0, vn);
    }
  }
}

// 폰 핸들 각도(도, + = 오른쪽) → 조향 입력 -1..1
export const STEER_MAP = {
  fullLockDeg: 90, // 폰을 이만큼 돌리면 바퀴가 끝까지 (임시값)
  deadDeg: 1.5, // 가운데 흔들림 무시 (임시값)
};
export function phoneToSteer(deg, map = STEER_MAP) {
  const a = Math.abs(deg);
  if (a <= map.deadDeg) return 0;
  return Math.sign(deg) * clamp((a - map.deadDeg) / (map.fullLockDeg - map.deadDeg), 0, 1);
}

// 슬립스트림: 차마다 바로 앞(3~30m, 옆 1.6m 안, 같은 쪽을 봄)의 차가 공기를 갈라 주는 정도 0~1 (가까울수록, 줄 맞을수록 셈)
export function draftAll(cars) {
  for (const c of cars) {
    let best = 0;
    const ch = Math.cos(c.heading), sh = Math.sin(c.heading);
    if (c.speed > 15 && !c.out && !c.riding) {
      for (const o of cars) {
        if (o === c || o.out || o.riding || Math.abs(o.z - c.z) > 3) continue;
        const dx = o.x - c.x, dy = o.y - c.y, along = dx * ch + dy * sh, side = Math.abs(-dx * sh + dy * ch);
        if (along < 3 || along > 30 || side > 1.6 || Math.cos(o.heading - c.heading) < 0.9) continue;
        best = Math.max(best, (1 - side / 1.6) * (along < 8 ? 1 : 1 - (along - 8) / 22));
      }
    }
    c.draft += (best - c.draft) * 0.05; // 공기 흐름이 바로 바뀌진 않음 (스텝마다 조금씩)
  }
}

// (v0.133) 마라토너 얻어 타기: 앞 RUNNER.range m 안 가장 가까운 탈 만한 차 (사람·로봇·부서진 차·이미 누가 탄 차는 빼고)
export function rideTarget(c, cars, len) {
  let best = null, bd = RUNNER.range;
  for (const o of cars) {
    if (o === c || o.kind === 'runner' || o.sky > 0 || o.gone || o.out || carried(o) || o.bomb || o.rush || o.raid || o.volt || o.robotOn || o.down || (o.dmg && (o.dmg.dead || o.dmg.flatT > 0)) || Math.abs(o.z - c.z) > 4) continue;
    if (cars.some((q) => q !== c && q.ride && q.ride.host === o)) continue;
    let d = o.trackS - c.trackS; d -= Math.round(d / len) * len;
    if (d > 1 && d < bd) { bd = d; best = o; }
  }
  return best;
}
// 물리 스텝 끝에 한 번: 올라탈 차를 고르고, 타고 있는 동안 그 차 위 자리로 옮기고, 끝나면 앞으로 뛰어내림
export function rideAll(cars, track) {
  for (const c of cars) {
    if (c.kind !== 'runner' || c.remote) continue;
    if (c.rideReq) {
      c.rideReq = false;
      const o = !c.out && !c.ride ? rideTarget(c, cars, track.length) : null;
      if (!o) { if (!c.ride) c.rideMiss = (c.rideMiss || 0) + 1; } else {
        c.boost.g = Math.max(0, c.boost.g - RUNNER.cost); c.boost.n++; c.rides = (c.rides || 0) + 1;
        c.ride = { host: o, t: 0, x: c.x, y: c.y, z: c.z, h: c.heading, off: false };
      }
    }
    const R = c.ride;
    if (!R) continue;
    const o = R.host, S = o.bigK > 0 ? RUNNER.seat.rc.map((x) => x * o.bigSize) : RUNNER.seat[o.kind] || RUNNER.seat.sport, ch = Math.cos(o.heading), sh = Math.sin(o.heading), cp = Math.cos(o.pitch || 0), sp = Math.sin(o.pitch || 0);
    const f = S[0] * cp - S[1] * sp, sx = o.x + f * ch, sy = o.y + f * sh, sz = o.z + S[1] * cp + S[0] * sp;
    const bad = o.gone || o.out || carried(o) || ejectAir(o) || o.robotOn || o.down || (o.dmg && (o.dmg.dead || o.dmg.flatT > 0)) || Math.hypot(o.x - R.x, o.y - R.y) > 900;
    const k = Math.min(1, R.t / RUNNER.jump), e = k * k * (3 - 2 * k);
    if (k < 1) { // 뛰어오름: 뛴 자리도 차와 같은 빠르기로 앞으로 흐름 (따라잡으며 날아감)
      R.x += (c.u * Math.cos(R.h)) / 240; R.y += (c.u * Math.sin(R.h)) / 240;
      let dh = o.heading - R.h; dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI;
      c.x = R.x + (sx - R.x) * e; c.y = R.y + (sy - R.y) * e; c.z = R.z + (sz - R.z) * e + RUNNER.hop * 4 * k * (1 - k); c.heading = R.h + dh * e; c.pitch = 0;
    } else { c.x = sx; c.y = sy; c.z = sz; c.heading = o.heading; c.pitch = o.pitch || 0; c.u = o.u; c.v = o.v; c.r = o.r; }
    const q = track.closest(c.x, c.y, o.hint, o.z, c._qs || (c._qs = {}));
    c.hint = q.i; c.trackD = q.d; c.trackS = q.s; c.surface = 0; c.vAlong = o.vAlong || o.u;
    if (R.off || bad || R.t > RUNNER.jump + RUNNER.dur) { // 뛰어내림
      c.ride = null; c.passT = 0.9; c.u = Math.max(c.u, o.u) + (bad ? 1 : RUNNER.push); c.r = 0; c.pitch = 0;
      if (track.ground) { c.goOut(c.trackS, track, false); c.tumble.v[2] = RUNNER.up; c.out.hop = true; } else c.z = q.z;
    }
  }
}

// (v0.150) 자리 뺏기 상대: 코스 거리로 앞 STEAL.ahead m ~ 뒤 STEAL.behind m 안 가장 가까운 탈것 (앞을 조금 더 침)
//   빼는 차: 마라토너(사람)·이미 바뀐 차·하늘을 나는 썰매·로봇·거대한 RC카·쓰러짐·맵 밖·부서짐·납작함·막 다시 나온 차·높이가 다른 차, ok(o)가 거짓인 차(완주 등)
export function swapTarget(c, cars, len, ok = null) {
  let best = null, bd = Infinity;
  for (const o of cars) {
    if (o === c || o.kind === 'runner' || o.swap || o.sky > 0 || o.gone || o.out || carried(o) || o.bomb || o.rush || o.raid || o.volt || o.robotOn || o.big || o.down || o.riding || o.safeT > 0 || (o.dmg && (o.dmg.dead || o.dmg.flatT > 0)) || Math.abs(o.z - c.z) > 4) continue;
    if (ok && !ok(o)) continue;
    let d = o.trackS - c.trackS; d -= Math.round(d / len) * len;
    if (d > STEAL.ahead || d < -STEAL.behind || Math.hypot(o.x - c.x, o.y - c.y) > STEAL.ahead + 8) continue;
    const w = d >= 0 ? d : -d * 1.5;
    if (w < bd) { bd = w; best = o; }
  }
  return best;
}
// 몸(움직임) — 뺏는 쪽이 그대로 이어받음
const BODY = ['tow', 'x', 'y', 'z', 'heading', 'pitch', 'roll', 'u', 'v', 'r', 'delta', 'gear', 'rpm', 'shiftT', 'revHold', 'surface', 'hint', 'trackD', 'trackS', 'vAlong', 'accLong', 'accLat', 'brakeIn', 'brkSkid', 'hb', 'driftT', 'hbRev', 'sl', 'draft'];
// 지금 빠르기에 맞는 단 (탈것이 사람 밑으로 돌아왔을 때 레드라인을 넘지 않게)
function fitGear(c) {
  const p = c.p; if (!p.gears || !p.wheelRadius) return;
  const w = (Math.abs(c.u) / p.wheelRadius) * (60 / (2 * Math.PI)) * p.finalDrive;
  let g = 1; while (g < p.gears.length && w * p.gears[g - 1] > p.redline * 0.9) g++;
  c.gear = g; c.rpm = Math.max(p.idleRpm, Math.min(p.redline, w * p.gears[g - 1])); c.shiftT = 0;
}
// 자리 뺏기 시작: c(마라토너)가 o의 탈것을 가져감. 탈것 종류·부서짐(dmg)은 탈것을 따라감.
// 이 기기가 모는 쪽만 몸을 옮김 (온라인 남의 차는 종류·부서짐만 바꾸고 자리는 받은 상태대로)
export function swapStart(c, o) {
  const b = {}; for (const k of BODY) b[k] = o[k];
  const ck = c.kind, vk = o.kind, hi = c.high || 0, g = o.boost.g;
  const d = c.dmg; c.dmg = o.dmg; o.dmg = d; // (종류를 바꾸기 전에 — kind가 dmg.simple·tough를 맞춤)
  const B = c.boost; c.boost = o.boost; o.boost = B; B.on = B.was = false; // (v0.155 게이지도 탈것을 따라감 — 뺏은 쪽이 그 탈것 능력을 씀)
  c.swap = { mate: o, thief: true, t: STEAL.dur, kind: ck, high: hi };
  o.swap = { mate: c, thief: false, t: STEAL.dur, kind: vk, g, u: Math.max(0, b.u || 0) }; // (g·u: 뺏길 때 게이지·빠르기 — 새 탈것에 탈 때)
  c.kind = vk; o.kind = 'runner';
  c.swapReq = o.swapReq = c.swapOff = o.swapOff = false; c.swapHold = true; armClear(c); armClear(o);
  c.steals = (c.steals || 0) + 1; o.robbed = (o.robbed || 0) + 1; if (!o.remote && o.stats && c.meta) o.stats.bother(c.meta.id); // (v0.251 '방해한 정도')
  if (!c.remote) { c.ride = null; c.downT = 0; c.slam = 0; c.flung = null; for (const k of BODY) c[k] = b[k]; c.passT = STEAL.pass; }
  if (!o.remote) { // 옆(도로 가운데 쪽)으로 끌려 나와 넘어짐
    const sg = (b.trackD || 0) > 0 ? -1 : 1, lx = -Math.sin(b.heading), ly = Math.cos(b.heading);
    o.reset(b.x + lx * sg * STEAL.side, b.y + ly * sg * STEAL.side, b.heading, b.z);
    o.hint = b.hint; o.trackS = b.trackS; o.trackD = (b.trackD || 0) + sg * STEAL.side;
    o.u = Math.max(0, b.u) * STEAL.keep; o.downT = RUNNER.down; o.downCd = 0; o.falls = (o.falls || 0) + 1; o.passT = STEAL.pass;
  }
}
// 자리 뺏기 끝 (c는 둘 중 아무나): 마라토너는 그 자리에서 뛰어내리고(탈것은 부서짐 — 그림은 js/scene.js _swScrap), 뺏긴 사람은 새 탈것을 기다림 (swap.come).
//   crash: 탈것이 부서져서 → 마라토너는 넘어짐 · now: 기다리지 않고 바로 태움 (새 판·탈락)
export function swapEnd(c, track = null, crash = false, now = false) {
  const S = c.swap; if (!S) return;
  if (S.come) { swapCome(c); return; }
  const t = S.thief ? c : S.mate, v = S.thief ? S.mate : c, T = t.swap, V = v.swap, vh = v.high || 0;
  const d = t.dmg; t.dmg = v.dmg; v.dmg = d;
  const B = t.boost; t.boost = v.boost; v.boost = B; // (v0.155 게이지는 탈것과 함께 — v0.176 새 탈것이라 뺏길 때만큼)
  B.g = V.g ?? B.g; B.on = B.was = false; t.robotOn = v.robotOn = false; armClear(t); armClear(v);
  t.bigT = t.bigK = v.bigT = v.bigK = 0; t.skyT = 0; t.skyHold = false; t.hopReq = false;
  t.glT = t.glV = 0; t.glReq = false; t.whK = 0; t.slam = 0; // (v0.192 뺏은 탈것의 남은 것을 지움: 8비트 글리치가 끝없이 무적 · 오토바이 윌리로 꺾임 70% · 부딪힌 충격으로 돌려받자마자 넘어짐)
  t.swap = null; t.kind = T.kind; t.high = T.high; t.swapOff = v.swapOff = false;
  fresh(v);
  v.swap = { mate: null, thief: false, come: true, t: STEAL.come, kind: V.kind, u: V.u || 0 };
  if (now) swapCome(v); else { v.kind = 'runner'; v.high = vh; } // (kind를 다시 넣음: 돌아온 탈것 손상 판을 사람 몸에 맞춤)
  if (!t.remote) {
    t.passT = STEAL.pass; t.gear = 1; t.rpm = t.p.idleRpm; t.hb = false; t.driftT = 0; t.sl = null; t.tow = null;
    const sg = (t.trackD || 0) > 0 ? -1 : 1, lx = -Math.sin(t.heading), ly = Math.cos(t.heading);
    t.x += lx * sg * STEAL.door; t.y += ly * sg * STEAL.door; t.trackD = (t.trackD || 0) + sg * STEAL.door; t.v += sg * STEAL.kick;
    if (crash) { t.downT = RUNNER.down; t.downCd = 0; t.u *= 0.5; }
    else if (track && track.ground && !t.out) { t.goOut(t.trackS, track, false); t.tumble.v[2] = STEAL.up; t.out.hop = true; }
  }
}
const fresh = (v) => { if (v.remote) v.dmg.reset(); else v.dmg.revive(); }; // (새 탈것: 내구도 100% — 남의 차는 그 기기가 알려 줌)
// (v0.176) 새 탈것이 다 와서 올라탐: 뛰던 그 자리에서 이어서 달림 (자리를 옮기지 않음)
function swapCome(v) {
  const V = v.swap; v.swap = null; v.swapOff = false; v.kind = V.kind; fresh(v);
  if (v.remote) return;
  v.downT = 0; v.slam = 0; v.flung = null; v.passT = Math.max(v.passT || 0, STEAL.pass); v.tow = null;
  if (!v.out && v.u > 0) v.u = Math.max(v.u, Math.min(STEAL.roll, V.u));
  fitGear(v);
}
// 물리 스텝 끝에 한 번 (rideAll 다음): 누른 마라토너의 자리 뺏기를 시작하고, 시간이 다 되거나 다시 누르거나 탈것이 부서지면 끝냄
// ok(c): 아직 레이스 중인 차 (완주·탈락한 차는 뺏지도 뺏기지도 않음). ev: 이 기기가 시작·끝낸 일 [{ on, a: 뺏은 차, b: 뺏긴 차 }] (온라인으로 알림)
export function swapAll(cars, track, dt = 1 / 240, ok = null, ev = null) {
  for (const c of cars) {
    if (!c.swapReq) continue;
    c.swapReq = false;
    if (c.remote || c.swap || c.kind !== 'runner' || c.out || c.ride || (ok && !ok(c))) continue;
    const o = swapTarget(c, cars, track.length, ok);
    if (!o) { c.rideMiss = (c.rideMiss || 0) + 1; continue; }
    c.boost.g = Math.max(0, c.boost.g - STEAL.cost); c.boost.n++;
    swapStart(c, o);
    if (ev) ev.push({ on: true, a: c, b: o });
  }
  for (const c of cars) {
    const S = c.swap;
    if (!S) continue;
    if (S.come) { S.t -= dt; if (c.gone || (S.t <= 0 && (c.remote || !(c.out || c.air || c.down || c.dmg.dead)))) swapCome(c); continue; } // (넘어져 있거나 맵 밖이면 일어나거나 돌아온 뒤에 탐)
    if (!S.thief) continue;
    const o = S.mate; S.t -= dt; if (o.swap) o.swap.t = S.t;
    if (!c.remote) {
      const crash = !!(c.dmg && c.dmg.dead);
      const busy = !crash && S.t > -STEAL.wait && (c.out || c.air || c.skyT > 0); // (v0.155 공중·나는 중엔 내려앉을 때까지 기다림, 다 됐으면 날기는 멈춤)
      if (S.t <= 0 && c.skyHold) c.skyHold = false;
      if ((S.t <= 0 && !busy) || crash || c.gone || o.gone || (ok && !ok(c))) { swapEnd(c, track, crash); if (ev) ev.push({ on: false, a: c, b: o }); }
    } else if (S.t <= -STEAL.wait - 1.5 || c.gone || o.gone) swapEnd(c, track); // (온라인: 그 기기의 끝 소식이 안 오면 조금 기다렸다 끝냄)
  }
}

// 폰 핸들 손맛 (v0.025): 가운데는 섬세하게(기울기 0.55), 끝으로 갈수록 빠르게(1.45) + 빠를수록 끝까지 꺾이는 양을 줄임
// (시속 90km부터 240km까지 100% → 70%: 고속에서 손이 조금만 떨려도 휙 돌지 않게). x: phoneToSteer 결과 −1..1
export const STEER_FEEL = { center: 0.55, fastFrom: 90, fastTo: 240, fastLock: 0.7 };
export function steerFeel(x, kmh, f = STEER_FEEL) {
  const a = Math.abs(x);
  const k = 1 - (1 - f.fastLock) * clamp((kmh - f.fastFrom) / (f.fastTo - f.fastFrom), 0, 1);
  return Math.sign(x) * a * (f.center + (1 - f.center) * a) * k;
}

// 차끼리 충돌: 두 직사각형(위에서 본 차)이 겹치면 밀어내고 튕김 (회전도 반영, 벽처럼 덜 돌게)
// 다리 위·아래처럼 높이가 다르면 무시. 부딪힌 세기(m/s)를 돌려줌
const apart = (a, b) => { if (a._soft && a._soft.size) a._soft.delete(b); return 0; }; // (부드럽게 밀어내던 둘이 다 떨어짐)
export function collideCars(a, b) {
  if (a.remote && a.kind === 'rc') a._grow(1); if (b.remote && b.kind === 'rc') b._grow(1); // (v0.135 남의 거대한 RC카 크기)
  if (Math.abs(a.z - b.z) > 3 || a.riding || b.riding) return 0;
  if (a.out || b.out || a.passT > 0 || b.passT > 0 || a.glitch || b.glitch || a.sky > 0.15 || b.sky > 0.15) { if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 9) (a._soft || (a._soft = new Set())).add(b); return 0; } // (_soft: 안 부딪히는 동안 가까이 있던 차 — 하늘에서 그 위로 내려앉은 것도)
  const hl = a.p.halfLength, hw = a.p.halfWidth, hl2 = b.p.halfLength, hw2 = b.p.halfWidth; // (v0.095 말은 작음)
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > (Math.hypot(hl, hw) + Math.hypot(hl2, hw2)) ** 2) return apart(a, b);
  const ca = Math.cos(a.heading), sa = Math.sin(a.heading), cb = Math.cos(b.heading), sb = Math.sin(b.heading);
  const axes = [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]];
  const rad = (c, s, ax, hl, hw) => hl * Math.abs(c * ax[0] + s * ax[1]) + hw * Math.abs(-s * ax[0] + c * ax[1]);
  let best = Infinity, n = null, owner = 0;
  axes.forEach((ax, k) => {
    const dist = dx * ax[0] + dy * ax[1];
    const over = rad(ca, sa, ax, hl, hw) + rad(cb, sb, ax, hl2, hw2) - Math.abs(dist);
    if (over < best) { best = over; n = dist >= 0 ? ax : [-ax[0], -ax[1]]; owner = k < 2 ? 0 : 1; }
  });
  if (best <= 0) return apart(a, b);
  if (a.safeT > 0 || b.safeT > 0) { const s = a.safeT > 0 ? a : b; s.safeT = Math.max(s.safeT, 0.1); return 0; } // (v0.110 막 다시 나온 차는 그냥 지나감 — 겹쳐 있으면 떨어질 때까지)
  if (climbs(a, b) || climbs(b, a)) return 0; // (오토바이 윌리: 밟고 넘어감)
  const [nx, ny] = n; // a → b 방향
  // 닿은 점: 상대 차 안으로 가장 깊이 들어간 꼭짓점
  const corners = (car, c, s) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [car.x + car.p.halfLength * i * c - car.p.halfWidth * j * s, car.y + car.p.halfLength * i * s + car.p.halfWidth * j * c]);
  let px, py;
  if (owner === 0) { // 축이 a의 것 → b의 꼭짓점이 a 안으로
    const cs = corners(b, cb, sb);
    [px, py] = cs.reduce((m, q) => (q[0] * nx + q[1] * ny < m[0] * nx + m[1] * ny ? q : m));
  } else {
    const cs = corners(a, ca, sa);
    [px, py] = cs.reduce((m, q) => (q[0] * nx + q[1] * ny > m[0] * nx + m[1] * ny ? q : m));
  }
  // (v0.081) 클래식 로봇이 차를 밟음: 로봇은 ROBOT.mass배 무거운 셈 (거의 안 밀림), 차는 납작 + 내구도 −50% (그 차를 모는 기기가)
  const ra = !!a.robotOn, rb = !!b.robotOn;
  let wa = ra && !rb ? 1 / ROBOT.mass : 1, wb = rb && !ra ? 1 / ROBOT.mass : 1;
  const ga = a.big, gb = b.big; if (ga && !gb && !rb) wa = 1 / RC.mass; if (gb && !ga && !ra) wb = 1 / RC.mass; // (v0.135 거대한 RC카: 무거움)
  const la = ga ? 0 : LIGHT[a.kind], lb = gb ? 0 : LIGHT[b.kind], ta = !!la && !lb, tb = !!lb && !la; // (v0.131 RC카: 가벼워서 혼자 날아가고, 상대는 거의 안 흔들림)
  if (ta) wa *= la; if (tb) wb *= lb;
  const ws = wa + wb;
  // (v0.235) 안 부딪히는 동안(필살기·글리치·막 내려앉음) 겹쳐 있다가 그 시간이 끝난 차: 떨어질 때까지 부드럽게 밀어냄 — 예전엔 한 번에 2m 가까이 튀었음
  if (a._soft && a._soft.has(b)) { if (best > 0.04) { const t = Math.min(best, 4.5 / 240) / ws; a.x -= nx * t * wa; a.y -= ny * t * wa; b.x += nx * t * wb; b.y += ny * t * wb; return 0; } a._soft.delete(b); }
  a.touched = b.touched = true; // (v0.047 깨끗한 주행)
  // 겹친 만큼 밀어냄 (가벼운 쪽이 더)
  a.x -= (nx * best * wa) / ws; a.y -= (ny * best * wa) / ws;
  b.x += (nx * best * wb) / ws; b.y += (ny * best * wb) / ws;
  const vel = (car, c, s) => [car.u * c - car.v * s, car.u * s + car.v * c];
  let [avx, avy] = vel(a, ca, sa), [bvx, bvy] = vel(b, cb, sb);
  let aw = a.r, bw = b.r;
  const rax = px - a.x, ray = py - a.y, rbx = px - b.x, rby = py - b.y;
  const rvx = bvx - bw * rby - (avx - aw * ray), rvy = bvy + bw * rbx - (avy + aw * rax);
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0; // 이미 멀어지는 중
  const m = a.p.mass, I = a.p.yawInertia, k = a.p.carSpin;
  const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
  const j = (-(1 + a.p.carBounce) * vn) / (ws / m + (k * (wa * ran * ran + wb * rbn * rbn)) / I);
  const tx = -ny, ty = nx;
  const vt = rvx * tx + rvy * ty;
  const rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
  let jt = -vt / (ws / m + (k * (wa * rat * rat + wb * rbt * rbt)) / I);
  jt = clamp(jt, -a.p.carFric * j, a.p.carFric * j);
  const ix = j * nx + jt * tx, iy = j * ny + jt * ty;
  avx -= (ix * wa) / m; avy -= (iy * wa) / m; bvx += (ix * wb) / m; bvy += (iy * wb) / m;
  // 받은 속도 변화 (차 기준 앞·왼쪽) → 화면 출렁임·머리 쏠림, 부딪힌 세기 → 진동·카메라 흔들림 (v0.038)
  const kick = (car, c, s, sg) => { const w = car === a ? wa : wb, dx = (sg * ix * w) / m, dy = (sg * iy * w) / m; car.kickL = (car.kickL || 0) + dx * c + dy * s; car.kickT = (car.kickT || 0) - dx * s + dy * c; const hv = -vn * ((car === a ? tb : ta) ? RC.hurt : 1); car.hit = Math.max(car.hit || 0, hv); car.slam = Math.max(car.slam || 0, hv); };
  kick(a, ca, sa, -1); kick(b, cb, sb, 1);
  aw -= (k * wa * (rax * iy - ray * ix)) / I;
  bw += (k * wb * (rbx * iy - rby * ix)) / I;
  a.u = avx * ca + avy * sa; a.v = -avx * sa + avy * ca; a.r = aw;
  b.u = bvx * cb + bvy * sb; b.v = -bvx * sb + bvy * cb; b.r = bw;
  // 손상 (v0.034): 둘 다 (온라인 남의 차는 그 기기가 계산), 닿은 곳에 불꽃
  const veff = -vn * DMG.carK;
  if (ra !== rb && !ga && !gb) { const v = ra ? b : a; if (v.dmg && !v.remote) { v.dmg.stomp(); v.slam = 99; } } // (밟힌 차: 부딪힘 손상 대신 납작 −50%, 로봇은 무적)
  else {
    if (a.dmg && !a.remote) a.dmg.hit(veff * (ta && a.kind === 'rc' ? 1 / DMG.carK : tb ? RC.hurt : 1), rax * ca + ray * sa, -rax * sa + ray * ca, nx * ca + ny * sa, -nx * sa + ny * ca);
    if (b.dmg && !b.remote) b.dmg.hit(veff * (tb && b.kind === 'rc' ? 1 / DMG.carK : ta ? RC.hurt : 1), rbx * cb + rby * sb, -rbx * sb + rby * cb, -nx * cb - ny * sb, nx * sb - ny * cb);
  }
  // (v0.193 사용자 "고쳐주고": 가벼운 것끼리 부딪히면 더 가벼운 쪽만 날아감, 같은 무게면 둘 다 안 날아감 — 예전엔 RC끼리·마라토너끼리 둘 다 날아감)
  for (const [c, on, sg] of [[a, !!la && la > (lb || 0), -1], [b, !!lb && lb > (la || 0), 1]]) if (on && c.kind !== 'bike' && !c.remote && -vn > (c.kind === 'runner' ? RUNNER.fly : RC.fly)) c.flung = { v: -vn, nx: nx * sg, ny: ny * sg, s: Math.sign(c.r) || 1 };
  if (ga !== gb && !ra && !rb) bash(ga ? a : b, ga ? b : a, !!LIGHT[ga ? b.kind : a.kind] && (ga ? b : a).kind !== 'bike');
  if (-vn > 3 && !a.legs && !b.legs) spark(px, py, (a.z + b.z) / 2 + 0.4, (avx + bvx) / 2, (avy + bvy) / 2, Math.min(1, -vn / 12));
  return -vn;
}

// (v0.135 사용자 결정 '옆으로 튕겨 나감') 거대한 RC카 g가 v를 받음: 가까운 옆으로 밀어내며 조금 돌리고, 잠깐 느려짐 (가벼운 탈것은 제 식대로 날아감)
function bash(g, v, light) {
  if (v.bashT > RC.slow - 0.4) return; // (밀고 가는 동안 여러 번 안 먹음)
  g.bashes++; v.bashT = RC.slow;
  if (v.remote || light) return;
  const cg = Math.cos(g.heading), sg = Math.sin(g.heading), l = -(v.x - g.x) * sg + (v.y - g.y) * cg, at = -Math.sign(v.trackD || 1) * Math.sign(Math.cos(g.heading - v.heading) || 1), sd = Math.abs(l) > 1 ? Math.sign(l) : at; // 거의 한가운데면 길이 넓은 쪽으로
  const c = Math.cos(v.heading), s = Math.sin(v.heading), px = -sg * sd * RC.shove, py = cg * sd * RC.shove;
  v.u += px * c + py * s; v.v += -px * s + py * c; v.r += sd * RC.yaw;
}

// (오토바이 윌리) w가 앞바퀴를 든 채 앞의 o에 닿음 → 밟고 넘어감. 남의 오토바이(온라인)는 그 기기가 넘으니 여기선 안 부딪히기만. 로봇·거대한 RC카는 못 넘음
function climbs(w, o) {
  if (w.kind !== 'bike' || !w.wheelie || o.robotOn || o.big) return false;
  const c = Math.cos(w.heading), s = Math.sin(w.heading), dx = o.x - w.x, dy = o.y - w.y;
  if (dx * c + dy * s < 0.4 || Math.abs(-dx * s + dy * c) > o.p.halfWidth + 0.3) return false; // 앞에 있는 것만 (옆구리는 그냥 부딪힘)
  if (w.climb) return true;
  if (!o.remote && !o.safeT && !o.trod) { o.bashT = Math.max(o.bashT, BIKE.trod); o.trod = 1.5; } // (밟힌 쪽 기기가 느려지게 함)
  if (w.remote) return true;
  w.climb = o; w.passT = BIKE.pass; w.climbs = (w.climbs || 0) + 1;
  return true;
}

// (오토바이 발차기, 사용자 결정 '옆에 한 3초간 탈 것 있으면 발차기 · 옆으로 확 밀림 · 잠깐 휘청거림') 물리 스텝 끝에 한 번
// ok(c): 아직 레이스 중인 차. ev: 이 기기의 오토바이가 찬 일 [{ a: 오토바이, b: 차인 탈것, s: 1 왼쪽 | -1 오른쪽 }] (온라인으로 알림 — 남의 탈것은 그 기기가 밀림)
const kickable = (o) => !(o.out || o.riding || o.gone || o.robotOn || o.big || o.down || o.sky > 0.15 || o.safeT > 0 || o.passT > 0 || (o.dmg && o.dmg.dead));
// 바로 옆에 있으면 1 왼쪽 | -1 오른쪽, 아니면 0
export function besideBike(c, o) {
  if (!kickable(o) || Math.abs(o.z - c.z) > 1.5) return 0;
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading), dx = o.x - c.x, dy = o.y - c.y, f = dx * ch + dy * sh, l = -dx * sh + dy * ch;
  if (Math.cos(o.heading - c.heading) < 0.8 || Math.abs(f) > o.p.halfLength + 0.3 || Math.abs(l) > o.p.halfWidth + c.p.halfWidth + BIKE.side || Math.abs(l) < 0.4) return 0;
  return Math.sign(l);
}
export function kickHit(o, c, s) {
  if (!kickable(o)) return false;
  const h = c.heading, px = -Math.sin(h) * s * BIKE.shove, py = Math.cos(h) * s * BIKE.shove, ch = Math.cos(o.heading), sh = Math.sin(o.heading);
  o.u += px * ch + py * sh; o.v += -px * sh + py * ch; o.wobT = BIKE.wob; o.wobS = s; o.kicked = (o.kicked || 0) + 1;
  o.kickT = (o.kickT || 0) + s * 3; o.hit = Math.max(o.hit || 0, 4);
  return true;
}
export function kickAll(cars, dt = 1 / 240, ok = null, ev = null) {
  for (const c of cars) {
    if (c.kind !== 'bike' || c.remote) continue;
    if (c.out || c.downT > 0 || c.dmg.dead || c.u < BIKE.minV || (ok && !ok(c))) { c.kkT = 0; c.kkO = null; continue; }
    let s = c.kkO && (!ok || ok(c.kkO)) ? besideBike(c, c.kkO) : 0;
    if (c.kkO && !s) { c.kkL = (c.kkL || 0) + dt; if (c.kkL > BIKE.loose || c.kkO.gone) { c.kkO = null; c.kkT = 0; } }
    if (!c.kkO) {
      let bd = Infinity; c.kkT = 0;
      for (const o of cars) { if (o === c || (ok && !ok(o))) continue; const q = besideBike(c, o), d = q ? Math.hypot(o.x - c.x, o.y - c.y) : Infinity; if (d < bd) { bd = d; c.kkO = o; s = q; } }
    }
    if (!s) continue;
    c.kkL = 0; c.kkT += dt; c.kkS = s;
    if (c.kkT < BIKE.kickT) continue;
    const o = c.kkO; c.kkT = 0; c.kkO = null;
    if (!o.remote && !kickHit(o, c, s)) continue;
    c.kicks = (c.kicks || 0) + 1;
    if (ev) ev.push({ a: c, b: o, s });
  }
}
