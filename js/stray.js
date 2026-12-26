// 질러가기 (v0.238 사용자가 고른 1번 "코스를 절반 가까이 건너뛸 수 있어요"): 길을 벗어난 자리에서부터 실제로 달린 거리를 재다가,
//   그보다 free m 넘게 앞선 길로 들어서면 인정하지 않고 뒤로 돌려놓음. 모퉁이를 깎아 도는 것과 정해 둔 지름길(맵의 cuts)은 그대로 인정.
//   (v0.249 사용자 "지름길 판정 좀 너무 빡빡해 지름길 사용할려면 너무 많이 돌아가 더 자유롭게") 60m → 250m까지 인정하고, 그보다 더 건너뛰어도 나간 자리가 아니라 달린 만큼 간 자리로 (strayBack)
//   예전 규칙은 '코스 절반까지는 다 인정'(v0.073)이라, 하늘을 나는 썰매(v0.147)나 난간을 뛰어넘는 말로 건너편 길까지 가서 R을 누르면 한 바퀴가 50초 → 29초였음
// 순수 JS (js/race.js가 물리 스텝마다 부름 — 게임·시험이 같이 씀)
export const STRAY = {
  road: 1.5, low: 3.5, high: 3, // 길 위로 치는 자리: 가드레일 + road m 안 · 길보다 low m 넘게 밑(고가 아래)이거나 high m 넘게 위(v0.249 하늘을 나는 썰매가 다른 길 위를 지나가기만 해도 되돌려지던 것)면 길 밖
  free: 250, // 달린 거리보다 이만큼(m)까지는 앞서도 됨 (v0.249 예전 60)
  reset: 60, // R(복귀)로 길에 놓일 때는 달린 거리 + 이만큼까지만 (건너편 길 옆까지 가서 R만 누르면 250m를 버는 것 막기)
  span: 250, // 정해 둔 지름길: 들어가는 곳 span m 앞 ~ 나오는 곳 span m 뒤 (v0.249 예전 60)
  hop: 120, // 길에서 길로 한 번에 이만큼 넘게 옮겨 가면(8자 길에서 아래 길 → 고가) 밖으로 나갔다 들어온 것과 같게 봄
};
// a에서 b까지 코스로 앞으로 몇 m (뒤면 −)
const ahead = (a, b, L) => { let d = (b - a) % L; if (d < -L / 2) d += L; else if (d > L / 2) d -= L; return d; };
// 정해 둔 지름길마다 [들어가는 코스 자리, 나오는 코스 자리]
export function cutSpans(track) {
  return (track._spans ||= (track.cuts || []).map(({ path: P }) => { const e = P[P.length - 1]; return [track.closest(P[0][0], P[0][1]).s, track.closest(e[0], e[1]).s]; }));
}
// s0에서 나가 d m 달려 s에 있을 때 인정되나
export function strayOk(track, s0, d, s) {
  const L = track.length, k = ahead(s0, s, L);
  if (Math.abs(k) - d <= STRAY.free) return true; // (뒤로도: 절반 넘게 건너뛰면 뒤로 간 것처럼 보이고, 고가에서 아래 길로 떨어진 것도 떨어진 자리로)
  for (const [a, b] of cutSpans(track)) if (ahead(a - STRAY.span, s0, L) >= 0 && ahead(s, b + STRAY.span, L) >= 0 && ahead(s0, b + STRAY.span, L) >= 0) return true;
  return false;
}
// 되돌려 놓을 코스 자리: 나간 자리에서 길 밖으로 달린 만큼 앞 (+ more m). 출발선은 안 넘김 (넘으면 바퀴가 어긋남)
export function strayBack(track, W, more = 0) { const L = track.length, s = W.s + W.d + more; return W.s < L - 5 ? Math.min(s, L - 5) : W.s; }
// R(복귀): 가까운 길 s로 가도 되면 null, 너무 앞서면 대신 놓을 자리
export function strayReset(track, W, s) {
  if (!W || W.track !== track || !W.off) return null;
  if (W.bad) return strayBack(track, W);
  return ahead(W.s, s, track.length) - W.d <= STRAY.reset ? null : strayBack(track, W, STRAY.reset);
}
// 인정된 질러가기가 앞으로 간 것인가 · 그 사이에 출발선을 지났나
export const cutAhead = (track, W) => ahead(W.from, W.to, track.length) > 0, cutOver = (track, W) => cutAhead(track, W) && W.to < W.from;
// 물리 스텝마다. c.way = { s 마지막으로 길 위였던 코스 자리, d 그 뒤로 달린 m, off 지금 길 밖, bad 지금 가까운 길은 인정 안 되는 길 }
//   at: 되돌려질 자리. 돌려줌: 0 그대로 · 1 길로 돌아옴 · 2 인정 안 되는 길로 들어섬
//   H: way를 적어 둘 곳 (보통 그 차. 자유 주행은 돌려놓지 않고 바퀴 기록만 가려내서 따로 — js/main.js lapTick)
export function strayStep(c, track, H = c) {
  const tp = c.teleported || 0; let W = H.way;
  if (!W || W.tp !== tp || W.track !== track || !(c.hint >= 0)) { if (!W) W = H.way = {}; W.track = track; W.tp = tp; W.s = c.trackS; W.d = 0; W.off = W.bad = false; W.x = c.x; W.y = c.y; return 0; } // (복귀·새 판: 거기서부터)
  const step = Math.hypot(c.x - W.x, c.y - W.y); W.x = c.x; W.y = c.y;
  const on = Math.abs(c.trackD) < (track.wide ? track.wallAt(c.hint) : track.wallHalf) + STRAY.road && c.z > track.z[c.hint] - STRAY.low && c.z < track.z[c.hint] + STRAY.high;
  if (!W.off) {
    if (on && Math.abs(ahead(W.s, c.trackS, track.length)) < STRAY.hop) { W.s = c.trackS; return 0; }
    W.off = true; W.d = 0;
  }
  W.d += Math.min(step, 5); // (한 스텝에 5m 넘게는 못 달림 — 자리를 맞바꾼 것)
  const ok = strayOk(track, W.s, W.d, c.trackS); W.bad = !ok; W.at = strayBack(track, W);
  if (!on) return 0;
  if (!ok) return 2;
  W.from = W.s; W.to = c.trackS; W.n = (W.n || 0) + 1; // (v0.249 인정된 질러가기: 어디서 어디로 — 바퀴 칸을 채우는 데 씀, js/race.js cutLap)
  W.off = false; W.s = c.trackS; W.d = 0; return 1;
}
// 순위·간 거리에 쓸 코스 자리: 인정 안 되는 길 가까이에 있는 동안은 되돌려질 자리 (예전엔 가로지르는 동안 저절로 1등으로 보였음)
export const strayS = (c) => (c.way && c.way.off && c.way.bad ? c.way.at : c.trackS);
