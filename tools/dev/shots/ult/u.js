// 필살기 그림 시험: 그리지 않고 빨리 감다가 필요한 장만 진짜로 그림
window.U = (() => {
  const S = BF.S, B = BF;
  const real = (n = 1, dt = 1 / 60) => { const W = S.world; delete W.render; W._bf = 0; S.TEST.rdt = dt; for (let i = 0; i < n; i++) { if (U.each) U.each(i); S.frame(U.T += dt * 1000); } S.TEST.rdt = 1 / 30; };
  const fast = (n, o) => { const r = B.step(n, o || {}); U.T = Math.max(U.T, B.T); return r; };
  // 사람처럼 길을 따라 몰기 (엉뚱한 짓 없이)
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const steer = (c, cap = 400, look = 9) => { const t = S.track, i = (Math.max(0, c.hint) + look + Math.round(c.kmh / 11)) % t.count, d = wrap(Math.atan2(t.y[i] - c.y, t.x[i] - c.x) - c.heading), K = S.KB; K.a = K.d = false; K.steer = Math.max(-1, Math.min(1, -2.6 * d)); K.w = c.kmh < cap; K.s = false; K.sp = false; K.f = false; };
  const run = (n, o = {}) => { for (let i = 0; i < n; i++) { if (['race', 'free'].includes(S.mode)) steer(S.car, o.cap); fast(1, { idle: true }); if (o.until && o.until()) return i; } return -1; };
  const go = (n, o = {}) => { for (let i = 0; i < n; i++) { if (['race', 'free'].includes(S.mode)) steer(S.car, o.cap); real(1, o.dt); } };
  // 진짜로 그리는 동안 그 앞을 (그리지 않고) 60분의 1초씩
  const fine = (n, o = {}) => { S.TEST.rdt = 1 / 60; const W = S.world; if (!W._bf) { W._bf = 1; W.render = () => { W._frameNo = (W._frameNo || 0) + 1; W.time += 1 / 60; }; } for (let i = 0; i < n; i++) { if (['race', 'free'].includes(S.mode)) steer(S.car, o.cap); S.frame(U.T += 1000 / 60); } S.TEST.rdt = 1 / 30; };
  return { T: performance.now(), real, fast, run, go, fine, steer, each: null };
})();
