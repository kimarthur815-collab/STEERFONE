// 폰을 핸들처럼 돌린 각도 계산 (폰 쪽에서 씀, 순수 함수라 테스트 가능)
//
// 기기 좌표(W3C): x = 세로로 들었을 때 오른쪽, y = 위쪽(폰 머리), z = 화면에서 나를 향하는 쪽
// DeviceOrientation β, γ로 '하늘 방향'을 기기 좌표로 구함 (α는 하늘 방향에 영향 없음):
//   R = Rz(α)·Rx(β)·Ry(γ)  →  up = Rᵀ·(0,0,1) = (-cosβ·sinγ, sinβ, cosβ·cosγ)
// 폰을 핸들처럼 돌리면 하늘 방향이 화면 평면(x-y) 안에서 돌아감 → 그 각도가 핸들 각도.

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export function upFromBetaGamma(betaDeg, gammaDeg) {
  const b = betaDeg * D2R, g = gammaDeg * D2R;
  return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
}

// 화면 평면 안에서 하늘 방향의 각도(도). 시계 방향(오른쪽)으로 돌리면 커짐
export function rollAngle(up) {
  return Math.atan2(up[1], up[0]) * R2D;
}

// 폰이 얼마나 서 있나: 1 = 똑바로 섬, 0 = 바닥에 눕힘 (누우면 핸들 각도를 못 읽음)
export function upright(up) {
  return Math.hypot(up[0], up[1]);
}

export function wrapDeg(a) {
  a %= 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
}

// 가운데(영점) 기준 핸들 각도. + = 오른쪽
export function steerAngle(up, zeroDeg) {
  return wrapDeg(rollAngle(up) - zeroDeg);
}

// 가로로 쥔 방향: 90 = 폰 머리가 왼쪽, 270 = 폰 머리가 오른쪽
// (screen.orientation.angle과 같은 기준)
export function holdFromUp(up) {
  return up[0] >= 0 ? 90 : 270;
}

// 화면 UI를 실제로 쥔 방향에 맞춰 세우려면 몇 도 돌려야 하나 (CSS rotate, 시계 방향 +)
// hold: 쥔 방향(90/270), screenAngle: 브라우저가 지금 그리는 방향(0/90/180/270)
export function uiRotation(hold, screenAngle) {
  return (((hold - screenAngle) % 360) + 360) % 360;
}

// (성능 피드백: 폰 조향 감도) 폰을 돌린 각도에 곱해서 게임으로 보냄. 폰에 기억
// (v0.158 조작감 피드백) 핸들 폰 기본: 예전엔 90° 돌려야 끝까지 → 60°에 끝까지 (PHONE_BASE). 감도는 그 위에 곱함:
//   둔하게 80° · 보통 60° · 예민 46° · 아주 예민 37.5° (폰 한 대 모드는 45°가 보통 → 60·45·35·28°)
export const STEER_SENS = { soft: 0.75, normal: 1, quick: 1.3, sharp: 1.6 };
export const STEER_SENS_KEY = 'steerfone.sens';
export const PHONE_FULL_DEG = 60; // 핸들 폰을 이만큼 돌리면 끝까지 (게임 쪽 STEER_MAP.fullLockDeg 90°로 늘려 보냄)
export const PHONE_BASE = 90 / PHONE_FULL_DEG;
export function scaleSteer(deg, sens = 1) {
  const k = Number.isFinite(sens) && sens > 0 ? sens : 1;
  return Math.max(-180, Math.min(180, deg * k));
}
export function sensOf(key) { return STEER_SENS[key] || 1; }

// (v0.038 폰 한 대 모드 → v0.158 핸들 폰도) 센서 값 다듬기
//  ① 튐 막기: 한 번에 초당 maxRate°보다 빠르게 바뀐 값은 거기까지만 (센서가 가끔 크게 튀는 것 — 사람 손은 그보다 느림)
//  ② 손떨림: One Euro 필터 — 천천히 돌릴 땐 부드럽게(떨림 없앰), 빠르게 돌리면 거의 바로. 폰을 눕혀 쥘수록(값이 흔들림) 더 부드럽게
// a: 가운데 기준 각도(도), t: 센서 시각(ms), up: upright() 값. 다듬은 각도를 돌려줌
export function makeSteerFilter(o = {}) {
  const F = { x: null, dx: 0, t: 0, minCut: 3, beta: 0.03, dCut: 1.2, maxRate: 700, ...o };
  const fn = (a, t, up = 1) => {
    if (F.x === null || t - F.t > 250 || t <= F.t) { F.x = a; F.dx = 0; F.t = t; return a; }
    const dt = (t - F.t) / 1000;
    F.t = t;
    let d = wrapDeg(a - F.x);
    const lim = F.maxRate * dt;
    d = Math.max(-lim, Math.min(lim, d));
    const al = (cut) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    F.dx += (d / dt - F.dx) * al(F.dCut);
    const cut = (F.minCut + F.beta * Math.abs(F.dx)) * Math.min(1, Math.max(0.35, (up - 0.25) / 0.4));
    F.x = wrapDeg(F.x + d * al(cut));
    return F.x;
  };
  fn.reset = () => { F.x = null; F.dx = 0; };
  fn.state = F;
  return fn;
}
