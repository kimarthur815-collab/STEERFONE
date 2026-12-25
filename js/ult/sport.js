// 스포츠카 필살기 '불길' (사용자 "스포츠카는 불길로 바퀴자국처럼 바퀴뒤에 불 붙는 거 좀 멋있게 만들어서"):
//   dur초 동안 게이지 없이 부스트처럼 세게 달리고, 뒷바퀴 두 개가 지나간 자리에 불길이 붙어 life초 동안 탐.
//   그 불을 밟은 차는 불이 옮겨 붙어 느려지고 내구도가 닳음 (불에서 나와도 after초 더 탐). 로봇·거대한 RC카처럼 안 다치는 동안은 안 붙고, 불길 위로 뛰거나 날면 안 닿음
// 순수 JS. 그림은 js/ult/fire.js — 값은 임시값
export const FIRE = {
  dur: 6, force: 2.1, // 켜져 있는 초 · 미는 힘 배율 (스포츠카 부스트와 같음)
  life: 5, step: 1.5, // 불길이 타는 초 · 자국 점 사이 m
  half: 0.8, reach: 0.15, up: 1.1, // 바퀴 자국 두 줄이 가운데에서 떨어진 m · 몸이 불에서 이만큼 안이면 붙음 m (오토바이·마라토너는 두 줄 사이로 지나갈 수 있음) · 이보다 높이 떠 있으면 안 닿음
  hp: 11, after: 0.7, slow: 0.45, drag: 4.5, floor: 14, // 타는 1초에 닳는 내구도 % · 불에서 나온 뒤 더 타는 초 · 힘이 빠지는 정도 · 느려지는 m/s² (초속 floor m까지만)
  ai: { back: [4, 45], side: 7, v: 18 }, // AI: 이만큼 뒤에 따라오는 차가 있으면 씀
};
const N = 320, CHECK = 1 / 60; // 자국 점 수 (초속 90m로 5초) · 불에 닿았는지 보는 간격

export function fireStart(c) { c.ultF = FIRE.force; }
// 켜져 있는 동안: 지나간 자리에 자국 점을 남김 (온라인 남의 차도 이 기기에서 똑같이 — 불에 닿았는지는 각자 제 차만 봄)
export function fireStep(c, cars, track, dt, o) {
  if (!c.remote) c.ultF = FIRE.force;
  if ((c.out && !c.out.upright) || c.air || c.held || c.thrown) return; // (공중에선 안 붙음 — 던져져 날아가는 동안도)
  const F = c.fire || (c.fire = { P: new Float32Array(N * 6), at: 0, n: 0, x: 0, y: 0 }), dx = c.x - F.x, dy = c.y - F.y, d = Math.hypot(dx, dy);
  if (F.n && d < FIRE.step) return;
  const ok = F.n && d < 6; // (지나온 쪽 — 처음이거나 복귀로 멀리 옮겨졌으면 차가 보는 쪽)
  F.P.set([c.x, c.y, c.z, o.now, ok ? dx / d : Math.cos(c.heading), ok ? dy / d : Math.sin(c.heading)], F.at * 6); F.x = c.x; F.y = c.y; F.at = (F.at + 1) % N; F.n = Math.min(N, F.n + 1);
}
// 차 c의 몸이 자국 두 줄에 닿았나
function touches(F, c, now) {
  const L = FIRE.step * 0.7 + c.p.halfLength * 0.8, W = c.p.halfWidth + FIRE.reach;
  for (let k = 0, i = F.at; k < F.n; k++) { // (새것부터 — 다 탄 것이 나오면 그만)
    i = (i + N - 1) % N; const j = i * 6, P = F.P; if (now - P[j + 3] > FIRE.life) { F.n = k; break; }
    const dx = c.x - P[j], dy = c.y - P[j + 1], a = dx * P[j + 4] + dy * P[j + 5]; if (a > L || a < -L) continue;
    if (Math.abs(Math.abs(-dx * P[j + 5] + dy * P[j + 4]) - FIRE.half) < W && Math.abs(c.z - P[j + 2]) < FIRE.up) return true;
  }
  return false;
}
let wait = 0;
// 물리 스텝마다: 불에 닿은 차에 불이 붙음 + 타는 동안 닳고 느려짐 (이 기기가 모는 차만)
export function fireBurn(cars, dt, o) {
  const look = (wait += dt) >= CHECK; if (look) wait = 0;
  for (const c of cars) {
    if (c.remote || !c.dmg) continue;
    if (look && !(c.kind === 'sport' && c.ult && c.ult.t > 0) && !c.dmg.dead && !c.dmg.god && !c.riding && !(c.sky > 0.15) && !(c.safeT > 0) && !(o.ok && !o.ok(c)))
      for (const e of cars) if (e !== c && e.fire && e.fire.n && touches(e.fire, c, o.now)) { c.burnT = FIRE.after; if (c.stats && e.meta) c.stats.contact(e.meta.id, o.t); break; }
    if (c.burnT > 0) { const h = dt * (c.slowK ?? 1); c.burnT = c.dmg.dead || c.dmg.god ? 0 : Math.max(0, c.burnT - h); c.dmg.burn(FIRE.hp * h); } // (느려진 탈것은 불도 느리게 탐)
    const to = c.burnT > 0 ? 1 : 0; if (c.burnK !== to) c.burnK = to ? Math.min(1, (c.burnK || 0) + dt / 0.2) : Math.max(0, (c.burnK || 0) - dt / 0.4);
  }
}
export function fireAi(c, cars, track) {
  const A = FIRE.ai; if (c.u < A.v || c.air) return 0;
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading);
  for (const e of cars) { if (e === c || e.gone || e.dmg.dead) continue; const dx = e.x - c.x, dy = e.y - c.y, f = -(dx * ch + dy * sh), l = Math.abs(-dx * sh + dy * ch); if (f > A.back[0] && f < A.back[1] && l < A.side && Math.abs(e.z - c.z) < 3) return 1; }
  return 0;
}
