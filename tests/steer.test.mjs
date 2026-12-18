// 폰 핸들 각도 계산 테스트: node tests/steer.test.mjs
import assert from 'node:assert/strict';
import { upFromBetaGamma, rollAngle, steerAngle, holdFromUp, upright, wrapDeg, uiRotation } from '../js/steer.js';

const near = (a, b, eps = 0.5) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const D = Math.PI / 180;

// 하늘 방향 벡터 → β, γ (테스트용 역변환)
function betaGammaFromUp(up) {
  const beta = Math.asin(up[1]);
  const gamma = Math.atan2(-up[0], up[2]);
  return [beta / D, gamma / D];
}
// 폰을 쥔 기본 자세(하늘 방향)를 화면 평면에서 deg만큼 시계 방향(오른쪽)으로 돌림
function turn(up, deg) {
  const c = Math.cos(deg * D), s = Math.sin(deg * D);
  return [up[0] * c - up[1] * s, up[0] * s + up[1] * c, up[2]];
}

// 1) 기본 자세들
let up = upFromBetaGamma(0, 0);
near(up[2], 1, 1e-9); // 바닥에 눕힘 → 하늘이 화면 쪽
up = upFromBetaGamma(90, 0);
near(up[1], 1, 1e-9); // 세로로 세움 → 하늘이 폰 머리 쪽

// 2) 가로로 쥐고 뒤로 30° 젖힘 (폰 머리 왼쪽): β=0, γ=-60
const leanLeft = upFromBetaGamma(0, -60);
near(leanLeft[0], Math.cos(30 * D), 1e-6);
assert.equal(holdFromUp(leanLeft), 90);
near(upright(leanLeft), Math.cos(30 * D), 1e-6);

// 3) 오른쪽(시계 방향)으로 돌리면 + , 왼쪽이면 − (두 가지 쥔 방향 모두)
for (const base of [leanLeft, [-Math.cos(30 * D), 0, Math.sin(30 * D)]]) {
  const zero = rollAngle(base);
  for (const deg of [-120, -45, -10, 0, 10, 45, 120]) {
    const [b, g] = betaGammaFromUp(turn(base, deg));
    near(steerAngle(upFromBetaGamma(b, g), zero), deg);
  }
}
assert.equal(holdFromUp([-0.8, 0, 0.6]), 270);

// 4) 각도 감싸기
near(wrapDeg(190), -170, 1e-9);
near(wrapDeg(-190), 170, 1e-9);
near(wrapDeg(540), 180, 1e-9);

// 5) UI 회전: 브라우저가 세로로 잠겨 있으면(0) 쥔 방향만큼 돌림, 이미 가로면 0
assert.equal(uiRotation(90, 0), 90);
assert.equal(uiRotation(270, 0), 270);
assert.equal(uiRotation(90, 90), 0);
assert.equal(uiRotation(90, 270), 180);

console.log('steer ok');

// (성능 피드백) 폰 조향 감도: 보통이면 그대로, 예민하면 덜 돌려도 끝까지, ±180° 안으로
{
  const { scaleSteer, STEER_SENS } = await import('../js/steer.js');
  assert.equal(STEER_SENS.normal, 1);
  assert.equal(scaleSteer(37.5, STEER_SENS.normal), 37.5);
  near(scaleSteer(50, STEER_SENS.sharp), 90);
  near(scaleSteer(-50, STEER_SENS.sharp), -90);
  near(scaleSteer(120, STEER_SENS.soft), 90);
  assert.equal(scaleSteer(170, STEER_SENS.sharp), 180);
  assert.equal(scaleSteer(-170, STEER_SENS.sharp), -180);
  assert.equal(scaleSteer(40, NaN), 40);
  assert.equal(scaleSteer(40, 0), 40);
  console.log('steer sens ok');
}
