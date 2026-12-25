// 따라잡기 (v0.245 사용자 "그리고 좀 뒤쳐진 사람이 초월을 쉽게 해서 좀 격차가 많이 안나게 할 방안 좀" → 보여 준 다섯 가지 가운데 고른 것 "1,2")
//   1 = 1등과 멀어질수록 최고 속도와 가속이 조금씩 올라감 (가장 멀 때 speed만큼) · 2 = 능력 게이지도 뒤처질수록 빨리 참 (필살기 게이지는 원래 그랬음: js/ult/ult.js FILL.time)
//   사람·AI·온라인 모두 같은 규칙. 온라인은 각 기기가 제 차만 셈. 값은 임시값 — README '임의로 정한 것'
export const CHASE = {
  from: 15, full: 150, // 1등보다 이만큼 뒤부터 · 이만큼 뒤면 가장 세게 m
  pow: 0.25, rev: 0.1, grip: 0.08, fill: 1, // 가장 셀 때 미는 힘 · 최고 회전수 · 바퀴 접지가 오르는 만큼 (최고 속도 약 +9%, 굽이에서 약 +4%) · 능력 게이지가 더 빨리 차는 만큼 (1 = 두 배)
  ease: 1.5, lap: 0.3, // 세기가 바뀌는 데 걸리는 초 · 이보다 세게 도움받은 바퀴는 기록에 안 넣음
};
export const chasePow = (k) => 1 + CHASE.pow * k, chaseRev = (k) => 1 + CHASE.rev * k, chaseGrip = (k) => 1 + CHASE.grip * k, chaseFill = (k) => 1 + CHASE.fill * k;
// 물리 스텝마다 (레이스 중). prog(c): 간 거리 m → 차마다 c.chase 0~1
export function chaseAll(cars, prog, dt) {
  let top = -Infinity; for (const c of cars) if (!c.gone) top = Math.max(top, (c._pg = prog(c))); const e = 1 - Math.exp(-dt / CHASE.ease);
  for (const c of cars) if (!c.gone) { const k = Math.min(1, Math.max(0, (top - c._pg - CHASE.from) / (CHASE.full - CHASE.from))); c.chase += (k - c.chase) * e; }
}
