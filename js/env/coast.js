// 해안선과 모래사장·바닷속 모양 (지형·바다·모래 셰이더가 같은 식을 씀)
// 해안선은 직선: Y = A·X + B (물리 좌표, 남쪽이 바다). 해안에서 안쪽(육지)으로 수직 거리 = c (m, 바다 쪽은 −)
export const COAST = { A: -0.2, B: -165 };
const NORM = Math.sqrt(1 + COAST.A * COAST.A);

export function coastY(x) {
  return COAST.A * x + COAST.B;
}

// 해안에서 육지 쪽으로 수직 거리 (바다 쪽은 음수)
export function landDist(x, y) {
  return (y - coastY(x)) / NORM;
}

// 해안선을 따라간 거리 (파도 모양을 해안 따라 조금씩 다르게 할 때)
export function alongShore(x, y) {
  return (x + COAST.A * y) / NORM;
}

// 해변 단면: 물가 0m → 모래사장(약 5.5% 오르막, 2.6m에서 평평) / 바다 쪽 아주 완만(3.5%) → 깊어짐
export function beachHeight(c) {
  if (c >= 0) return Math.min(2.6, 0.055 * c);
  const s = -c;
  if (s < 80) return -0.035 * s;
  return Math.max(-22, -2.8 - 0.06 * (s - 80));
}

// 같은 식의 GLSL 버전
export const COAST_GLSL = /* glsl */ `
const float COAST_A = ${COAST.A.toFixed(4)};
const float COAST_B = ${COAST.B.toFixed(4)};
const float COAST_NORM = ${NORM.toFixed(6)};
// 셰이더 좌표: three.js (x = 동쪽, z = -북쪽) → 물리 (x, y = -z)
float landDist(vec2 xz) { return (-xz.y - (COAST_A * xz.x + COAST_B)) / COAST_NORM; }
float alongShore(vec2 xz) { return (xz.x + COAST_A * (-xz.y)) / COAST_NORM; }
float beachHeight(float c) {
  if (c >= 0.0) return min(2.6, 0.055 * c);
  float s = -c;
  if (s < 80.0) return -0.035 * s;
  return max(-22.0, -2.8 - 0.06 * (s - 80.0));
}
`;
