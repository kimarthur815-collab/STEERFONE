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

// (성능 피드백: 폰 조향 감도) 폰을 돌린 각도에 곱해서 게임으로 보냄. 보통(1)이면 지금처럼 90°에 끝까지,
// 예민할수록 덜 돌려도 끝까지 (아주 예민 = 50°, 폰 한 대 모드 45°와 비슷). 폰에 기억
export const STEER_SENS = { soft: 0.75, normal: 1, quick: 1.4, sharp: 1.8 };
export const STEER_SENS_KEY = 'steerfone.sens';
export function scaleSteer(deg, sens = 1) {
  const k = Number.isFinite(sens) && sens > 0 ? sens : 1;
  return Math.max(-180, Math.min(180, deg * k));
}
