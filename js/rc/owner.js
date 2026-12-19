// RC카를 조종하는 사람 치기 (v0.160 사용자 요청 "RC카 조종하는 사람 칠 수 있게 하자") — 자리와 셈 (순수 JS, 그림은 js/rc/operator.js)
//   사용자 결정: 출발선 근처 '도로 안쪽 길가'(가드레일 안)에 섬 · 치이면 5초 동안 화면이 조종하는 사람에게 감 ("5초동안 일어나는 거 봐야함") — 그동안 RC카는 조종이 안 됨
//   나머지(자리 m, 빠르기, 다시 안 치이는 초, 친 쪽은 손해 없음)는 임시값
export const OWNER = {
  s: 14, gap: 3.2, // 출발선에서 앞으로 m · 사람마다 떨어진 m
  in: 0.72, // 가드레일에서 안쪽으로 m
  r: 0.3, h: 1.8, // 몸 반지름·키 m
  minV: 2.5, // 이보다 느리게 닿으면 안 넘어짐 (m/s)
  t: 5, // 치인 뒤 조종이 안 되는 초 (사용자 결정)
  grace: 3, // 일어난 뒤 또 안 치이는 초
  k: { rc: 0.35, runner: 0.45, bike: 0.85, sled: 0.85, horse: 0.95 }, // 날아가는 세기 (스포츠카·클래식·거대한 RC카 = 1)
};
// 차마다 자리 번호: 사람 먼저, 그다음 AI (이름 id 순서) — 온라인 어느 기기에서나 같은 자리
export function ownerSlots(cars) {
  const ids = cars.map((c) => c.meta.id).sort((a, b) => (a[0] === 'a') - (b[0] === 'a') || (a < b ? -1 : 1));
  for (const c of cars) { c.ownS = ids.indexOf(c.meta.id); c.ownT = -OWNER.grace; c.ownN = 0; c.ownV = null; }
}
// 자리: 게임 좌표 x·y·z, i 표본, side 1 = 길 왼쪽 · −1 = 오른쪽 (track.ownSide: AI가 달리는 쪽의 반대쪽, js/maps.js)
export function ownerSpot(track, slot = 0, out = {}) {
  const i = Math.round((OWNER.s + OWNER.gap * slot) / track.seg) % track.count, side = track.ownSide || 1, d = side * (track.wallHalf - OWNER.in);
  out.i = i; out.side = side; out.d = d; out.x = track.x[i] - track.ty[i] * d; out.y = track.y[i] + track.tx[i] * d; out.z = track.z[i];
  return out;
}
// 차 c가 서 있는 사람 p를 쳤으면 그 빠르기 [vx, vy], 아니면 null
export function runOver(c, p) {
  const dx = p.x - c.x, dy = p.y - c.y;
  if (dx * dx + dy * dy > 100 || c.z > p.z + OWNER.h || c.z < p.z - 1.5) return null;
  const ch = Math.cos(c.heading), sh = Math.sin(c.heading);
  if (Math.abs(dx * ch + dy * sh) > c.p.halfLength + OWNER.r || Math.abs(-dx * sh + dy * ch) > c.p.halfWidth + OWNER.r) return null;
  const T = c.out && c.tumble ? c.tumble.v : null, vx = T ? T[0] : c.u * ch - c.v * sh, vy = T ? T[1] : c.u * sh + c.v * ch;
  return Math.hypot(vx, vy) < OWNER.minV ? null : [vx, vy];
}
export const ownerSafe = (r) => r.ownT > -OWNER.grace; // 넘어져 있거나 막 일어남
export function ownerHit(r, vx, vy, by = null) { // by: 친 차 (작은 탈것이면 덜 날아감)
  if (r.kind !== 'rc' || ownerSafe(r)) return false;
  const k = by && !by.big ? OWNER.k[by.kind] || 1 : 1;
  r.ownT = OWNER.t; r.ownN = (r.ownN || 0) + 1; r.ownV = [vx * k, vy * k];
  return true;
}
// 물리 스텝 끝에 한 번. 치인 것은 친 차를 모는 기기가 정함 (c.remote는 건너뜀). ev: [{ a: 친 차, b: RC카, v: [vx, vy] }] (온라인으로 알림)
const _p = {};
export function ownerAll(cars, track, dt = 1 / 240, ev = null) {
  for (const r of cars) {
    if (ownerSafe(r)) r.ownT -= dt;
    if (r.kind !== 'rc') { if (r.ownT > 0) r.ownT = 0; continue; } // (자리 뺏기가 끝나 RC카를 돌려줌)
    if (r.gone || ownerSafe(r)) continue;
    const p = ownerSpot(track, r.ownS, _p);
    for (const c of cars) {
      if (c.remote || c.gone || c.dmg.dead) continue;
      const v = runOver(c, p);
      if (!v || !ownerHit(r, v[0], v[1], c)) continue;
      c.kickL = (c.kickL || 0) - 0.6; // (친 쪽은 덜컹하기만 — 속도·손상은 그대로)
      if (ev) ev.push({ a: c, b: r, v });
      break;
    }
  }
}
