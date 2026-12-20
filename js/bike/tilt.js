// 오토바이가 누운 각 → 화면이 기울 각 (v0.175 사용자 "오토바이 너무 화면 전환이 확확 되는 것 같아 멀미나"). three 없이 — 시험도 이것을 씀 (tests/bikecam.test.mjs)
//   똑같은 각으로 바로 따라 누웠더니(v0.162) 좌우로 번갈아 꺾을 때 화면이 ±46°, 1초에 479°까지 돌았음 → 누운 각의 tilt만큼만, 딱 맞게 멎는 용수철로 천천히 (w: 클수록 빨리)
//   camK = 설정 '카메라' (느리게 0.7 · 보통 1 · 빠르게 1.4): 느리게면 절반, 빠르게면 1.7배로 기욺
export const TILT = { tilt: 0.36, w: 4.5 };
// S: { _ln 지금 각, _lnV 빠르기 } (화면마다 따로 기억 — 2인용)
export function bikeTilt(S, lean, dt, camK = 1) {
  const to = lean * TILT.tilt * Math.max(0.3, 0.5 + (camK - 0.7) / 0.6), w = TILT.w * Math.sqrt(camK); let x = S._ln || 0, v = S._lnV || 0;
  for (let t = Math.min(dt, 0.1); t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); v += (w * w * (to - x) - 2 * w * v) * h; x += v * h; }
  if (!to && Math.abs(x) < 1e-4 && Math.abs(v) < 1e-3) x = v = 0;
  S._ln = x; S._lnV = v; return x;
}
